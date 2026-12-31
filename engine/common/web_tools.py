"""The only door to the web. Every agent gets the same pacing, cache, limits and safety checks.

No result means unknown: an empty search, a refused page or a bot check is never evidence.
"""
import hashlib, ipaddress, json, re, socket, threading, time
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser
import httpx
from bs4 import BeautifulSoup
from .config import ROOT, cfg

UA = "Mozilla/5.0 (compatible; LunchLeadResearch/1.0)"
MAX_BYTES = 3_000_000
DAY = 86400
BOT_CHECK = re.compile(r"captcha|verify you are human|are you a robot|checking your browser|cf-chl|access denied|attention required", re.I)

def host(url: str) -> str:
    return (urlparse(url).hostname or "").lower().removeprefix("www.")

class WebTools:
    def __init__(self, cache_dir=ROOT / ".cache" / "web", search_fn=None, transport=None, pace=2.0, resolver=None):
        self.dir = cache_dir; self.dir.mkdir(parents=True, exist_ok=True)
        self._search_fn = search_fn or self._ddgs
        self._http = httpx.Client(transport=transport, timeout=20, headers={"User-Agent": UA, "Accept-Language": "de,en;q=0.7"})
        self._resolve = resolver or (lambda h: {i[4][0] for i in socket.getaddrinfo(h, None)})
        self.pace = pace; self._lock = threading.Lock(); self._last = 0.0
        self._robots: dict = {}; self.empty_streak = 0; self.paused_until = 0.0
        self.searches = 0; self.blocked = cfg("search")["blocked_domains"]

    # --- cache
    def _path(self, kind, key): return self.dir / f"{kind}-{hashlib.sha256(key.encode()).hexdigest()[:32]}.json"
    def _get(self, kind, key, ttl):
        p = self._path(kind, key)
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            if time.time() - d["at"] < ttl or time.time() < self.paused_until:
                return d["v"]
    def _put(self, kind, key, v):
        self._path(kind, key).write_text(json.dumps({"at": time.time(), "v": v}, ensure_ascii=False), encoding="utf-8")

    # --- search
    @staticmethod
    def _ddgs(query, kind, n):
        from ddgs import DDGS
        from ddgs.exceptions import DDGSException
        try:
            rows = getattr(DDGS(timeout=15), kind)(query, region="de-de", max_results=n)
        except DDGSException:
            return []
        return [{"title": r.get("title", ""), "url": r.get("href") or r.get("url", ""), "snippet": r.get("body", ""), "date": r.get("date")} for r in rows]

    def search(self, query: str, kind="text", n=8) -> dict:
        """kind: text or news. -> {status: ok|empty|paused, results}"""
        key = f"{kind}|{n}|{query}"
        if (hit := self._get("search", key, DAY)) is not None:
            return {"status": "ok", "results": hit, "cached": True}
        with self._lock:                                  # one search at a time, across all workers
            if time.time() < self.paused_until:
                return {"status": "paused", "results": []}
            for _ in range(2):
                time.sleep(max(0, self._last + self.pace - time.time()))
                self._last = time.time(); self.searches += 1
                if rows := self._search_fn(query, kind, n):
                    self.empty_streak = 0; self._put("search", key, rows)
                    return {"status": "ok", "results": rows}
            self.empty_streak += kind == "text"           # news is thin for small towns: no news is normal, no web page at all is not
            if self.empty_streak >= 3:                    # refused, not "nothing found"
                self.paused_until = time.time() + 900; self.empty_streak = 0
        return {"status": "empty", "results": []}

    # --- fetch
    def allowed(self, url: str) -> str | None:
        """None when the address may be opened, else the reason it may not."""
        u = urlparse(url); h = host(url)
        if u.scheme not in ("http", "https") or not h or u.username or (u.port not in (None, 80, 443)):
            return "bad address"
        if any(h == b or h.endswith("." + b) for b in self.blocked):
            return "blocked domain"
        try:
            ips = self._resolve(u.hostname)
        except (OSError, UnicodeError):
            return "unknown host"
        if not ips or any(not ipaddress.ip_address(i.split("%")[0]).is_global for i in ips):
            return "private address"

    def _robots_ok(self, url: str) -> bool:
        base = "{0.scheme}://{0.netloc}".format(urlparse(url))
        if base not in self._robots:
            rp = RobotFileParser()
            try:
                r = self._http.get(base + "/robots.txt", timeout=8)
                rp.parse(r.text.splitlines() if r.status_code == 200 else [])
            except httpx.HTTPError:
                rp.parse([])
            self._robots[base] = rp
        return self._robots[base].can_fetch(UA, url)

    def fetch(self, url: str) -> dict:
        """-> {status: ok|error|blocked|bot_check|empty, url, title, text, links}"""
        if (hit := self._get("page", url, 7 * DAY)) is not None:
            return hit
        out = self._fetch(url)
        if out["status"] in ("ok", "bot_check", "empty") or out.get("reason") in ("unknown host", "HTTP 404"):
            self._put("page", url, out)
        return out

    def _fetch(self, url):
        def bad(status, reason): return {"status": status, "reason": reason, "url": url, "title": "", "text": "", "links": []}
        try:
            for _ in range(6):                            # every redirect hop is checked again
                if reason := self.allowed(url): return bad("blocked", reason)
                if not self._robots_ok(url): return bad("blocked", "robots.txt")
                with self._http.stream("GET", url) as r:
                    if r.is_redirect:
                        url = urljoin(url, r.headers["location"]); continue
                    if r.status_code != 200: return bad("error", f"HTTP {r.status_code}")
                    if "html" not in r.headers.get("content-type", "html"): return bad("error", "not a web page")
                    body = b""
                    for chunk in r.iter_bytes():
                        body += chunk
                        if len(body) > MAX_BYTES: return bad("error", "too large")
                    enc = r.charset_encoding or "utf-8"
                    break
            else:
                return bad("error", "too many redirects")
        except (httpx.HTTPError, httpx.InvalidURL, UnicodeError) as e:
            return bad("error", type(e).__name__)
        try: html = body.decode(enc, "replace")
        except LookupError: html = body.decode("utf-8", "replace")
        s = BeautifulSoup(html, "lxml")
        title = s.title.get_text(strip=True) if s.title else ""
        links = [{"text": a.get_text(" ", strip=True)[:80], "url": urljoin(url, a["href"])} for a in s.select("a[href]")
                 if not a["href"].startswith(("#", "mailto:", "tel:", "javascript:"))][:400]
        for t in s(["script", "style", "svg", "noscript", "template"]): t.decompose()
        text = re.sub(r"\s*\n\s*", "\n", re.sub(r"[ \t\xa0]+", " ", s.get_text("\n", strip=True)))
        if len(text) < 1500 and BOT_CHECK.search(title + text): return bad("bot_check", "bot check")
        if len(text) < 80: return {**bad("empty", "no text"), "links": links}
        return {"status": "ok", "url": url, "title": title, "text": text, "links": links}

def untrusted(url: str, text: str) -> str:
    """Label page text as data before a model sees it."""
    return f'<untrusted_page url="{url}">\n{text.replace("</untrusted_page", "< /untrusted_page")}\n</untrusted_page>'

def quote_ok(quote: str | None, text: str) -> bool:
    """Does the quoted sentence really stand in the page? Whitespace and case are ignored, nothing else."""
    n = lambda s: re.sub(r"\W+", " ", s or "").strip().lower()
    return len(n(quote)) >= 4 and n(quote) in n(text)
