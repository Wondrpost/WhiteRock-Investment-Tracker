import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { THEME_INIT_SCRIPT } from "@/lib/theme";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Whiterock — Real-Time Multi-Asset & Crypto Portfolio Terminal",
  description:
    "Whiterock: terminal portofolio multi-aset (kripto, saham, emas) dengan harga live, alokasi, dan jadwal DCA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The head script may add `dark` to <html> before hydration; let the DOM win.
    <html lang="id" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-neutral-50 font-sans text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
        {children}
      </body>
    </html>
  );
}
