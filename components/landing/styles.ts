/** Shared class names of the home page. */

const linkFocus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

/** The page's one accent button: "Start designing". */
export const accentLink = `inline-flex shrink-0 items-center justify-center rounded-xl bg-brand font-medium whitespace-nowrap text-on-brand transition-colors duration-(--duration-fast) hover:bg-brand/90 ${linkFocus}`

export const outlineLink = `inline-flex shrink-0 items-center justify-center rounded-xl border border-surface-border-subtle bg-surface font-medium whitespace-nowrap text-copy-primary transition-colors duration-(--duration-fast) hover:bg-subtle ${linkFocus}`

export const quietLink = `inline-flex shrink-0 items-center justify-center rounded-xl font-medium whitespace-nowrap text-copy-secondary transition-colors duration-(--duration-fast) hover:text-copy-primary ${linkFocus}`

export const largeLink = "h-12 px-6 text-base"

export const sectionTitle =
  "text-2xl font-semibold tracking-tight text-balance text-copy-primary sm:text-3xl"

export const sectionLead = "max-w-2xl text-base text-pretty text-copy-secondary"
