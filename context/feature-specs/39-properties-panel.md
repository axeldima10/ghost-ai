Read `AGENTS.md`, `context/redesign-roadmap.md` and specs 36–38 before starting.

Replace the floating color toolbar with a contextual properties panel, Excalidraw-style, where everything about the selection can be changed in a few clicks.

## Implementation

1. Panel.
   - glass island on the left, under the top-left menu; appears when something is selected, slides away when nothing is
   - sections with `kicker` titles; controls are segmented buttons and swatches (no dropdowns for 3–5 options), every option has an icon and a tooltip
   - multi-selection: shows the shared properties; changing one applies to all selected items in one undo step (`room.batch`)
   - keyboard reachable; does not steal focus from the canvas when opened

2. Node section.
   - Component: kind picker (searchable, same catalog as the library) and technology picker (searchable, filtered by kind, free text allowed)
   - Description: one-line input (subtitle)
   - Color: the 8 palette swatches (theme-aware, from spec 36); replaces `NodeColorToolbar`
   - Shape: the primitive shapes, for nodes without a kind or to override it
   - Text size: S / M / L
   - Layer: bring to front / send to back
   - Actions: duplicate (Ctrl/Cmd+D), lock (prevents move and edit), delete

3. Edge section.
   - Flow: sync / async / stream / replication / dependency (icons showing the line style)
   - Protocol: preset chips + free text
   - Action label and note inputs
   - Routing: elbow / curved / straight
   - Stroke: solid / dashed / dotted
   - Arrowheads: start and end pickers (none, arrow, triangle, dot, bar), plus a "swap direction" button

4. Data flow.
   - nodes through `updateNodeData`, edges through `updateEdgeData`, both already synced by Liveblocks; no server calls
   - `locked` is a new optional node field: locked nodes are not draggable or editable until unlocked (React Flow `draggable` / `selectable` handling), shown with a small lock badge

5. Remove `node-color-toolbar.tsx` and its wiring; keep its radio-group keyboard pattern for the swatches.

## Scope Limits

- no free color picker (palette only)
- no per-node font family choice (the canvas style decides)
- no alignment / distribution tools in this spec

## Check When Done

- Selecting a node, an edge, or several items shows the right sections.
- Every change applies immediately, syncs to a second browser and is one undo step.
- Locked nodes cannot be moved or edited until unlocked.
- The panel is fully usable with the keyboard and readable in both themes.
- `npm run build` and lint pass.
