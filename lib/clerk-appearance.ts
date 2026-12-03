import { dark } from "@clerk/ui/themes"

/**
 * Clerk's dark theme with its variables pointed at the project palette
 * (CSS custom properties from globals.css). No hardcoded colors here.
 */
export const clerkAppearance = {
  theme: dark,
  variables: {
    colorPrimary: "var(--accent-primary)",
    colorPrimaryForeground: "var(--bg-base)",
    colorDanger: "var(--state-error)",
    colorSuccess: "var(--state-success)",
    colorWarning: "var(--state-warning)",
    colorBackground: "var(--bg-surface)",
    colorForeground: "var(--text-primary)",
    colorMuted: "var(--bg-subtle)",
    colorMutedForeground: "var(--text-muted)",
    colorInput: "var(--bg-elevated)",
    colorInputForeground: "var(--text-primary)",
    colorBorder: "var(--border-default)",
    colorRing: "var(--accent-primary)",
    colorNeutral: "var(--text-primary)",
    fontFamily: "var(--font-geist-sans)",
    borderRadius: "var(--radius)",
  },
}
