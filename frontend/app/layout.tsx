import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Graze Code — AI Multi-Agent Builder",
  description:
    "A crew of AI agents that plan, code, review and ship your website. Fluid, dark, and very human.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-ink-950 font-sans text-white selection:bg-white/20">
        {children}
      </body>
    </html>
  );
}
