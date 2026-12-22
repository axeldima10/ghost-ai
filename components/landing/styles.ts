/** Shared class names of the home page (spec 52a). */

const linkFocus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

/** The page's one accent button: "Start designing". */
export const accentLink = `inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-brand font-semibold whitespace-nowrap text-on-brand transition-[background-color,translate] duration-(--duration-fast) hover:bg-brand/90 active:translate-y-px ${linkFocus}`

export const outlineLink = `inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-surface-border-subtle font-semibold whitespace-nowrap text-copy-primary transition-colors duration-(--duration-fast) hover:bg-subtle ${linkFocus}`

export const quietLink = `inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap text-copy-secondary transition-colors duration-(--duration-fast) hover:text-copy-primary ${linkFocus}`

export const largeLink = "h-12 px-6 text-base"

/** Page width and side margins of every section. */
export const pageWidth = "mx-auto w-full max-w-6xl px-4 sm:px-6"

/** A full-width coloured block, inset from the window's edges. */
export const block = "mx-2 rounded-[2rem] sm:mx-3 sm:rounded-[2.5rem]"

/** Clash Grotesk headings: large, bold and tight. */
export const displayTitle =
  "font-display text-[2.75rem] leading-[0.95] font-semibold tracking-[-0.02em] text-balance sm:text-6xl lg:text-[5.25rem]"

export const sectionTitle =
  "font-display text-4xl leading-none font-semibold tracking-[-0.015em] text-balance text-copy-primary sm:text-5xl"

export const sectionLead = "max-w-2xl text-base text-pretty text-copy-secondary sm:text-lg"

/** The small numbered label above a section title ("01", "Templates"). */
export const eyebrow = "text-sm font-semibold tracking-wide text-brand-ink uppercase"
