import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Avex Leads — Prospecção",
  description: "Encontre negócios sem site e aborde pelo WhatsApp.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
