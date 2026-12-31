import { SiteHeader } from "@/components/site-header";
export default function NotFound() {
  return <><SiteHeader /><main className="wrap max-w-3xl pb-20 pt-32"><h1 className="head">Diese Seite gibt es nicht.</h1><p className="mt-4 text-lg">Vielleicht ist der Link unvollständig.</p><a className="btn mt-8" href="/">Zum Rechner</a></main></>;
}
