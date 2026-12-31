import { SiteHeader } from "@/components/site-header";
export default function Page() {
  return (<><SiteHeader /><main className="wrap max-w-3xl pb-20 pt-32 [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-medium [&_h2]:text-brand [&_p]:mt-3"><h1 className="head">Datenschutz</h1>
    <p>Diese Seite ist ein Prototyp aus einer Fallstudie im Rahmen einer Bewerbung. Sie wird nicht von Bella&amp;Bona betrieben. Verantwortlich ist die Person, die euch den Link geschickt hat; dorthin gehen auch Auskunft, Löschung und Widerspruch.</p>
    <h2>Was gespeichert wird</h2><p>Nur wenn ihr das Formular abschickt: Name, Firma, E-Mail, Personenzahl und eure Rechnung. Dazu eure Einwilligungen mit Wortlaut und Zeitpunkt. Kommt ihr über den QR-Code in einem Brief, ordnen wir die Anfrage der angeschriebenen Firma zu.</p>
    <h2>Wofür</h2><p>Um euch das Memo zu schicken (Art. 6 Abs. 1 b DSGVO). Kontakt darüber hinaus nur mit bestätigter Einwilligung (Art. 6 Abs. 1 a DSGVO).</p>
    <h2>Wo</h2><p>Datenbank bei Supabase in der EU (Irland), Seite bei Vercel, Mailversand über Resend. Es gibt keine Cookies zur Auswertung und keine Werbetracker.</p>
    <h2>Wie lange</h2><p>Bis zum Ende des Auswahlverfahrens, danach wird alles gelöscht. Früher auf Wunsch jederzeit.</p>
    <p className="!mt-10"><a className="btn" href="/">Zum Rechner</a></p></main></>);
}
