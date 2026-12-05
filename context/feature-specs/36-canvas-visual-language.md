Read `AGENTS.md`, `context/redesign-roadmap.md` (D3, D4, D7) and `context/ui-context.md` before starting.

Give the canvas its own visual language: a hand-drawn Sketch mode and a crisp Clean mode, a node palette that works in both themes, and a node anatomy ready to carry system design information.

## Implementation

1. Theme-aware node palette.
   - keep the 8 palette names (`neutral`, `blue`, `purple`, `orange`, `red`, `pink`, `green`, `teal`) so the AI tools and templates keep their vocabulary
   - each name defines, per theme, `fill`, `stroke` and `text`:
     - light: soft pastel fill, ink-tinted stroke, ink text (like the designed-to-scale diagrams: peach, sky blue, lavender fills with dark strokes)
     - dark: deep tinted fill, vivid stroke, light text (close to today's pairs)
   - define them as CSS variables (`--node-blue-fill`…) in `globals.css`, read by the renderer; contrast text/fill ≥ 4.5:1 in both themes
   - **storage change:** `CanvasNodeData.color` stores the palette **name** instead of a dark hex. Readers accept both: a legacy hex maps to its name through the old `NODE_COLORS` fills (`lib/node-colors.ts` → `toNodeColorName`). Update `parseCanvasSnapshot` (normalizes to names), the AI canvas tools, templates, `spec-input` and the MiniMap. Rooms with old data keep rendering without migration.

2. Canvas style: Sketch / Clean.
   - a per-user view preference (`localStorage`, default Sketch), switched from the top-left menu; nothing is stored in the diagram
   - **Sketch:** shapes and edges drawn with `roughjs` (MIT) into SVG, seeded by the node ID so a shape never "jitters" between renders; low roughness (≈1), hachure off by default (solid soft fill), labels in **Excalifont**
   - **Clean:** today's crisp SVG/CSS shapes with the new palette, labels in Geist
   - Excalifont: bundle the woff2 with `next/font/local` (check the license file shipped with the font — OFL — and keep it next to the font); load it only in the workspace
   - memoize rough paths per (id, shape, size, palette, theme) so dragging stays at 60 fps with 200 nodes

3. Node anatomy (`node-shape.tsx`, `node-label.tsx`).
   - layout slots: optional icon (top or left), label (main), optional subtitle line in Geist Mono (`text-[11px]`, muted), optional status dot — the slots render nothing until specs 37 and 40 fill them
   - label typography scales with node size (14–18px), never overflows (clamp + ellipsis with full text in a tooltip)
   - selection: 1.5px accent outline offset 4px with small square corner handles (Excalidraw-like), not a recolored border
   - hover: very light accent halo; connection handles appear as before

4. Canvas background.
   - light: page mist with a subtle dot grid; dark: graphite with dots
   - optional grid toggle in the menu (dots / lines / none), per user

5. Text on canvas uses `text-wrap: balance`.

## Scope Limits

- no new node fields yet (`kind`, `tech`… are spec 37)
- edges keep their current behavior; only their color follows the theme (spec 38 does the rest)
- no change to Liveblocks wiring or autosave

## Check When Done

- Old canvases (hex colors) load and render with the right palette entry; saving writes names.
- Every palette entry is readable in light and dark, in Sketch and Clean.
- Sketch shapes stay stable while dragging, resizing and on reload; 200 nodes pan smoothly.
- The Sketch / Clean and grid choices persist per user and do not sync to collaborators.
- `npm run build` and lint pass; the snapshot round-trip script still passes with legacy and new colors.
