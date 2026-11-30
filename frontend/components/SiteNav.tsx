"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Screen" },
  { href: "/about", label: "How it works", compactLabel: "About" },
  { href: "/benchmark", label: "Benchmark" },
  { href: "/policy", label: "Policy" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {links.map((link) => {
        const active =
          link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`relative px-2 py-2 text-[12px] font-medium transition-colors hover:text-accent sm:px-2.5 sm:text-[13px] ${
              active ? "text-ink" : "text-muted"
            }`}
          >
            <span className="sm:hidden">{link.compactLabel ?? link.label}</span>
            <span className="hidden sm:inline">{link.label}</span>
            {active ? (
              <span className="absolute inset-x-1.5 -bottom-[13px] h-[3px] bg-accent sm:inset-x-2" aria-hidden="true" />
            ) : null}          </Link>
        );
      })}
    </nav>
  );
}
