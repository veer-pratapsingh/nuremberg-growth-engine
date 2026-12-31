import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Essenszuschuss 2027: Was kostet Team-Lunch wirklich?",
  description: "Zuschuss, Lohnsteuer und Eigenanteil für Mittagessen im Büro berechnen. Prototyp aus einer Fallstudie.",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="de"><body>{children}</body></html>;
}
