import type { Metadata, Viewport } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "LoopSpend — Get paid on Solana. Check before you trade. Spend anywhere.",
  description:
    "Creators and freelancers get paid in USDC on Solana, check a token for bundle patterns before trading, then spend with a virtual card.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main className="wrap">{children}</main>
      </body>
    </html>
  );
}
