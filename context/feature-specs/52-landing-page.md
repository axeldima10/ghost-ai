Read `AGENTS.md`, `context/ui-context.md`, `context/architecture-context.md` and `context/code-standards.md` before starting. Read the caching and metadata guides in `node_modules/next/dist/docs/` before writing the page.

Status: approved and implemented (2026-12-19); L1 to L4 as proposed. See the 52 entry of `progress-tracker.md`.

Give Ghost AI a public home page. Today `/` sends visitors straight to sign-in, so nobody sees what the product does before creating an account. The page shows the product itself: a real diagram that plays, not stock pictures.

## Goal

A visitor understands within a few seconds what Ghost AI does (describe a system, get a senior-grade diagram, then a spec and a build pack for their coding agent) and can start in one click.

## Implementation

1. Route.
   - `/` becomes public in `lib/auth-routes.ts` (exact match only: nothing else opens up)
   - signed-in users still go to `/editor`; the check stays inside `Suspense` and never delays the page for visitors
   - the page content is prerendered wherever the locale allows it; no database, Liveblocks or AI call

2. Sections, in order.
   - Header: logo, language switch, theme, "Sign in", "Start designing" (accent)
   - Hero: one sentence on the result, one line of support, "Start designing" and "See an example" (scrolls to the demo)
   - Demo: the URL shortener drawn and played with its real request messages; a visitor can switch cloud and language and see icons and requests follow (`applyStack`, spec 51)
   - How it works: describe, refine on the canvas, export (spec and build pack)
   - What you get: senior-grade diagrams, lessons and request playback, build pack for any coding agent, working together live
   - Templates: the eight starter templates as cards with previews
   - Your own AI key: which providers work, that a key is required, and how it is stored (only what `architecture-context.md` states)
   - Questions: five short answers (price of AI use, stacks, languages, coding agents, data)
   - Closing call to action and footer

3. Demo.
   - reuse `TemplatePreview` and the pure flow code (`findScenarioFlows`, `hopMessage`); no editor, React Flow or Liveblocks in the page's bundle
   - loads after the hero; a still diagram shows first and stays when reduced motion is on or JavaScript fails
   - pause control; keyboard operable

4. Starting.
   - "Start designing" opens sign-up, then the projects home
   - a template card opens sign-up and keeps the choice, so the new user lands on that template (same `sessionStorage` approach as `PendingStart`)

5. Text and look.
   - every sentence in `messages/en.json` and `messages/fr.json` under `landing`, in the voice of `ui-context.md`
   - design tokens only, light and dark, 60/30/10; glass on the header only
   - no invented numbers, customer logos or testimonials

6. Search and sharing.
   - title, description, Open Graph image (the diagram), `robots` and `sitemap`
   - the signed-in app and the auth pages stay out of search results

## Decisions to validate

| # | Question | Proposal |
| --- | --- | --- |
| L1 | Main audience | Developers and students preparing system design interviews or starting a project |
| L2 | Pricing section | None for now: say only that AI use is billed by the user's own provider |
| L3 | Language URLs | Keep the cookie (one URL, as in the app); `/en` and `/fr` later if search traffic in French matters |
| L4 | Demo interaction | Playback plus the stack switch; no free prompt without an account |

## Scope limits

- no blog, pricing page, contact form, newsletter or analytics
- no AI run for signed-out visitors
- no change to the signed-in home

## Check when done

- tsc, lint, build, `i18n:check`, `canvas:check`
- signed out: `/` shows the page and every other protected route still redirects (API: 401); signed in: `/` goes to `/editor`
- headless Chrome, EN and FR, light and dark, at 390, 768 and 1280 px: no overflow, no console error, keyboard order, reduced motion
- Lighthouse on a production build, mobile: performance, accessibility and SEO at 90 or more
- a template chosen signed out opens after sign-up
