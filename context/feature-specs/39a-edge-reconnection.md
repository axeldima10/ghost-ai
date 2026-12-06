Read `AGENTS.md`, `context/feature-specs/38-edge-semantics.md`, `context/feature-specs/39-properties-panel.md` and `context/ui-context.md` before starting.

Addendum to spec 39, decided with the user on 2026-12-06: today a connection can only be moved by deleting it and drawing a new one. Let the user grab either end of a selected connection and reattach it to another component or another side, Excalidraw-style.

## Implementation

1. Handles.
   - While a connection is selected (select tool only), each end shows a small round handle: page-colored fill, accent outline, the same look as the node resize handles.
   - Handles are only active on the selected connection, so dragging near the end of an unselected connection never reattaches it by accident.
   - The cursor shows a move cursor over a handle.

2. Reattaching.
   - Drag a handle onto a component (or near one of its sides, within the usual connection radius) to attach that end there. Dropping on another side of the same component moves the end to that side.
   - Dropping on empty canvas, or on the component at the other end (a connection to itself), changes nothing: the connection snaps back. Every connection keeps joining two components (spec 38 scope limit).
   - While dragging, the connection is drawn as the live connection line; the old one is hidden.
   - The connection keeps its ID and everything else: action label, flow, protocol, note, routing, stroke and arrowheads. Only the end that moved changes (its component and side).
   - A locked component can still be the new end: attaching a connection does not change the component itself.

3. Data flow.
   - React Flow's edge reconnection (`onReconnect`, `edgesReconnectable`), handled by `CanvasView`: the change is one `replace` edge change through `onEdgesChange`, so Liveblocks syncs it and it is one undo step. No server calls.
   - The rule that builds the moved connection (or refuses it) is a pure function in `lib/canvas-edges.ts`, covered by `npm run canvas:check`.

## Scope Limits

- no free-floating ends, no waypoints or bending points (spec 38 limits stay)
- no keyboard way to reattach an end in this spec (spec 44, accessibility pass); keyboard users can still delete a connection and draw a new one with the connector tool
- reattaching works with the select tool only

## Check When Done

- Selecting a connection shows a handle at each end; unselected connections show none and cannot be reattached.
- Dragging an end onto another component or side reattaches it, keeping label, protocol, flow, style and arrowheads; dropping on empty canvas or on the other end's component changes nothing.
- The change is one undo step and syncs to a second browser.
- `npm run build`, lint and `npm run canvas:check` pass.
