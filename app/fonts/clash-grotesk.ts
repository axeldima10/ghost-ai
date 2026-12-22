import localFont from "next/font/local"

/**
 * Clash Grotesk (ITF Free Font License, Fontshare): headings of the public
 * home page only (spec 52a). Not in the repository: the license forbids
 * redistributing it, so `scripts/fetch-display-font.mjs` downloads it before
 * `dev` and `build`. Exposes `--font-clash`, used through `font-display`.
 */
export const clashGrotesk = localFont({
  src: [
    { path: "./clash-grotesk/ClashGrotesk-Semibold.woff2", weight: "600", style: "normal" },
    { path: "./clash-grotesk/ClashGrotesk-Bold.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-clash",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})
