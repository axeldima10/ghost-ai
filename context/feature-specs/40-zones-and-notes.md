Read `AGENTS.md`, `context/redesign-roadmap.md` (D7) and spec 36 before starting.

Add the two things every senior architecture diagram has besides boxes and arrows: boundaries that show where components run (region, VPC, subnet, tier, trust zone) and notes that explain decisions and trade-offs.

## Implementation

1. Zones (new node type `canvasZone`).
   - data: `{ label, zoneKind, color }`, `zoneKind` one of `region`, `availability-zone`, `vpc`, `subnet-public`, `subnet-private`, `cluster`, `tier`, `trust-boundary`, `group`
   - rendering: large rounded rectangle, very light tinted fill, dashed border for network boundaries and solid for groups, title tag in the top-left corner with an icon (`kicker` style)
   - always drawn below normal nodes; resizable; no connection handles
   - nodes dropped inside a zone become its children (React Flow `parentId`, positions relative to the zone, `extent` not forced so nodes can be dragged out); moving a zone moves its children
   - created from the library panel's Layout section ("Zone") or by selecting nodes and pressing Ctrl/Cmd+G ("Group into zone"), which wraps them with padding; Ctrl/Cmd+Shift+G ungroups
   - edges keep connecting nodes across zones

2. Notes (new node type `canvasNote`).
   - data: `{ text, tone }`, `tone` one of `info`, `tradeoff`, `risk`, `decision` (colors: neutral, amber, red, violet), each with an icon
   - sticky-note look (Excalifont in Sketch mode), free text up to 500 chars, auto-height, edited like node labels
   - created with the Note tool (N)

3. Free text (new node type `canvasText`): plain text on the canvas for titles ("Checkout flow — v2"), no background, created with the Text tool (T).

4. Schema and consistency.
   - the canvas schema now has three extra node types; update `types/canvas.ts`, `parseCanvasSnapshot` (zones before their children; reject a `parentId` that is missing or not a zone; cap nesting at 3 levels), `toCanvasSnapshot` (keep `parentId`), `spec-input`, the MiniMap and the template preview
   - Liveblocks: check that `parentId` and child ordering sync correctly through `useLiveblocksFlow`, and that deleting a zone asks "Delete the zone only, or everything inside?"
   - document the types in `architecture-context.md`; invariant 5 (same schema for users, templates and AI) still holds

5. Spec generation describes zones (which components run where) and turns notes of tone `decision`, `tradeoff` and `risk` into the matching spec sections.

## Scope Limits

- no automatic layout inside zones
- no images or embeds
- the AI uses zones and notes in spec 41, not here

## Check When Done

- Zones can be created empty, from a selection, resized, nested, moved with their children and ungrouped.
- Notes and text can be created, edited and colored by tone.
- Save / reload and two-client sync keep parents, children and order.
- Specs mention zones and include decisions, trade-offs and risks from notes.
- `npm run build` and lint pass; the snapshot script covers zones, notes, text and invalid parents.
