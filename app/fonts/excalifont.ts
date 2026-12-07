import localFont from "next/font/local"

/**
 * Excalifont (SIL Open Font License 1.1, see `excalifont/OFL.txt`): the
 * canvas label font in Sketch mode. Latin subset only (English and French);
 * other characters fall back to Geist. Imported by the workspace only, so
 * other pages never load it. Exposes `--font-excalifont`, used through the
 * `font-sketch` utility.
 */
export const excalifont = localFont({
  src: "./excalifont/Excalifont-Regular.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-excalifont",
})
