import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cormorant",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://solylino.vercel.app"
  ),
  title: "Sol & Lino — Catálogo de Moda",
  description:
    "Explora nuestra colección de prendas, elige tu talla y haz tu pedido directo por WhatsApp.",
  openGraph: {
    title: "Sol & Lino — Catálogo de Moda",
    description:
      "Explora nuestra colección de prendas, elige tu talla y haz tu pedido directo por WhatsApp.",
    type: "website",
    locale: "es_NI",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${dmSans.variable} ${cormorant.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        {children}
      </body>
    </html>
  );
}