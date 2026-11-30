import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { SafetyBanner } from "@/components/SafetyBanner";
import { SiteNav } from "@/components/SiteNav";

export const metadata: Metadata = {
  title: {
    default: "Obex: function-level biosecurity screening for DNA orders",
    template: "%s | Obex",
  },
  description:
    "Paste a DNA sequence and get a one-page PASS, REVIEW or BLOCK report for your PI or campus biosafety committee. Built for Indian university labs. Advisory only.",
  metadataBase: new URL("https://obex.example"),
  openGraph: {
    title: "Obex: function-level biosecurity screening for DNA orders",
    description:
      "Obex is a function-level biosecurity screen for Indian university labs. Paste a DNA sequence, see what protein it builds, and get an advisory PASS, REVIEW or BLOCK report.",
    type: "website",
  },
};

function Mark() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="square">
        <line x1="4.2" y1="0.6" x2="4.2" y2="14.4" />
        <line x1="10.8" y1="0.6" x2="10.8" y2="14.4" />
        <line x1="4.2" y1="4.2" x2="10.8" y2="4.2" />
        <line x1="4.2" y1="9.8" x2="10.8" y2="9.8" />
      </g>
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-black focus:px-3 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>

        <header className="site-header">
          <div className="site-header__inner">
            <Link href="/" className="wordmark" aria-label="Obex home">
              <Mark />
              Obex
              <span className="tagline">Biosecurity screening for DNA orders</span>
            </Link>
            <SiteNav />
          </div>
        </header>

        <SafetyBanner />

        <main id="main">{children}</main>

        <footer className="site-footer">
          <div className="site-footer__inner">
            <div>
              <b>Obex</b>
              <p className="mt-1.5">
                A first-pass safety check for DNA orders at Indian university labs, built around
                DBT 2017 guidance and the campus biosafety committee review path.
              </p>
            </div>
            <div>
              <p>AWS Free Tier, ap-southeast-2 (Sydney).</p>
              <p>Amplify, API Gateway, Lambda, S3, DynamoDB.</p>
              <p>Public, non-hazardous reference fragments only.</p>
              <p>Inputs kept 30 days, never written to logs.</p>
            </div>
            <div>
              <b>Advisory, not clearance</b>
              <p className="mt-1.5">
                A PI and the Institutional Biosafety Committee must review every REVIEW or BLOCK.
              </p>
              <p className="mt-2">
                <Link href="/policy">Read the policy note</Link>
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
