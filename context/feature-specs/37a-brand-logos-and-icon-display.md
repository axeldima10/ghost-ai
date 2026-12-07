Read `AGENTS.md`, `context/feature-specs/37-system-component-catalog.md`, `context/feature-specs/39-properties-panel.md` and `context/ui-context.md` before starting.

Addendum to spec 37, decided with the user on 2026-12-06: make components look like the real technologies, not only labeled shapes. Two parts: logos in their brand colors, and a per-node "Icon" display (the AWS / draw.io look). Full-color multi-color logos and cloud provider icon packs (AWS, GCP, Azure) are out of scope; they need a second icon source and a license review.

## Implementation

1. Brand-colored logos (`lib/brand-colors.ts`).
   - In the Clean canvas style, a technology logo is drawn in its brand color (simple-icons `hex`). In Sketch it stays monochrome in the node's text color, so it matches the hand-drawn look.
   - The library panel and the properties panel's technology picker also show brand colors, in both canvas styles.
   - Readability: each logo gets one color per theme with at least 3:1 contrast (WCAG, graphics) against every node fill of that theme. A color that already reads is kept. Otherwise it is darkened (light theme) or lightened (dark theme) only as much as needed. Black, white and gray logos (Next.js…) switch to near-black or near-white rather than turning gray.
   - Rendering: `ComponentIcon` takes a `brand` prop and sets `--logo-light` / `--logo-dark`, picked with the `dark:` variant.

2. Icon display (`display`).
   - `CanvasNodeData` gains optional `display?: "shape" | "icon"`. Absent means `shape`, which is never stored. Only nodes with a `kind` can be shown as an icon: a node whose kind is removed falls back to its shape, and removing the kind drops `display`.
   - Icon display draws a rounded tile in the node's palette colors: hand-drawn in Sketch, dashed for external kinds. The tile holds the icon or logo at about half its size. The label and subtitle sit under it, on the canvas. Tile side = min(node width, half its height), within 32–112 px.
   - Properties panel: a "Display" row (Shape / Icon) under "Type and technology". With no component in the selection it is disabled and explains why. Switching resizes each node around its center: icon = 144×144, shape = its kind's default size (or its shape's default size when it no longer has its kind's shape). The switch is one undo step and locked nodes stay as they are.
   - Saved and loaded like the other node fields (`parseNodeAppearance` / `nodeAppearanceOf`): an unknown value makes the node invalid on load and is dropped on save.

3. Icon size in the shape display grows with tall nodes: 16–26 px (was 16–22 px).

## Checks

- `npm run canvas:check`:
  - every logo's colors reach 3:1 on every node fill of both themes, read from `app/globals.css`;
  - `display` round-trips, is written only when `icon`, and invalid values are rejected;
  - only components can be shown as an icon;
  - switching resizes around the center and back;
  - tile sizes.
- Headless Chrome on a temporary preview page:
  - tile layout, label and subtitle under the tile, long labels not cut;
  - brand colors in Clean (light and dark), monochrome in Sketch;
  - the panel switch (icon at 144×144 around the same center, back to the kind's size);
  - disabled for plain shapes.

## Out of scope

- The AI design tools do not set `display` (spec 41 may add it).
- Full-color logos and cloud provider icons, which need another source and a license review.
