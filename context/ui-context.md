# UI Context

## Theme

Two themes, light ("mist", the `:root` tokens) and dark ("graphite", the `.dark` tokens), defined as CSS custom properties in `app/globals.css` and mapped to Tailwind tokens via `@theme inline`. The default follows the system; users can pick light, dark or system with `ThemeToggle` (`components/shell/theme-toggle.tsx`, a radio group; switching plays a circular View Transition reveal unless reduced motion is on). The choice is stored per browser in `localStorage` (`ghost-theme`); `ThemeScript` (in the root layout's `<head>`) applies the `dark` class and `color-scheme` on `<html>` before the first paint, and `useTheme()` (`hooks/use-theme.ts`, a `useSyncExternalStore` over `lib/theme.ts`) gives components the preference and the resolved theme. React Flow's `colorMode` follows the resolved theme. Clerk uses its `shadcn` theme, which reads the shadcn tokens, so it follows both themes.

A `.theme-light` class (since 47) brings the light tokens back inside a dark page: the dark variant is `.dark` minus anything under `.theme-light`. The animated export uses it to draw a light video from a dark workspace (and `.dark` for the reverse).

Components must use these tokens — no hardcoded hex values or raw Tailwind color classes like `zinc-*`. Write styles once; the tokens change per theme.

### Color rule: 60 / 30 / 10

- **60% neutral surfaces**: page, surfaces, glass. Quiet, so the user's diagram carries the color.
- **30% ink**: text, icons and primary buttons (`bg-primary` is ink navy in light, near-white in dark).
- **10% one accent, Ghost violet**: only for the main call to action (`bg-brand text-on-brand`), selection, the focus ring and AI. Brand and AI share the accent (`--accent-ai` = `--accent-primary`); there is no second accent.
- Node colors (canvas content) and status colors (meaning) are outside the rule.

| Role                    | CSS variable             | Light       | Dark        | Utility                   |
| ----------------------- | ------------------------ | ----------- | ----------- | ------------------------- |
| Page background         | `--bg-base`              | `#eef2f4`   | `#0b0d12`   | `bg-page`                 |
| Surface (cards)         | `--bg-surface`           | `#fbfcfd`   | `#12151c`   | `bg-surface`              |
| Elevated surface        | `--bg-elevated`          | `#ffffff`   | `#181c24`   | `bg-elevated`             |
| Subtle surface          | `--bg-subtle`            | `#e3e8ec`   | `#1f242e`   | `bg-subtle`               |
| Hairline border         | `--border-default`       | ink 10%     | white 8%    | `border-surface-border`   |
| Stronger border         | `--border-subtle`        | ink 18%     | white 15%   | `border-surface-border-subtle` |
| Primary text (ink)      | `--text-primary`         | `#14202b`   | `#e8ecf2`   | `text-copy-primary`       |
| Secondary text          | `--text-secondary`       | `#344250`   | `#b8c0cc`   | `text-copy-secondary`     |
| Muted text              | `--text-muted`           | `#56636f`   | `#8a94a3`   | `text-copy-muted`         |
| Faint (placeholders, decoration only) | `--text-faint` | `#8a96a2` | `#5a6372` | `text-copy-faint`  |
| Accent (Ghost violet)   | `--accent-primary`       | `#5b4cf0`   | `#8b80ff`   | `bg-brand`, `text-brand`  |
| Text on accent          | `--accent-on`            | `#ffffff`   | `#0b0d12`   | `text-on-brand`           |
| Accent as text          | `--accent-ink`           | `#4a3bd9`   | `#a99fff`   | `text-brand-ink`, `text-ai-text` |
| Accent tint             | `--accent-primary-dim`   | violet 12%  | violet 12%  | `bg-accent-dim`           |
| Error / soft            | `--state-error(-soft)`   | `#b42323`   | `#ff7b7b`   | `text-error`, `bg-error-soft` |
| Success / soft          | `--state-success(-soft)` | `#136b34`   | `#4ade80`   | `text-success`, `bg-success-soft` |
| Warning / soft          | `--state-warning(-soft)` | `#8a5100`   | `#f3c057`   | `text-warning`, `bg-warning-soft` |
| Info / soft             | `--state-info(-soft)`    | `#1f5bc4`   | `#8fb3ff`   | `text-info`, `bg-info-soft` |

Every text token except `--text-faint` passes WCAG AA (≥ 4.5:1) on all four surfaces in both themes (checked with a contrast script when the values were set). The page background utility is `bg-page`, not `bg-base`: a color token named `base` would collide with the `text-base` font size. shadcn semantic tokens (`--primary`, `--card`, …) are aliases of these.

### Surfaces and glass

- `.glass` (blur 24px, saturate 170%): floating chrome — islands, sidebars, popovers. `.glass-strong` (blur 32px, more opaque): menus, dialogs and anything with dense text.
- `.surface`: opaque card for lists, forms and dense data. Do not put dense data on plain `.glass`.
- `Backdrop` (`components/shell/backdrop.tsx`): fixed drifting radial glows plus a faint grain behind the auth pages and the projects home, so glass has depth. The canvas has its own background.
- Helpers: `.kicker` (11px uppercase section label), `.skeleton` (shimmer), `.tabular` (tabular numbers), `.scrollbar-thin`, shadows `shadow-card` / `shadow-glass`.
- Fallbacks: `prefers-reduced-transparency` or no `backdrop-filter` support → glass becomes opaque `--bg-surface` (the `--glass` / `--glass-strong` tokens too, so `bg-glass-strong` follows) and the backdrop is hidden.
- shadcn components that set their own `bg-popover` and ring (dialog, sheet, dropdown menu) get `glass-strong bg-glass-strong shadow-glass ring-0`: the background utility replaces `bg-popover` and `shadow-glass` keeps the glass shadow.
- Clerk renders in the `clerk` CSS layer (`cssLayerName`, layer order declared at the top of `globals.css`), so app classes override it; the sign-in / sign-up card uses `authCardAppearance` (`lib/clerk-appearance.ts`).

### Motion

- Easing: `ease-spring` (`cubic-bezier(0.22, 1.2, 0.36, 1)`) for things that pop in; `ease-out-expo` (`cubic-bezier(0.16, 1, 0.3, 1)`) for entrances and reveals.
- Durations: `--duration-fast` 120ms (hover, press), `--duration-base` 200ms (most transitions), `--duration-slow` 320ms (panels). Nothing animates longer than 400ms except ambient background drift.
- `.enter`: page entrance, fade + 12px rise with `ease-out-expo` (400ms). In lists set `--stagger` (the item index) to delay each item by 40ms, capped at 8 steps.
- `.card-lift`: interactive cards lift 2px with `--glass-shadow` on hover and press to 0.98 (individual `translate` / `scale` properties, so it combines with `.enter`).
- `.ai-glow` (breathing violet glow around what the AI is working on), `.ai-progress` (slim line with a sweeping accent gradient; still line with reduced motion), `.message-enter` (chat message fade + 6px rise, 200ms).
- `.story-node` / `.story-edge`: the auth diagram loop (nodes pop in, connections draw, `--step` × 600ms).
- Delight pass (since 43): `--duration-draw` (250ms) for new edges drawing themselves (`lib/edge-draw-in.ts`, Web Animations on stroke-dashoffset); `.ai-arrival` (nodes the AI adds scale in from 0.96 with a violet glow); `.island-enter` (islands and panels pop in with `ease-spring`, opacity + scale only so it never fights a translate); `.badge-pulse` (the Docs tab badge pulses once; Specs tab before 46); `.fade-in` (hints and coach marks). `[data-exporting]` drops hover halos and transitions while the canvas is exported.
- Play mode (since 47, building since 47a): nothing is shown until it is reached. The request path shows only the components and connections reached so far (and their zones); what appears at a step fades and scales in with an accent halo, the current connection turns to the accent (`--canvas-edge: var(--accent-primary)`, 2.5px) and draws in, and a small accent packet travels along it (hollow for async and stream, two packets with a lag for replication, back and forth for two-way). Components passed earlier stay at 70%. A step travels 900ms and pauses 500ms at 1×; speeds 0.5×, 1×, 2×. The view fits what is shown at each step. Stepping back hides later additions. With reduced motion nothing animates and there is no packet or autoplay.
- Lesson mode (since 47a): the diagram builds one decision at a time, the same appear animation; the step's route is lit in the accent with a looping packet, and a card (code, numbers) sits above what was just added, counter-scaled to keep its size. Status colors tag the step: brief and recap `bg-accent-dim`, problem `error-soft`, solution `success-soft`, trade-off `warning-soft`; the key idea box is `bg-accent-dim` with a lightbulb, the watch-out box `bg-warning-soft`. Metric tiles (`.glass`) ring in the brand color when a step changes them, the old value struck through.
- `prefers-reduced-motion: reduce` turns animations and transitions off globally; `.enter`, `.story-*` and `.card-lift` are switched off explicitly so their end state shows.

## Typography

| Role      | Font       | CSS Variable        |
| --------- | ---------- | ------------------- |
| UI text   | Geist Sans | `--font-geist-sans` |
| Code/mono | Geist Mono | `--font-geist-mono` |
| Canvas labels (Sketch) | Excalifont | `--font-excalifont` |

Both fonts are loaded via `next/font/google` and applied as CSS variables on the `<html>` element. The base `body` uses Geist Sans with `antialiased`. Geist Mono is also for technologies, protocols and numbers on the canvas (the node subtitle slot); use `.tabular` where numbers line up. Canvas labels in Sketch use Excalifont (`font-sketch`, `--font-sketch` = Excalifont then Geist), loaded in the workspace only (see Canvas Style).

Fonts per element (spec 50): components, zone titles, notes, text and connection labels can each be hand-drawn (Excalifont, `font-sketch`), normal (Geist, `font-sans`) or code (Geist Mono, `font-mono`, set slightly tighter); without a font they follow the canvas style (Sketch hand-drawn, Clean normal). The properties panel ends with a font row ("Aa" in each font); the canvas menu has "Default font" (Follow style / Hand-drawn / Normal / Code). Every font stack ends with a generic family (`sans-serif`, `monospace`), so nothing ever falls back to a serif font, exports included.

## Border Radius

Radius increases with surface depth — smaller for inner elements, larger for outer containers.

| Context           | Class         |
| ----------------- | ------------- |
| Inline / small UI | `rounded-xl`  |
| Cards / panels    | `rounded-2xl` |
| Modal / overlay   | `rounded-3xl` |

## Canvas

### Canvas Style: Sketch / Clean

A per-user view preference (`lib/canvas-preferences.ts`, `useCanvasPreferences`; `localStorage` `ghost-canvas-style`, default Sketch), switched from the workspace menu ("Canvas style"). Rendering only: nothing is stored in the diagram or synced to collaborators.

- **Sketch:** shapes and edges are hand-drawn with rough.js (`lib/sketch-paths.ts`) as SVG paths: roughness 1, solid soft fill (hachure off), 1.5px strokes, seeded by the node or edge ID so strokes never change between renders, screens or reloads. Paths are memoized per (id, shape, size) for nodes and per (id, path) for edges, in small LRU caches; colors are applied with CSS variables, so a palette or theme change reuses the cached paths. Labels use **Excalifont** (`font-sketch`).
- **Clean:** crisp CSS / SVG shapes (rectangle, pill and circle as CSS borders, the others as stretched SVG outlines), 1.5px palette stroke, labels in Geist.

Excalifont: the Latin subset (Basic Latin, Latin-1 and common punctuation: English and French) from the Excalidraw repository, `app/fonts/excalifont/Excalifont-Regular.woff2`, with its SIL Open Font License in `OFL.txt` beside it. Loaded with `next/font/local` (`app/fonts/excalifont.ts`, variable `--font-excalifont`) and applied by `WorkspaceShell` only; other characters fall back to Geist.

### Node Color Palette

8 palette names, stored on the node (`NODE_COLOR_NAMES` in `types/canvas.ts`; default `neutral`). Each name has a fill, a stroke and a text color per theme, as CSS variables in `globals.css` (`--node-<name>-fill`, `--node-<name>-stroke`, `--node-<name>-text`), read through `nodePalette()` (`lib/node-colors.ts`) and always applied in `style` (CSS variables do not resolve in SVG presentation attributes). Text on fill is ≥ 4.5:1 for every entry in both themes (checked with a contrast script; at least 11:1 in practice).

| Name    | Light fill / stroke / text      | Dark fill / stroke / text       |
| ------- | ------------------------------- | ------------------------------- |
| neutral | `#f4f6f8` / `#3b4754` / `#14202b` | `#1f2329` / `#8a94a3` / `#e8ecf2` |
| blue    | `#dcebfd` / `#1f4f8c` / `#0f2a4d` | `#10233d` / `#52a8ff` / `#d6e8ff` |
| purple  | `#ebe4fb` / `#57389a` / `#2a1a4d` | `#2e1938` / `#bf7af0` / `#f0e2fb` |
| orange  | `#fde5cf` / `#94470c` / `#482306` | `#331b00` / `#ff990a` / `#ffe6c7` |
| red     | `#fbdedd` / `#982427` / `#4b1113` | `#3c1618` / `#ff6166` / `#ffdcdd` |
| pink    | `#fadcea` / `#952458` / `#4a102a` | `#3a1726` / `#f75f8f` / `#ffdbe7` |
| green   | `#dbf2e0` / `#226b39` / `#0f381c` | `#0f2e18` / `#62c073` / `#d7f5de` |
| teal    | `#d5f1ed` / `#126a61` / `#08352f` | `#062822` / `#0ac7b4` / `#cdf7f1` |

Light: soft pastel fill, ink-tinted stroke, ink text. Dark: deep tinted fill, vivid stroke, light text. Legacy stored hexes (the old dark fills) render as their name. The properties panel's color swatches show each entry in the current theme (fill, stroke ring, text dot); the minimap uses the fill and stroke.

### Node Anatomy

`NodeShapeView` (`components/editor/node-shape.tsx`) lays out slots inside the shape: optional icon (top or left), the label, an optional one-line subtitle in Geist Mono (`text-[11px]`, muted), an optional status dot (not filled yet). The label size scales with the node (14–18px, `clamp` on container units, set on the label box inside the size container: container units on the container itself would resolve against the viewport), is balanced (`text-wrap: balance`) and never overflows: it is clamped to the lines that fit (ellipsis) and the full text is in a tooltip when cut (`NodeLabel`).

System components (nodes with a `kind`, since 37) fill the slots: the icon is, since 48, the technology's full-color icon when it has one (`lib/generated/tech-icons.ts`: SVG Logos for products, the vendor's official architecture icon for AWS, Azure and Google Cloud services), else its simple-icons logo (in its brand color in Clean, since 37a), else the kind's illustrated icon (`KindIcon`, `components/editor/kind-icons/`). Since 51, logos keep their brand colors in Sketch too; cloud services keep their official icon (the vendors' terms forbid recoloring it). Sized 16–26px with the node; it sits left of the label on wide nodes (width ≥ 1.6 × height) and above it otherwise. The subtitle is the technology's name (catalog name or free text), else the description. An empty label shows the kind's name ("Cache") as normal text, and as the placeholder while editing. External kinds get a dashed outline (`6 4`) in both styles. Nodes without a kind render exactly as plain shapes (a description alone still shows as the subtitle).

Icon display (since 37a, `display: "icon"`, components only): instead of the shape, a rounded tile in the palette colors (hand-drawn in Sketch, dashed for external kinds) holding the icon or logo at about half the tile's size, with the label and subtitle underneath on the canvas. Tile side = min(node width, half its height), 32–112px; switching to it sizes the node 144×144 around its center, switching back gives the kind's default size.

Brand colors (since 37a, `lib/brand-colors.ts`): a logo keeps its brand color when it reaches 3:1 against every node fill of the theme, else it is darkened (light) or lightened (dark) just enough; black/white/gray logos switch to near-black / near-white. Used on Clean canvas nodes, in the library and in the technology picker.

- Text size (since 39): small 12–14px, medium 14–18px (the default), large 18–26px, each scaling with the node.
- Locked (since 39): a small lock badge on the top-right corner (`bg-elevated`, hairline border, 12px Lucide `Lock`); no resize handles, no label editing, not draggable, not deletable, still selectable.
- Selection: a 1.5px accent outline 4px outside the node with small square corner resize handles (Excalidraw-like); the shape keeps its own stroke.
- Hover: a very light accent halo (`--canvas-halo`, drop shadow following the shape); connection handles appear as before.

### Edge Style

Edges say how components talk (spec 38): the flow, the protocol, the action and a small note. Edge color: the `--canvas-edge` token (`#3b4754` light, `#e2e8f0` dark), arrowheads included. Stroke width is thin (1.5px) — edges are visually secondary to nodes. Dimmed at rest (55%), full while hovered, selected or edited; a wide invisible hit area (24px) makes them easy to click.

Visual grammar (`lib/edge-style.ts`; an explicit `stroke` or `arrowheads` on the edge wins over the flow):

| Flow          | Stroke                          | Heads (default)        |
| ------------- | ------------------------------- | ---------------------- |
| none (old edges) | solid                        | arrow at the target    |
| `sync`        | solid                           | arrow at the target    |
| `async`       | dashed (`6 5`)                  | arrow at the target    |
| `stream`      | dashed, flowing slowly toward the target (`.edge-flow`: `stroke-dashoffset`, 1.6s loop) | arrow at the target |
| `replication` | dotted (`1 4`, round caps)      | arrows at both ends    |
| `dependency`  | dotted, no animation            | arrow at the target    |

- Request/response: two heads (`start: arrow`).
- Arrowheads (`EdgeMarkerDefs`, `components/editor/edge-markers.tsx`): `arrow` (open chevron), `triangle` (filled), `dot`, `bar`, or `none`, per end. Shared SVG markers in `--canvas-edge`, fixed size whatever the stroke width, pointing outward at either end; crisp in both canvas styles.
- Routing: `elbow` (smooth-step with 10px corners, the default), `curved` (bezier), `straight`. Whatever the routing, the label is placed on the drawn path by the label layout (spec 38a, below). The line drawn while connecting follows the routing new edges get.
- Flow animation is off with `prefers-reduced-motion` and while the canvas has more than 150 edges.
- Label: a pill reading `protocol · action` — protocol in Geist Mono 11px (preset names such as `gRPC`, `HTTP/2`, `S3 API`; never translated), a muted ` · `, then the action (`gRPC · charge card`), cut at 280px (`EDGE_LABEL_MAX_WIDTH`, since 51) with "…" (full text in the `title`, and in the properties panel). A protocol alone shows on its own. The note (`≈ 12 ms`, `only on a miss`) is a smaller muted badge (10px, `tabular`, also cut at 280px) centered under the pill, 2px below it; it shows when the label sits on or beside its line, or while the connection is hovered or selected (otherwise invisible, its room kept).
- Label placement (spec 38a): labels never tangle with the arrows. Each label goes, in order: (1) on a horizontal stretch of its path long enough for it plus 12px each side (its background covers the line); (2) beside a vertical stretch, 8px left or right, never across it; (3) above, below or beside the path, then further away. A spot is refused over a component, note, shape, zone title or another label (zone outlines may be crossed), and avoided across another connection's line (lines sharing the label's trunk, or meeting it at the same handle, do not count). Selected first, then widest, then by ID; computed every frame after a change on every client, never saved. A label is hidden until placed; while edited it stays where it was. An empty connection's hint shows at the midpoint and is not placed. Same in Clean and Sketch, lesson mode and the image export. Double-click (or Enter on the focused pill) edits the action inline; protocol, flow and note are edited in the properties panel (spec 39).
- Ends, paths and placed labels (spec 50): ends attach anywhere on the drawn outline with a 4 px gap before an arrowhead; automatic ends face the other component, spread along a shared side and line up when two facing ends nearly match. Elbow paths go around components and zone titles, and parallel segments are kept 12 px apart. A selected connection shows a dot on each end (drag along an outline: snaps to 25 / 50 / 75% within 6 px, Alt for free; drop in the middle: automatic again) and a small bar on its first inner segment (drag to move it, double-click to reset), drawn above the nodes. Its label drags onto its line (within 12 units) or anywhere, with a dotted leader line when it is more than 12 units away; a grip beside it moves it with the arrow keys (Shift for 10) and resets it on double-click. The properties panel has "Reset label position" and "Reset path". Labels are drawn above the lines and unselected nodes.
- Sketch: the line is a rough.js stroke over the same path (seeded by the edge ID, dashed / dotted / animated like the Clean line), the clean path below keeps the heads and the hit area, and labels use Excalifont (the protocol stays in Geist Mono).
- New edges copy the user's last chosen routing, stroke and arrowheads (per browser, like Excalidraw); an edge drawn from a queue, stream or topic starts as `async`.
- Reattaching (spec 39a): a selected connection shows a small dot at each end (page fill, `--accent-primary` outline, move cursor), only with the select tool. Dragging a dot onto another component's side (or another side of the same component) moves that end and keeps everything else; dropping on empty canvas snaps it back. The note badge ignores the pointer so it never covers a dot.

### Node Shapes

7 supported shapes, defined in `types/canvas.ts` as `NODE_SHAPES`. Complex shapes (diamond, hexagon, cylinder, queue) are rendered as inline SVGs rather than CSS borders.

- `rectangle` — default general-purpose node
- `diamond` — decision / gateway
- `circle` — event / endpoint
- `pill` — service / process
- `cylinder` — database / storage
- `hexagon` — external system / boundary; load balancers, gateways, reverse proxies
- `queue` — a horizontal cylinder (rounded ends, right-hand rim): message queues, event streams, pub/sub topics (since 37)

Component kinds pick their shape by convention (`lib/system-components.ts`): databases and storage are cylinders, queues and streams the queue shape, traffic routers hexagons, users and admins circles (120×120) with a person icon, clients rectangles with a device icon, serverless functions pills, external services dashed rectangles. Category colors: clients green, edge teal, compute blue, data orange, messaging pink, platform neutral, external purple.

### Zones, Notes and Free Text

Since 40 (`components/editor/canvas-zone.tsx`, `canvas-note.tsx`, `canvas-text.tsx`).

- Zone: a large rounded rectangle (`rounded-2xl`) with a light tint (its palette stroke at 5%), always under every other node. Network zones (region, availability zone, VPC, public / private subnet, trust boundary) have a dashed border, cluster, tier and group a solid one; hand-drawn in Sketch. Top-left, a kicker-style tag (uppercase `text-[11px]`, tracked, palette fill) with the kind's Lucide icon (Globe, Building2, Cloud, Network, LockKeyhole, Boxes, Layers, ShieldCheck, Group) and the title, or the kind's name when it has none; double-click the tag to rename it. The zone is grabbed by its tag or its border (the inside lets the canvas through: clicks there pan or select). Resizable, no connection handles.
- Note: a sticky note (`rounded-md`, `shadow-card`) in its tone's colors (`--note-{info,tradeoff,risk,decision}-{fill,stroke,text}`: neutral, amber, red, violet; text contrast ≥ 11:1 in both themes) with a small header: the tone's icon (Info, Scale, TriangleAlert, CircleCheck) and name. Text in Excalifont in Sketch, Geist otherwise, up to 500 characters, height following the text, width resizable from its sides.
- Free text: no background, `text-xl` semibold, width resizable from its sides; it disappears when left empty.
- Notes and free text are edited like labels: they open in edit mode when placed with their tool, Enter or double-click to edit, Escape, Ctrl/Cmd+Enter or clicking away to finish.

### Connection Handles

Small circular handles (`--canvas-handle` fill, `--canvas-handle-border` ring), hidden by default, revealed on node hover. Appear at all four sides of a node.

### Canvas Background

The canvas sits on `--bg-base`: page mist in light, graphite in dark. Grid per user (`localStorage` `ghost-canvas-grid`, menu "Grid"): subtle dots in `--canvas-grid` (default), fine lines in `--canvas-grid-line`, or none.

## Component Library

shadcn/ui on top of Tailwind. No custom design system. Components live in `components/ui/` (button, card, dialog, input, avatar, tabs, scroll-area, textarea, dropdown-menu, sheet, tooltip). Use the `shadcn` CLI to add new components rather than writing them from scratch. App-level shell pieces live in `components/shell/` (`GhostMark`, `Backdrop`, `ThemeToggle`, `LanguageSwitch`, `UserMenu`) and the projects home in `components/home/`.

## Layout Patterns

- App shell (`EditorShell`, the projects home only): a floating glass navbar (`.glass`, `rounded-2xl`, `h-12`, 8px from the edges) with the Ghost AI mark (link to the projects home), the page title, then theme toggle (md+), language switch (lg+) and the user menu. The workspace has no navbar (see below).
- Project sidebar: large screens, a floating `.glass` panel below the navbar (`top-16 left-2 bottom-2`, `w-72`) with a search field (filters as you type, accent- and case-insensitive; `/` focuses it from anywhere but a text field or dialog), a "My projects" / "Shared with me" tab switcher with counts, styled like the AI sidebar's (the search filters both lists and the counts follow; when only the other tab matches, a link switches to it; it opens on the tab holding the open project), the current project in the accent tint (`bg-accent-dim text-brand-ink`) and rename / delete in a `…` menu (shown on hover or focus with a mouse, always on touch). It collapses to an icon rail (`w-14`: expand, search, new project, projects as initials); the home starts expanded and makes room for it. Small screens: a left sheet opened from the navbar's menu button, which also holds the language switch and theme toggle.
- Public home page (`components/landing/`, since 52): one column, `max-w-6xl`, over the `Backdrop`. The sticky header is the only glass; cards are `.surface`. The accent is for "Start designing", the request being played and step numbers. Sections: hero, example, how it works, what you get, templates, AI key, questions, closing. The theme switch moves to the footer below md.
- Projects home (`EditorHome`): backdrop glows, a greeting with the user's first name and the time of day (browser time; hidden until hydrated), one line of guidance, the "Describe a system" prompt box (`.glass-strong`, `rounded-3xl`, Enter creates), quick starts (blank canvas + starter templates with previews), recent projects as cards (thumbnail of the saved canvas, name, relative edit time, collaborator avatars, skeletons while loading) or, for a first-time user, an empty state drawn from canvas shapes with one action.
- Auth pages: backdrop, a `.glass` story panel (three beats and a self-drawing diagram) on large screens, the Clerk card on `.glass-strong`, the language switch in the top-right corner (no theme toggle since 2026-12-06: the theme follows the system until changed in the app).
- Editor workspace (`WorkspaceShell`): the canvas fills the viewport and the chrome floats over it as glass islands (`.glass`, `rounded-2xl`, 12px from the edges, `h-12` for the top ones), Excalidraw-style. Top-left (`WorkspaceTitleIsland`): menu (back to projects, rename (owner), templates, canvas style Sketch / Clean, grid dots / lines / none, theme), project name as the page `<h1>` (owner: click to rename inline; Enter saves, Escape cancels, errors in a small glass note under the island), save status as a dot + word ("Saved" / "Saving…" / "Offline" when the Liveblocks connection drops / "Not saved" after a failed save; click saves now; the word hides below lg). Top-center: the tool bar (`CanvasToolbar`). Top-right (`WorkspaceActionsIsland`): collaborator avatars (lg+) and the user menu, Play (since 47), Share in the accent (label at xl+), the AI button (`ai-glow` while generating). Bottom-left (`CanvasControls`, `bottom-16`, above the Liveblocks badge, which `CanvasRoom` places bottom-left with `badgeLocation`): zoom out / zoom % (click resets to 100%) / zoom in, fit view, undo / redo. Bottom-right: help ("?", the shortcuts sheet), with the minimap beside it at lg+. The side islands are capped at `calc(50% - 15.25rem)` on md+ so they never reach the centered tool bar. Below `md`: the side islands share the top row, the tool bar becomes the single bottom bar (also `bottom-16`, above the badge; scrolls sideways, ends with undo / redo) and the zoom and help islands hide (pinch to zoom). The library panel (K) floats on the left below the top-left island; the AI status pill sits below the tool bar.
- Tool bar: Select (V/1), Hand (H/2), Components (K/3, toggles the library panel), Rectangle (R/4), Diamond (D/5), Ellipse (O/6), Cylinder (C/7), Connector (A/8), Text (T/9) and Note (N/0) (click the canvas to place one, in edit mode), then the lock (Q, keeps the tool after placing). One table, `CANVAS_TOOLS` in `lib/canvas-tools.ts`, feeds the bar, `useKeyboardShortcuts` and the shortcuts sheet. Each button shows its number in the bottom-right corner and a tooltip (shadcn `Tooltip`) "Rectangle — R or 4"; the active tool uses the accent tint (`bg-accent-dim text-brand-ink`, `aria-pressed`). Numbers also match on `event.code`, so they work on AZERTY. Shortcuts are ignored while typing and while a dialog or menu is open; Escape closes the library or returns to Select. Select: drag selects, middle mouse pans. Hand: any drag pans, nothing is selected. Shape tools: click places the default size centered on the click, drag draws the size (min `MIN_NODE_SIZE`), and shapes can still be dragged from the bar onto the canvas; the connector draws an edge from the node under the press to the node under the release, through the facing sides. Space + drag pans with every tool. After placing, the tool returns to Select unless locked. Tool state is local to each user (`useCanvasTool`).
- Properties panel (`PropertiesPanel`, since 39, Excalidraw-style): a `.glass` island on the left under the top-left island (`w-64`, ends above the zoom island and scrolls inside), shown while something is selected, sliding away (fade + 16px left, `--duration-slow`, `ease-out-expo`) when nothing is; next to the library panel while that is open (hidden under it below md). Header: what is selected ("Component", "Connection", "3 items selected"). Sections with `kicker` titles. Components: Type and technology (two searchable pickers that open in place inside the panel, no dropdown layer; technology filtered by the type, free text allowed), Display (Shape / Icon, since 37a; disabled with a hint when no selected node has a type), Description (Geist Mono field), Color (the 8 swatches in one row), Shape (the 7 shapes), Text size (S / M / L) and Layer (send to back / bring to front) side by side, Actions (duplicate — Ctrl/Cmd+D, lock toggle, delete in error tint on hover). Connections: Flow (five icons drawing each flow's line, the flow's name under the row), Protocol (preset chips in Geist Mono, the pressed one in the accent tint, plus a field for other protocols), Action, Note, Routing and Stroke side by side, Arrowheads (Start and End rows: none, arrow, triangle, dot, bar), Actions (swap direction, delete). Options are segmented controls and swatches (no dropdowns for 3–8 options), each with an icon and a tooltip; checked options use the accent tint (`bg-accent-dim text-brand-ink`). Several items: the controls show the shared value, "Mixed" otherwise, and a change applies to all in one undo step. Locked selection: a notice and disabled controls except duplicate and the lock. Text fields apply on Enter or blur (Escape restores). Keyboard: every control is in the tab order, a group is one tab stop with arrow keys / Home / End; mouse presses keep the focus on the canvas. Since 40 the panel has one section per kind of item selected, separated by a hairline: components, zones (kind as nine icon options with the name under the row, title, color, then ungroup, duplicate, delete), notes (tone as four icon options, duplicate, delete), free text (a hint, duplicate, delete), connections.
- Library panel (`ComponentLibraryPanel`, K / 3): a `.glass` panel on the left (`w-72`, below the top-left island, above the zoom island). Search field (accent-, case- and punctuation-insensitive; English and French kind names, technology names and aliases whatever the UI language: "lb", "redis", "file d'attente"; Escape clears it, then closes the panel), results as rows (icon, name, and the kind under a technology's name). Without a search: "Recently used" chips (per browser, `localStorage` `ghost-library-recent`, 8 items), one `kicker` section per category with its kinds as a two-column list of icon + name rows and its technologies as small Geist Mono logo + name chips, then a "Layout" section (since 40: the Zone item, click or drag, and a hint about grouping the selection with Ctrl+G) and a one-line hint. Click places the item at the center of the view (a zone is placed empty, 480×320, at the center; an item dropped or placed over a zone goes inside it) (moved to the nearest free spot, selected); drag drops it under the cursor. A technology places its kind with `tech` set (Redis = cache + redis). Since 48, a segmented Cloud filter under the search field (All / AWS / Azure / Google Cloud, hidden while searching; the group is named "Cloud") narrows the sections to that cloud's services, as chips only, with a one-line hint; searching "aws", "azure", "gcp" or "google cloud" lists a provider's services. Primitive shapes stay in the tool bar.
- AI sidebar: floating `.glass-strong` panel on the right below the top-right island (full width below md), resizable from its left edge by pointer or arrow keys (320–520px, `lib/ai-sidebar-width.ts`, `localStorage` `ghost-ai-sidebar-width`). Header: Ghost AI mark (`ai-glow` while working), name and state; Architect / Specs as a segmented control (neutral track, active tab raised on `bg-elevated`). Chat: user bubbles in ink, AI messages on glass beside the AI mark, `.message-enter` entrance; while a run is active the working strip is a slim `.ai-progress` gradient line with the current step. Composer: auto-growing, Enter sends, Shift+Enter new line, send in the accent; suggestion chips above it while the chat is empty.
- Template gallery (`StarterTemplatesModal`, since 42, opened from the menu's Templates item): the editor dialog on strong glass (`sm:max-w-4xl`). Top row: category chips (All, Classic interview, Infrastructure, Starting point; `aria-pressed`, pressed one in the accent tint) and a search field (accent- and case-insensitive; matches name, description, topics, category and level in the UI language; Escape clears it first). Cards in a 1/2/3-column scrolling grid: preview, name, two-line description, a level badge (Lucide Signal Low / Medium / High + "Beginner" / "Intermediate" / "Advanced"). An empty search shows one sentence and "Clear search". A card opens its details in place: "All templates" back link (focused; going back refocuses the card), a large preview, name, level, description, "What you'll learn" (three check bullets), "Topics" chips, a one-line hint, and the footer actions "Add to canvas" (outline) and "Replace canvas" (accent). Both import as one undo step and fit the view; the dialog closes.
- "Your stack" step (since 51, `TemplateStackStep`, same dialog): the details' footer offers "Use the recommended stack" (imports at once) and "Use this template" (opens the step). Questions as chip radio groups: cloud, back-end language and, only when the template has them, web front-end, mobile app and main data store. The recommended stack and its reason sit in a tinted band with "Use recommended"; the preview and the list of components with their icon and product follow each choice, and fixed components say "Same on every stack". Footer: "Replace canvas" and "Add to canvas" (accent).
- Template previews (`TemplatePreview`, also used by the home's quick starts and project thumbnails): zones as faint rounded frames (dashed for network boundaries), components in their kind's shape and color (dashed outline for external services), notes as small tone cards, connections from outline to outline with their flow's stroke (dashed async and stream, dotted replication and dependency) and small arrowheads; no text.
- Canvas overlays: the AI status pill is `.glass`; live cursors are the user's color with a name badge and 150 ms position smoothing.
- Command palette (since 43, `components/shell/command-palette.tsx`, Ctrl/Cmd+K in the workspace and on the home, plus a ⌘K button in the home navbar): cmdk in a `.glass-strong` dialog at 18% from the top (`sm:max-w-xl`). Groups Actions, Insert (zone, note, every catalog component and technology), Navigate (recent projects), Ask Ghost AI (the typed text). Our own ranking (`lib/command-search.ts`) with English and French keywords on every item; shortcuts on the right through `ShortcutKeys` (⌘ on Mac, Ctrl elsewhere).
- Shortcuts sheet (since 43, `ShortcutsDialog`): "?", the bottom-right help island, the menu or the palette. Built from one table, `lib/shortcuts.ts` (with the tools from `CANVAS_TOOLS`), which `useKeyboardShortcuts` also uses; two columns, Tools + Ghost AI | Edit + View (P, play the flows, is in View since 47).
- Toasts (since 43, `AppToaster`, sonner): bottom-center, `.glass-strong`, `rounded-2xl`, one optional action in the accent tint. Used for success with a follow-up ("Spec ready — Open", "Link copied", "Template added — Undo"); errors stay inline next to what failed.
- First run (since 43): coach marks (`CoachMarks`: spotlight ring + glass card over the tool bar, the library button, then the AI button; Skip / Next / Got it; once per user per browser) and the empty-canvas hint (`EmptyCanvasHint`, centered, three buttons; fades out on the first node).
- App language (since 51): a compact EN / FR switch (`LanguageSwitch compact`) in the top-right island from `xl`, and a Language group in the workspace menu at every size. It changes the interface; text already on the canvas belongs to the document and keeps its language.
- Icons by default (since 51): components added by Ghost AI, the library and the templates are drawn as their icon (144 × 144, `display: "icon"`). Shapes stay available in the properties panel, and existing diagrams keep their drawing. A line at the bottom of an icon starts below the name, and other lines go around the name.
- Brand colors (since 51): technology logos keep their brand colors in Sketch and Clean; only a kind's own icon is outlined in Sketch. The tile keeps the category's color.
- Connection labels (since 51): the label is the request that travels (`POST /api/links`, `INSERT links`, `OrderPlaced`), never translated, two at most joined with ` · `; the note (40 characters) is the human sentence, translated.
- Play mode (since 47, `PlayMode` in `components/editor/play-mode.tsx`): the Play button in the top-right island opens a menu (since 47a) with Lesson (graduation cap, L) and Request path (route), each with a one-line hint and disabled with the reason when unavailable; P opens that menu, L starts the lesson; the workspace menu and the palette list both. While playing the button becomes Exit (Square, `aria-pressed`); it is disabled with a tooltip saying why when the canvas has nothing to play. The minimap, controls and shortcut help hide while playing. While playing the tool bar slides away (inert), the AI panel hides, nothing can be selected, edited or deleted, and drag / wheel still pan and zoom. A caption card (`.glass`, `role=region`, bottom-center) shows "3 / 9", "Load balancer → Shorten API", the label, a "how" sentence for the flow type ("Synchronous: Load balancer waits for the answer"), protocol · flow · note, and a "New" box ("Starting point" at step 1) with the component reached for the first time: name · kind role and its description, with the controls: previous, play / pause, next, restart, speed (radio group), a flow picker when there are several entry points, Export animation (clapperboard) and Exit. Keys: Space play / pause, ← / → step, Home restart, Escape exits (focus goes back to the Play button). Each step is announced in a polite live region. A flow is named "From {first component}". Since 47b a request path on a template plays its hand-written scenarios first ("Bob opens a short link"), named in the picker: the caption shows the route (with "· response" on the way back), the message as on the wire in a mono pill ("GET https://sho.rt/x7Kp2Qa") and one sentence; each hop rests 2s more to be read. A component reached for the first time gets a card above it in the canvas (`bg-surface`, `shadow-card`, `w-72`, counter-scaled): "Starting point" / "New" · name · kind, then its role in this architecture (computed flows: the kind's role and the description); two cards at once sit side by side. Connection labels are hidden while a request path plays.
- Lesson mode (since 47a, `LessonMode` in `components/editor/lesson-mode.tsx`): a panel on the right (`.glass`, `role=region`, `md:top-[4.5rem] md:right-3 md:bottom-3 md:w-96`; a bottom sheet below md with an expand toggle) with the lesson name (a picker when the canvas has several lessons), Replay and Exit; then "Step 3 / 9" and the tag, the title, the explanation, the key idea and watch-out boxes, and "What you'll learn" with the bullets ticked as steps cover them; Back and "Next: {step name}" (Finish at the recap), focused on entry. Metric tiles sit top-left, a step rail (numbered dots and names, `aria-current=step`, click to jump) bottom-center on md+. No autoplay. Keys: ← / → step, Home / End, R replays the step, Escape exits. Each step is announced in a polite live region.
- Animation export (since 47, `ExportAnimationDialog`: menu "Export animation…", the palette or the caption card): flow (one line when there is only one), MP4 1280 × 720 or 1920 × 1080 / GIF 960 × 540, light or dark (defaults to the current theme), 0.5×, 1× or 2× (0.5× since 47b), show the caption, a line saying it is made on the computer and nothing is uploaded. MP4 is disabled with a line saying why when the browser can't encode H.264. While exporting: a progress bar and Cancel; the file downloads as `{project}-{flow}-{yyyy-mm-dd}.mp4|gif` and the dialog closes. The video opens on a 1s title card ("{project} · From Browser"), plays each step with the caption band at the bottom and ends on 1.5s with the whole flow lit. Since 47b the video builds like play mode: only what the request has reached is drawn, a new component fades in with a short accent halo and its role card above it, zones appear with their first component, travelled connections stay as thin lines with arrowheads, the current one is in the accent; a scenario hop's caption shows the route ("· response" on the way back), the message in mono and the sentence on up to two lines. Since 47c the dialog exports a content picked from one list (stories, lessons, request paths, in `optgroup`s): a story is one imported template with its scenarios as chapters ("URL shortener · 2 chapters"), one person doing both; "Show the caption" is offered for stories and paths only, and lesson mode has an "Export as a video" button (clapperboard) in its panel header. The video design (`lib/story-overlays.ts`, overlays rendered from HTML with the app's fonts, system fonts after them): a backdrop of the base color with two soft accent glows and a 22px dot grid (GIF: the base color only, to keep the file small); glass cards (elevated gradient, hairline border, 20px radius, deep shadow); uppercase pill chips (accent, muted, success, warning, error). Title card 3s: logo + "Ghost AI", a kicker chip ("Architecture explained · 1 min", "Lesson · 9 steps", "Request path · 8 steps"), "How it works:" then the name in a 56px accent gradient, the template's description, a glass card with the chapters ("Program", 01, 02 with step counts) or "What you'll learn", and "Project · {name}" at the bottom. Story steps: logo + project top left, chapter chips top right (done ✓, current in the accent), a lower-third glass caption (a step box "3 / of 8", the route, the message in mono in the accent ink, the sentence on two lines), role callouts with a pointer above (or below) newly reached components, a segmented progress bar at the bottom (done tinted, the current one filling). A camera frames what is shown so far (up to 2.2× zoom) and moves over 0.8s; callouts wait for it. Between chapters (1.8s): the diagram dims and a centered card says "Chapter 2 of 2" and the chapter's name. Lesson steps: "Lesson · name" top left, metric tiles below (changed ones with an accent border and the old value struck through), a right glass panel (step x / y, tag chip, title, paragraphs, key idea, watch-out, mono card) with the progress bar at its foot, the route lit with a looping packet. End card 4s: the whole diagram faded in on the right, "Recap" chip, "What you've seen", the template's three learn bullets (a path: its step count), the cut note when steps were dropped, "Made with Ghost AI". Overlays that change fade in and rise 8px over 300ms; the title fades into the first step.
- Export (since 43, menu "Export image…" or the palette, `ExportImageDialog`): PNG or SVG, optional transparent background, 48px padding, the theme's page background otherwise; selection outlines, handles and hover halos are left out (`data-export-ignore`, `[data-exporting]`).
- Canvas helpers (since 43): snap to grid (24px, Shift+S or the menu, per browser `ghost-canvas-snap`); alignment guides (accent lines when a dragged node lines up with a neighbor's edge or center, it snaps to them).
- Model badges (since 45b, the model menu `AiModelMenu` and the AI settings dialog's model list): small pills after the model name (`rounded-full`, `px-1.5 py-0.5`, `text-[0.65rem] font-semibold`). "Recommended" in the accent (`bg-brand/12 text-brand-ink`) on the provider's one recommended model, listed first; "Tested" in green (`bg-success-soft text-success`) after it. One muted hint line under the curated model list in both: "Recommended: the best balance of quality and cost for system designs and specs." OpenAI-compatible lists show neither.
- Modals and dialogs (`EditorDialog`): centered, `.glass-strong`, `rounded-3xl`. Only the main action uses the accent (`dialogPrimaryAction`); a destructive main action is solid error (`dialogDestructiveAction`); other actions are `outline`.

## Icons

Lucide React. Stroke-based icons only — no filled variants. Exceptions on canvas nodes and in the library (spec 48, `ComponentIcon`):

- **Kind icons** (`KindIcon`): drawn for Ghost AI on a 48 × 48 grid, 3-unit round strokes, two tones of one color. Classes in `app/globals.css`: `ki-o` outline, `ki-t` tone (the ink at 22%), `ki-h` highlight (`--bg-page`), `ki-f` solid detail. The ink is the node's palette stroke (`--ki-ink`); `data-outline` (Sketch) drops the fills.
- **Technology icons**: full color, generated by `scripts/generate-tech-icons.ts` (svgo, IDs prefixed `ti-<id>`, checked safe), drawn unmodified. On the dark theme, an icon whose main color is below 3:1 against the node fill sits on a 4px rounded light badge (`--logo-badge`: transparent in light, `#e9ecf1` in dark).
- **simple-icons** fallback (filled, theme-adjusted brand color; see `lib/brand-colors.ts`).

All are nominative use only; sources and terms in `THIRD_PARTY_NOTICES.md`. Icon sizes: `h-4 w-4` for inline, `h-5 w-5` for buttons, `h-8 w-8` for feature icons in empty states.

## Languages

English and French (`next-intl`, no locale in URLs). Every user-facing string, including `aria-label`s, titles and error messages, lives in `messages/en.json` (the source of truth, type-checked) and `messages/fr.json`, grouped by area: `common`, `auth`, `home`, `projects`, `share`, `editor`, `canvas`, `ai`, `specs`. `npm run i18n:check` fails on missing or extra keys and on different `{placeholders}`. Client components use `useTranslations`; server components use `getTranslations`. Sentences with emphasis use rich text (`t.rich`, `<b>` tag). The language switch (`LanguageSwitch`, "English" / "Français") sits on the auth pages, and the user menu (`UserMenu`) offers the other language ("Afficher en français" / "Show in English", written in that language). Never use flags for languages. Dates use `useLocalDateFormat` (next-intl formatters in the browser's time zone); API `{ error }` texts are never shown: hooks map the failure (`requestFailure`) to translated messages.

## Voice and wording

- Speak to the user directly: "you" in English, "vous" in French. Short sentences, plain words.
- Buttons are verbs that say what happens: "Create project" / "Créer le projet", "Delete project" / "Supprimer le projet". Avoid "OK", "Submit", "Yes".
- Say what happened and what to do next. Never blame the user and never show error codes: "We couldn't reach Ghost AI. Check your connection and try again." rather than "Error 502".
- Destructive actions say what will be lost and whether it can be undone: "… will be deleted for everyone. This can't be undone."
- Empty states: one sentence of why plus one action ("No one else yet. Invite someone to design together.").
- No jargon in the app's chrome (no "room ID", "payload", "feed"); system design vocabulary stays precise (load balancer, cache, queue), and French keeps the term engineers actually use ("load balancer", "cache", "file de messages").
- Typography: French puts a non-breaking space before `?`, `!`, `:` and `;` ("Supprimer ce projet ?"); use the ellipsis character `…`; keep straight apostrophes (`'`) in both languages.

### Glossary

| English          | Français                 | Notes                                              |
| ---------------- | ------------------------ | -------------------------------------------------- |
| project          | projet                   |                                                    |
| canvas           | canevas                  |                                                    |
| collaborator     | collaborateur            | "people with access" / "personnes ayant accès" in the share dialog |
| owner            | propriétaire             |                                                    |
| spec             | spécification            | "spec" is fine in short UI labels                  |
| template         | modèle                   |                                                    |
| node / component | composant                | users see "component", never "node"                |
| edge / connection| connexion                | users see "connection", never "edge"               |
| share / invite   | partager / inviter       |                                                    |
| sign in / sign up| se connecter / s'inscrire| Clerk's own screens use `@clerk/localizations`     |
