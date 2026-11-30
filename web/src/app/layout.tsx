import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const noto = Noto_Sans({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--font-noto", display: "swap" });
const notoDeva = Noto_Sans_Devanagari({ subsets: ["devanagari"], weight: ["400", "600", "800"], variable: "--font-noto-deva", display: "swap" });

export const metadata: Metadata = {
  title: "Dawa Saathi — Same medicine. Lower price.",
  description: "Photograph a prescription and find the exact Jan Aushadhi generic, your monthly saving, and the nearest Kendra.",
  manifest: "/manifest.json",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f7a55",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hi" className={`${noto.variable} ${notoDeva.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
