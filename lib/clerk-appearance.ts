import { shadcn } from "@clerk/ui/themes"

/**
 * Clerk's `shadcn` theme reads the shadcn tokens (`--card`, `--primary`, ...),
 * which globals.css maps onto the project palette, so Clerk follows the light
 * and dark themes without its own theme switch. No hardcoded colors here.
 * Clerk's styles go in the `clerk` CSS layer (declared in globals.css below
 * components and utilities), so app classes can override them.
 */
export const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  variables: {
    colorSuccess: "var(--state-success)",
    colorWarning: "var(--state-warning)",
    // The shadcn theme fills inputs with `--input` (a border tone here).
    colorInput: "var(--bg-elevated)",
    fontFamily: "var(--font-geist-sans)",
    borderRadius: "var(--radius)",
  },
}

/**
 * The sign-in and sign-up card on strong glass: the outer box carries the
 * glass, the inner card and footer are see-through.
 */
export const authCardAppearance = {
  elements: {
    cardBox: "glass-strong rounded-3xl shadow-glass!",
    card: "bg-transparent shadow-none border-0",
    footer: "bg-none bg-transparent",
  },
}
