"use client";
// A button, not a plain link: mail scanners open links, and an opened link is not consent.
import { useState } from "react";
import { SiteHeader } from "@/components/site-header";
export default function Page() {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const go = async (off: boolean) => {
    setBusy(true); const r = await fetch("/api/optin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: new URLSearchParams(location.search).get("t"), off }) }).catch(() => null);
    setMsg(r?.ok ? (off ? "Widerrufen. Wir melden uns nicht mehr." : "Danke, das ist bestätigt.") : ((await r?.json().catch(() => null))?.error ?? "Keine Verbindung. Bitte noch einmal versuchen.")); setBusy(false);
  };
  return (<><SiteHeader /><main className="wrap max-w-3xl pb-20 pt-32"><div className="rise rounded-[2rem] bg-lime-soft p-7 text-brand sm:p-12"><h1 className="head">Dürfen wir uns melden?</h1><p className="mt-4 text-lg">Ihr bestätigt genau das, was ihr im Rechner angekreuzt habt. Widerrufen geht jederzeit hier.</p>
    <div className="mt-8 flex flex-wrap gap-3"><button className="btn" disabled={busy} onClick={() => go(false)}>Ja, bestätigen</button><button className="btn btn-quiet" disabled={busy} onClick={() => go(true)}>Nein, widerrufen</button></div><p role="status" className="mt-6 min-h-6 font-medium">{msg}</p></div></main></>);
}
