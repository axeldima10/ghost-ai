# 52b: Landing premium pass

Status: approved 2026-12-30 with P1–P6 as proposed; implemented 2026-12-30.

Deviations: the clouds in the stack strip keep their names without an icon (the catalog has no AWS, Azure or Google Cloud logo, only per-service icons, which would misname them); the languages show their real icons. The two cursors carry no name tags, so no example people are shown. The stack strip sits on the hero picture's top edge, so more of the diagram fits on the first screen.

Asked by the user on 2026-12-30: make the home page more premium, following the design rules used in the user's Charis Academy project (its `hallmark` design skill and its `context/ui-context.md`). This pass keeps 52a's look (Clash Grotesk headings, ink and accent blocks, pill buttons, glass header), its content, its sections and its wiring. It changes how the page shows the product and how it moves.

## Audit of the current page (2026-12-30, 1280 px, light, French)

Checked against the Charis rules (hallmark "Floor" and Charis `ui-context.md`).

| # | Finding | Where | Rule |
| --- | --- | --- | --- |
| A1 | The first screen shows no product: a text-only ink block over a radial glow and a dot grid. The live diagram, the page's strongest real thing, only starts below the fold. | `hero-section.tsx` | Show, do not describe; the signature is on the first screen; no empty wash |
| A2 | An uppercase, tracked eyebrow above every section title, and above the stack list ("EXEMPLE EN DIRECT", "TROIS ÉTAPES", "DES MODÈLES DANS VOTRE STACK"). | `styles.ts` `eyebrow`, every section | No eyebrow, no label in tracked capitals |
| A3 | A decorative dot inside the hero kicker pill. | hero | No decorative status dot |
| A4 | A `Sparkles` icon in the "Describe" picture. | `how-section.tsx` | No sparkle or star icon (Charis) |
| A5 | Cards inside cards: the pack tree is a grey box inside a white frame, and the demo diagram is a framed panel inside a white card. | how pictures, `demo-frame.tsx` | Never a card inside a card |
| A6 | The stack strip is plain words. The app already has the real technology and cloud icons (spec 48). | hero | Show the real thing |
| A7 | The build pack tile, the largest feature tile, is mostly empty colour. The other tiles are icon, title and text only. | `features-section.tsx` | Show, do not describe; fullness from pictures, not words |
| A8 | Almost nothing moves apart from the demo player: sections appear all at once, and the header never changes. | page | Charis: one fade + 12 px slide on arrival, once; scenes play once in under 5 s |
| A9 | "01 / 02 / 03" numbering is used twice (how it works, then the AI key points), so the second use reads as steps when it is not. | `key-section.tsx` | Numbers only where order matters |
| A10 | The footer is one thin line, so the page ends weakly after the accent block. | `landing-footer.tsx` | A footer with a mast |

## What changes

### 1. Hero: the product on the first screen (A1, A3, A6)
- Same headline, sentence and two buttons. They stay visible at 1280 × 800 without scrolling.
- Under them, still inside the ink block, the URL shortener diagram (the real template, as in the demo) is shown large and cut by the block's bottom edge.
- **On arrival it builds itself once, in under 5 seconds:**
  1. the components fade in, zone by zone;
  2. the connections draw (stroke offset);
  3. one request dot travels browser → load balancer → redirect API → cache and back;
  4. then everything stays still.
- With `prefers-reduced-motion`, or without JavaScript, the finished diagram shows at once.
- The glow and the dot grid are removed. The kicker pill loses its dot.
- The stack strip shows each cloud and language with its real icon (`TechIcon`, spec 48) beside its name, in muted tones.

### 2. Sections: no eyebrows (A2, A9)
- `eyebrow` is removed everywhere; section titles stand alone.
- "How it works" keeps its 01 / 02 / 03, because order matters there.
- The AI key points lose their numbers and get a Lucide icon each (`Lock`, `KeyRound`, `Receipt`).

### 3. Pictures instead of empty tiles (A4, A5, A7)
- **Build pack tile:** shows the real pack file tree on the accent block. The tree is typed out once on arrival, with a still version under reduced motion.
- **Playback tile:** a small three-node strip with one request dot travelling once.
- **Together tile:** two labelled cursors moving across a mini canvas once, then still. The names are example names, labelled as an example.
- **How it works:**
  - "Describe": `Sparkles` is replaced by the Ghost mark;
  - "Export": the tree loses its inner grey box.
- **Demo frame:** the diagram panel loses its own border and background, so the card holds the diagram directly.

### 4. Motion system (A8), CSS only, no new library
- **`Reveal`:**
  - fade plus a 12 px rise, once, when a section's title block enters the screen (IntersectionObserver);
  - visible by default without JavaScript; nothing moves under reduced motion;
  - at most one reveal per section.
- **Scenes** (hero diagram, pack tree, playback strip, cursors):
  - each plays once when it comes near the screen, in under 5 seconds, then stays still;
  - a scene that would loop is not allowed (WCAG 2.2.2).
- **Header:** after 24 px of scroll, the glass bar gets a little more opacity and a soft shadow (opacity and `box-shadow` only, no size change).
- **Controls:**
  - every link and button has hover, active, focus-visible and disabled states;
  - arrows nudge 2 px on hover;
  - only `transform`, `opacity`, `color`, `background-color`, `box-shadow` and `border-color` transition, never `all`, width or height.
- **FAQ:** the answer opens with a `grid-template-rows` 0fr → 1fr transition. The "+" still turns 45°.

### 5. Footer mast (A10)
The Ghost AI wordmark set large (Clash Grotesk) over the existing links and tagline. The theme button stays.

### 6. Page invariants
- `overflow-x: clip` on `html` and `body`.
- One container width (`max-w-6xl`), capped: at 1920 px only the margins grow.
- One primary button style.
- Every colour through the existing tokens; light and dark both checked.

## Not in scope
- No new copy beyond the AI key icons' labels (none are needed: they are decorative).
- No change to the demo player's behaviour, the sign-up flow, the templates, the routes or the SEO.
- No invented numbers, quotes, logos or testimonials.
- No change to `components/ui/*`.

## Decisions to approve
- **P1** The hero diagram builds itself once on arrival (under 5 s), then stays still. *Proposed: yes.*
- **P2** Eyebrows are removed from every section. *Proposed: yes.*
- **P3** The feature tiles each get a small scene that plays once (pack tree typed, request dot, two cursors). *Proposed: yes.*
- **P4** Section reveal: fade plus 12 px, once, at most one per section. *Proposed: yes.*
- **P5** The footer gets a large wordmark mast. *Proposed: yes.*
- **P6** The hero's radial glow and dot grid are removed; the ink block stays plain, and the diagram is its picture. *Proposed: yes.*

## Checks when done
- `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run i18n:check`.
- In the browser, at 390, 768, 1280 and 1920 px, in light and dark, in EN and FR:
  - the hero text and actions are visible at 1280 × 800;
  - every scene plays once and ends still;
  - with reduced motion, everything is still and complete;
  - with JavaScript off, every section's content is visible;
  - keyboard focus is visible on every control;
  - nothing scrolls sideways at 390 px.
