"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Screen" },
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
            className={`relative px-2.5 py-2 text-[13px] font-medium transition-colors hover:text-accent ${
              active ? "text-ink" : "text-muted"
            }`}
          >
            {link.label}
            {active ? (
              <span className="absolute inset-x-2 -bottom-[13px] h-[3px] bg-accent" aria-hidden="true" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
