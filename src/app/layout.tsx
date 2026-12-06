import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { readPrefsInitScript } from "@/lib/reading-prefs";
import { textScaleInitScript } from "@/lib/text-size";
import { themeInitScript } from "@/lib/theme-init";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  // The notes are in English and Vietnamese: "latin" and "vietnamese" cover them. (latin-ext is for other languages and was
  // being downloaded in vain.)
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

// Only code blocks and the editor use it, so it is not preloaded on every page: the browser fetches it when text needs it.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

// The serif option of the reading preferences ("Aa" menu): not preloaded, the browser fetches it only for readers who pick it.
const sourceSerif = Source_Serif_4({
  variable: "--font-serif",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_US" },
  icons: { apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below may set data-theme, --read-scale and data-read-* on <html> before React starts.
    <html lang="en" className={`${jakarta.variable} ${geistMono.variable} ${sourceSerif.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript + textScaleInitScript + readPrefsInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        {/* First stop for the keyboard: jumps over the navigation to the page itself (every page has <main id="main-content">). */}
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-on-brand">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
