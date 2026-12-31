"use client";
export function State({ rows, error, empty }: { rows: unknown[] | null; error: string; empty: string }) {
  if (error) return <p role="alert" className="rounded-xl bg-pink-soft p-4 text-bad">Could not load: {error}. Trying again every 5 seconds.</p>;
  if (!rows) return <div aria-busy="true" aria-label="Loading" className="grid gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="wait h-11 rounded-lg bg-line/50" />)}</div>;
  if (!rows.length) return <p className="rounded-xl bg-white p-6 text-muted">{empty}</p>;
  return null;
}
const TONE: Record<string, string> = { draft: "bg-line/60", approved: "bg-lime", outbox: "bg-brand text-cream", rejected: "bg-pink", passed: "bg-lime-soft", failed: "bg-pink", running: "bg-lime", done: "bg-lime-soft", requested: "bg-line/60" };
export const Tag = ({ children, label }: { children: string; label?: string }) => <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-sm ${TONE[children] ?? (children.startsWith("qualified") ? "bg-lime" : children.startsWith("closed") ? "bg-pink" : "bg-line/60")}`}>{label ?? children}</span>;
export const Intro = ({ title, children }: { title: string; children: React.ReactNode }) => <div><h1 className="text-[2rem] font-medium text-brand">{title}</h1><p className="mt-1 max-w-2xl text-muted">{children}</p></div>;
export const Source = ({ url, children = "source" }: { url: string | null; children?: React.ReactNode }) => (url && /^https?:/.test(url) ? <a className="underline underline-offset-2" href={url} target="_blank" rel="noreferrer">{children}</a> : null);
