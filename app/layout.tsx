import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { AppProviders } from "@/components/shell/app-providers";
import { ThemeScript } from "@/components/shell/theme-script";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ghost AI",
  description: "Design systems together, with AI.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script sets `class="dark"` and `color-scheme`, and
    // `DocumentLang` sets `lang` to the request's locale, so React must
    // accept the DOM's attributes on <html>.
    <html
      lang={DEFAULT_LOCALE}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      {/* Browser extensions (e.g. ColorZilla's `cz-shortcut-listen`) add
          attributes to <body> before hydration; ignore those mismatches on
          this element only (children are still checked). */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* The locale comes from a cookie or Accept-Language (dynamic), so the
            locale-aware providers render inside Suspense (Cache Components). */}
        <Suspense fallback={<div className="min-h-dvh bg-page" />}>
          <AppProviders>{children}</AppProviders>
        </Suspense>
      </body>
    </html>
  );
}
