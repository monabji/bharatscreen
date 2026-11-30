import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { SafetyBanner } from "@/components/SafetyBanner";
import { SiteNav } from "@/components/SiteNav";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Obex — function-level biosecurity screening for DNA orders",
    template: "%s | Obex",
  },
  description:
    "Paste a DNA sequence and get a one-page PASS, REVIEW or BLOCK report for your PI or campus biosafety committee. Built for Indian university labs. Advisory only.",
  metadataBase: new URL("https://obex.example"),
  openGraph: {
    title: "Obex — function-level biosecurity screening for DNA orders",
    description:
      "Obex is a function-level biosecurity screen for Indian university labs: paste a DNA sequence, see what protein it builds, and get an advisory PASS, REVIEW or BLOCK report.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${archivo.variable} ${plexMono.variable}`}>
      <body className="min-h-screen bg-paper text-ink antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <SafetyBanner />
        <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="group flex items-center gap-2.5" aria-label="Obex home">
              <span aria-hidden="true" className="grid grid-cols-2 gap-[3px]">
                <span className="h-2 w-2 bg-base-a" />
                <span className="h-2 w-2 bg-base-c" />
                <span className="h-2 w-2 bg-base-g" />
                <span className="h-2 w-2 bg-base-t" />
              </span>
              <span className="text-[17px] font-semibold tracking-tight">Obex</span>
            </Link>
            <SiteNav />
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="mt-24 border-t border-line bg-panel">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-[13px] leading-relaxed text-muted sm:grid-cols-3 sm:px-6">
            <div>
              <p className="font-medium text-ink">Obex</p>
              <p className="mt-2 max-w-xs">
                A first-pass safety check for DNA orders at Indian university labs. Built around
                DBT 2017 guidance and the campus biosafety committee review path.
              </p>
            </div>
            <div className="font-data text-[11px] leading-6">
              <p>AWS Free Tier · ap-south-1 (Mumbai)</p>
              <p>Amplify · API Gateway · Lambda · S3 · DynamoDB</p>
              <p>Public, non-hazardous reference fragments</p>
              <p>30-day retention · no sequence content in logs</p>
            </div>
            <div className="sm:text-right">
              <p className="font-medium text-ink">Advisory, not clearance</p>
              <p className="mt-2">
                A PI and the Institutional Biosafety Committee must review every REVIEW or BLOCK.
              </p>
              <Link
                href="/policy"
                className="mt-3 inline-block border-b border-ink pb-0.5 font-medium text-ink"
              >
                Read the policy note
              </Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
