Read `AGENTS.md`, `context/feature-specs/52-landing-page.md`, `context/feature-specs/47b-concrete-requests.md`, `context/ui-context.md` and `context/architecture-context.md` before starting.

# 52a: Landing redesign and guided example

Status: approved (2026-12-22, R1–R6 as proposed), implemented the same day. The rewritten texts are listed for review in `52a-explanations-review.md`.

Asked by the user on 2026-12-22, after seeing 52 in the browser:

- they like the example's animation and want the videos to look like it;
- the step explanations show under the diagram, far from where the request is: they want an elegant card on the diagram, next to the step;
- the explanations are too blunt: keep the real terms, but explain like a clear, patient teacher, so a beginner can follow;
- the home page does not look premium: the theme switch (three buttons) and the language switch in particular;
- they love the design of paykko.com and want the home page (and other pages if useful) to take after it, typeface included.

## What we take from paykko.com, and what we don't

We reproduce the design language, not the brand. Taken:

- a display typeface with character for headings (Clash Grotesk, the one paykko uses; free for commercial and web use from Fontshare under the ITF Free Font License, to confirm and keep with the files);
- very large, bold, tight headings (48–72px on desktop), short lines;
- full-width colour-block sections instead of cards on a grey page;
- scroll storytelling: one picture pinned in the middle (their phone, our diagram) while the text and numbered tabs (01, 02, 03) change around it;
- a clean header: logo, a few links, one strong button;
- FAQ as soft filled rows with a round "+" icon;
- generous spacing, few elements per screen.

Not taken: their logo, photos, phone screens, texts, partner logos and their green and lime brand colours. Copying those would make the page look like theirs and is not allowed. We have no customer logos or figures to show either (spec 52: nothing invented).

## Implementation

1. Typeface and look.
   - Clash Grotesk self-hosted with `next/font/local` (`--font-display`), headings of the home page only; Geist stays for body text and the app.
   - Sections: hero on a deep ink block, example on the page colour, "how it works" pinned storytelling, features in colour blocks, templates, AI key, FAQ rows, closing call to action on an accent block.
   - Colours stay tokens; R1 decides the palette.

2. Header.
   - Logo, anchor links (Example, How it works, Templates, FAQ), language, theme, "Sign in", "Start designing".
   - Theme: one round button whose sun turns into a moon (rotation and fade, 300ms; still with reduced motion). It follows the system until clicked (R3).
   - Language: a small menu with a flag and the code ("🇬🇧 EN", "🇫🇷 FR"), the full name in the list (R4). Same control on the auth pages.
   - On a phone: logo, language, "Start designing", and a menu button for the rest.

3. Guided example.
   - The explanation moves onto the diagram: a card anchored next to the component the request reaches (above or below, never off the diagram), with an arrow pointing at it. It shows the step number, "Load balancer → Shorten API", the message in code, and the explanation.
   - The card appears with the packet's arrival (fade and 6px rise, 200ms) and stays until the next step. With reduced motion, no animation.
   - On a phone the card sits under the diagram (the diagram is too small to hold it), as now.
   - The steps list and the controls stay.

4. Explanations rewritten (R5).
   - Every hop of every scenario (`scenarios.*` in `messages/*.json`, used by the home page and by play mode in the app) and every role text.
   - Style: a teacher talking to a beginner. One idea per sentence. A technical term is kept and explained the first time ("a load balancer, the front door that shares requests between servers"). Say why, not only what. Two or three short sentences per hop, no longer.
   - Same rules in French ("vous", French typography).
   - The EN / FR table is shown to the user before merging.

5. Videos.
   - The example draws the diagram from data (vector, one element at a time), which is the approach of spec 49 (premium video renderer, approved, not built yet). Spec 49 takes this example as its visual reference: the lit connection, the packet, the halo on the two components, and the anchored explanation card.

## Decisions to validate

| # | Question | Proposal |
| --- | --- | --- |
| R1 | Palette | Keep Ghost violet as the accent and add deep ink blocks (dark sections in both themes), paykko's contrast without its colours |
| R2 | Where the new typeface goes | Home page headings only; the app keeps Geist (readability of dense screens) |
| R3 | Theme control | One sun / moon button on the home page and in the app's menus, system by default |
| R4 | Flags | Yes, with the code next to them (a flag alone names a country, not a language) |
| R5 | Explanations | Rewrite all 8 templates' scenarios and roles, not only the URL shortener (the app shows the same texts) |
| R6 | Videos | Fold this look into spec 49 rather than patching the current export |

## How it was built

- **Typeface:** Clash Grotesk 600 and 700, `app/fonts/clash-grotesk.ts` (`--font-clash`, used through the `font-display` utility), loaded by the home page only. Its license (ITF Free Font License) allows self-hosting for our own site but forbids redistributing the files, and the repository is public: the files are gitignored and `scripts/fetch-display-font.mjs` downloads them from Fontshare before `dev` and `build` (`predev`, `prebuild`).
- **Ink blocks:** `dark ink-block` on a section (`app/globals.css`): `.dark` gives it the dark tokens, `.ink-block` a deep background a step above the dark page. Used by the hero, the AI key section and one feature tile. The closing block is `bg-brand`.
- **Header:** `LandingHeader` (anchor links from `lg`, `LandingMenu` below), `LanguageMenu` and `ThemeButton` (`components/shell`), which replace the old segmented controls everywhere (navbar, sidebar, workspace island, auth pages).
- **How it works:** `HowStory` (client): the picture column is `position: sticky` from `lg`, an `IntersectionObserver` on a band across the middle of the window picks the active step, the 01 / 02 / 03 tabs scroll to a step. Below `lg`, each step shows its picture.
- **Guided example:** `placeDemoCard` (`demo-diagram.tsx`) uses `previewLayout` (exported from `template-preview.tsx`) and `placeHopCard` (`hop-card-placement.ts`): it tries below, above, right and left of the reached component, keeps the card inside the diagram, never over the two lit components (names included), and hides the fewest others. Positions are in the diagram's viewport units, written in CSS as `cqw` of the diagram box. The server places the still's card with an estimated size; the player measures the real card before paint and places it again. The card comes in with each step (not on the packet's arrival: the explanation describes the whole hop and needs the reading time).

## Scope limits

- no copied asset, text or brand colour from paykko.com
- no smooth-scroll library: native scrolling, `position: sticky` for the pinned section
- no new page (blog, pricing)

## Check when done

- everything in 52's "Check when done", again
- the anchored card never covers the two lit components and never leaves the diagram at 768 and 1280 px
- the rewritten texts read aloud in under 15 seconds per hop; `i18n:check`, `canvas:check`
- Lighthouse mobile: performance, accessibility and SEO at 90 or more with the new typeface
