Read `AGENTS.md` and `context/redesign-roadmap.md` (decisions D1–D3) before starting.

Replace the dark-only palette with a premium light + dark design system built on frosted glass, so every later redesign spec styles itself from tokens only.

## Implementation

1. Rewrite the tokens in `app/globals.css`.
   - two themes: `:root` (light, "mist") and `.dark` (graphite); `@custom-variant dark` targets `.dark` and its children
   - keep the existing utility names working (`bg-page`, `bg-surface`, `bg-elevated`, `bg-subtle`, `text-copy-*`, `border-surface-border*`, `text-brand`, `bg-accent-dim`, `text-ai`, `text-success`…) so current components keep rendering; only their values change
   - 60/30/10 roles:
     - 60% neutral surfaces: page `#eef2f4` light / `#0b0d12` dark, cards nearly opaque, subtle surfaces
     - 30% ink: text and primary buttons in ink navy `#14202b` light / `#e8ecf2` dark; secondary and muted text shades that pass WCAG AA on every surface
     - 10% one accent, Ghost violet: `#5b4cf0` light / `#8b80ff` dark, with a soft tint (`--accent-soft`) and a readable "ink" variant for text on light surfaces
   - `--brand` and `--accent-ai` both point at the violet: one identity for brand and AI; cyan is removed
   - status tokens per theme (success, warning, error, info) with a soft tint each
   - glass tokens copied in spirit from the tontouma reference: `--glass`, `--glass-strong`, `--glass-border`, `--glass-highlight`, `--glass-edge`, layered `--glass-shadow`, `--card-shadow`
   - motion tokens: `--ease-spring: cubic-bezier(0.22, 1.2, 0.36, 1)`, `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)`, durations 120 / 200 / 320 ms
   - radius scale stays (`rounded-xl` small, `rounded-2xl` cards, `rounded-3xl` modals); floating islands use `rounded-2xl`
   - keep the shadcn semantic aliases (`--background`, `--primary`…) mapped onto the new tokens; `--primary` is ink, the accent is a separate `accent` button variant applied in app code, not in `components/ui`

2. Add surface utilities in `@layer components`.
   - `.glass` (blur 24px, saturate 170%) for floating chrome; `.glass-strong` (blur 32px) for menus, dialogs and dense text
   - `.surface` for opaque cards
   - `.kicker` (11px, semibold, 0.14em tracking, uppercase, muted) for section labels
   - `.skeleton` with a shimmer
   - `.scrollbar-thin`
   - fallbacks: `prefers-reduced-transparency` and no `backdrop-filter` support → opaque `--card`; `prefers-reduced-motion` → near-zero animations

3. Add the app backdrop.
   - `components/shell/backdrop.tsx`: fixed, `aria-hidden`, two or three radial-gradient glows (violet and blue-slate tints, no blur filter) that drift slowly, plus a faint grain
   - hidden when reduced transparency is requested
   - used behind the home and auth pages; the canvas keeps its own background (spec 36)

4. Add the theme switch.
   - `next-themes` (or an equivalent tiny provider) with `attribute="class"`, `defaultTheme="system"`, light / dark / system
   - no flash on load; `color-scheme` follows the theme
   - React Flow `colorMode` follows the resolved theme
   - Clerk appearance (`lib/clerk-appearance.ts`) uses Clerk's `dark` base theme only in dark mode, variables still mapped to CSS variables
   - a small `ThemeToggle` component (sun / moon / monitor) used later in the navbar and menus; theme changes use a View Transition circular reveal when supported

5. Fonts.
   - UI stays Geist Sans; Geist Mono for technologies, protocols and numbers
   - add `font-feature-settings` for tabular numbers where numbers line up (`.tabular`)
   - the canvas font (Excalifont) comes in spec 36, not here

6. Update `context/ui-context.md`: themes, token table per theme, the 60/30/10 rule and where the accent is allowed (primary call to action, selection, focus ring, AI), glass usage rules (glass for floating chrome only; dense data on opaque surfaces), motion tokens.

## Scope Limits

- do not redesign layouts or components yet (specs 34, 35)
- do not change the node color palette or canvas rendering (spec 36)
- do not modify `components/ui/*`
- no hardcoded hex values in components; tokens only

## Check When Done

- Both themes render the existing app without unreadable text or invisible borders (check every page in light and dark).
- The theme follows the system by default and can be switched without a flash or reload.
- `.glass` and `.glass-strong` fall back to opaque surfaces with reduced transparency.
- Text tokens pass WCAG AA on their intended surfaces.
- `ui-context.md` documents the new system.
- `npm run build` and lint pass.
