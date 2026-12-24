"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, BarChart3, Map as MapIcon, Moon, Sun, Waves } from "lucide-react";

const TABS = [
  { href: "/", label: "Map", Icon: MapIcon },
  { href: "/beaches", label: "Beaches", Icon: Waves },
  { href: "/compare", label: "Compare", Icon: BarChart3 },
  { href: "/pipeline", label: "Pipeline", Icon: Activity },
];

export default function Nav() {
  const path = usePathname();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("theme") === "dark") {
        document.documentElement.dataset.theme = "dark";
        setDark(true);
      }
    } catch {}
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  }

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 border-b border-[var(--border)] px-4 pb-3 pt-5">
        <div>
          <Link href="/" className="font-[family-name:var(--font-head)] text-2xl font-bold">Cebu Pulse</Link>
          <p className="text-sm text-[var(--muted)]">Weather, air and sea conditions across Cebu</p>
        </div>
        <nav aria-label="Main" className="hidden gap-5 sm:flex">
          {TABS.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
              className={`border-b-2 py-2 ${active(href) ? "border-[var(--ink)] font-semibold" : "border-transparent text-[var(--muted)]"}`}>
              {label}
            </Link>
          ))}
        </nav>
        <button onClick={toggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          className="rounded-xl border border-[var(--border)] p-2 transition-colors hover:bg-[var(--card)]">
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      <nav aria-label="Main" className="glass fixed inset-x-0 bottom-0 z-[1100] flex justify-around rounded-b-none rounded-t-2xl pb-[env(safe-area-inset-bottom)] sm:hidden">
        {TABS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-1 py-3 text-xs ${active(href) ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"}`}>
            <Icon size={20} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
