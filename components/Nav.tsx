"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ico = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>
  ),
  send: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4Z" /></svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
  ),
  card: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20" /></svg>
  ),
  request: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 21h16" /></svg>
  ),
  terminal: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 17l5-6 4 4 6-8" /><path d="M14 7h4v4" /></svg>
  ),
  proof: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
  ),
  loop: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></svg>
  ),
};

const links = [
  { href: "/", label: "Home", short: "Home", icon: ico.home },
  { href: "/send", label: "Send payout", short: "Send", icon: ico.send },
  { href: "/request", label: "Request", short: "Request", icon: ico.request },
  { href: "/check", label: "Check token", short: "Check", icon: ico.check },
  { href: "/terminal", label: "Terminal", short: "Trade", icon: ico.terminal },
  { href: "/card", label: "My card", short: "Card", icon: ico.card },
  { href: "/proof", label: "Proof", short: "Proof", icon: ico.proof },
];

export default function Nav() {
  const path = usePathname();
  const active = (href: string) =>
    href === "/"
      ? path === "/"
      : path.startsWith(href) || (href === "/request" && path.startsWith("/campaign"));
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="logo">
            <span className="logo-mark">{ico.loop}</span> LoopSpend
          </Link>
          <nav className="topnav">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={active(l.href) ? "active" : ""}>
                {l.label}
              </Link>
            ))}
          </nav>
          <span className="top-chip">Solana · Powered by Vibed</span>
        </div>
      </header>
      <nav className="bottomnav">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={active(l.href) ? "active" : ""}>
            {l.icon}
            {l.short}
          </Link>
        ))}
      </nav>
    </>
  );
}
