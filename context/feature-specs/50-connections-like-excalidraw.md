Read `AGENTS.md`, `context/feature-specs/38-edge-semantics.md`, `context/feature-specs/38a-edge-label-placement.md`, `context/feature-specs/39a-edge-reconnection.md`, `context/feature-specs/36-canvas-visual-language.md` and `context/ui-context.md` before starting.

# 50: Connections like Excalidraw (free labels, spread arrows, shaped paths, fonts)

Asked by the user on 2026-12-08, after 38a and 48. They want:

- to move connection labels wherever they want;
- arrows that attach to components more naturally, because several arrows today sit on top of each other;
- the feel of Excalidraw;
- a choice of fonts.

The premium video (49) comes after this spec and reuses its geometry.

## Why it feels stiff today

- **Four fixed attach points.** Each component has one handle in the middle of each side (`HANDLE_POSITIONS` in `canvas-node.tsx`). Every connection leaving the same side leaves from the same point, so their first segments overlap. In the URL shortener template, the load balancer sends two lines out of its right handle, and they share a trunk.
- **Labels are placed only by code.** 38a finds a good spot, but when it is not the one the user wants, they cannot move it.
- **Paths can't be shaped.** An elbow line always breaks at the middle. The user cannot move a segment to go around something.
- **Lines can share a corridor.** Two elbow lines between nearby components can run on the same horizontal and look like one.
- **One font per style.** Clean uses Geist, Sketch uses Excalifont. A note in code font or a hand-drawn title on a clean canvas is not possible.

## How Excalidraw does it (checked 2026-12-08)

- An arrow **binds** to a shape, not to a handle. Its end stays on the shape's outline, with a small gap, and follows the shape when it moves. Dropping an end near the outline binds it. Holding Ctrl while dragging places it freely without binding.
- **Elbow arrows** route orthogonally around shapes. Dragging a segment's midpoint moves that segment, and the arrow keeps the change.
- A text bound to an arrow sits at its middle, and the arrow is cut around it.
- **Fonts:** each text element has its own family. The three defaults are hand-drawn (Excalifont), normal (Nunito) and code (Comic Shanns); more are in a list.

We take the binding, the segment dragging and the per-element font. We go further on labels: they can be dragged anywhere, which Excalidraw does not allow.

## 1. Attach anywhere on the outline (binding)

- **Attach point:** a connection end is a point on the component's outline, stored as a side and a position along that side:

  ```ts
  type EdgeAnchor = { side: "top" | "right" | "bottom" | "left"; at: number } // at in [0, 1], 0.5 = middle
  ```

  It is stored in `CanvasEdgeData` as `sourceAnchor` and `targetAnchor`, both optional. Shapes that are not rectangles (ellipse, diamond, cylinder, hexagon) project the point onto their real outline, so the arrow touches the drawn shape, not its bounding box.
- **Automatic ends (default):**
  - an end without an anchor is automatic, and the side is chosen per frame from the two components' positions (`facingSides`, as today);
  - when several automatic ends share one side, they **spread along it**: evenly, between 20% and 80% of the side, and ordered by where the other end is, so lines don't cross right at the component;
  - the result is computed by every client and never stored (like 38a).
- **Fixed ends:**
  - dragging a connection end along a component's outline shows a dot that snaps to 25%, 50% and 75% of each side (within 6 px), and stores the anchor;
  - the end then stays at that point when the component moves or is resized;
  - dropping the end in the component's middle (the inner 40%) makes it automatic again, as in Excalidraw;
  - Alt while dragging disables the snapping.
- **Connecting:**
  - dragging from a component's edge (the 4 handles stay as visible hints) or from anywhere on its outline (a 10 px band, cursor `crosshair`) starts a connection;
  - dropping on the target's outline fixes the end where it was dropped, and dropping on its body makes the end automatic.
- **Gap:** the arrowhead stops 4 px before the outline (Excalidraw's binding gap), so the head is never hidden under the border.
- **Old diagrams:** `sourceHandle` and `targetHandle` stay as they are. An edge with a handle and no anchor is read as fixed at the middle of that side (`at` 0.5), so it looks exactly as before. Only edges created or moved after this spec spread automatically.
- **Templates:** template edges become automatic: their handles are dropped from `build.ts`. That is how the load balancer's two lines stop overlapping.

## 2. Paths that avoid things and can be shaped

- **Smarter elbow routing (automatic):**
  - among the orthogonal routes from one end to the other (break in the middle, near the start, near the end, or around on either side), the route that goes through no other component and crosses the fewest lines wins;
  - a tie keeps the shortest;
  - this is the same candidate approach as 38a, run before label placement.
- **No shared corridors:** two elbow segments that run parallel, closer than 10 px and overlapping by more than 16 px, are pushed apart to 12 px, evenly around their shared middle.
- **Move a segment:**
  - a selected elbow connection shows a small handle at the middle of each inner segment;
  - dragging it moves that segment, perpendicular to it;
  - the moved segment is stored as `bend: { axis: "x" | "y"; value: number }` in flow coordinates. This maps to React Flow's `centerX` / `centerY` for a three-segment elbow; a path with more segments stores its first inner segment only;
  - double-clicking the handle resets the bend.
- **Curved connections:** a handle at the curve's middle moves its control point, stored as `bend` with `axis: "xy"` and `{ x, y }`.
- **Straight connections:** no handle.
- **A moved path is kept** when components move: the bend is relative to the midpoint of the two ends, so it moves with them and keeps its shape.

## 3. Labels you can place

- **Drag a label:**
  - grabbing a label pill moves it;
  - while it is near its own line (within 12 px), it snaps onto the line, and slides along it;
  - farther away, it floats free, with a thin dotted leader line to the nearest point of its connection.
- **Stored position:** `labelPosition: { at: number; offset: { x: number; y: number } }`, where `at` is the position along the path (0–1) and `offset` is the distance from that point, in flow units, zero on the line. When the components move, the label follows its point on the path and keeps its offset.
- **Auto stays the default:**
  - a label with no stored position is placed by 38a;
  - a placed label becomes an obstacle for the automatic ones, so they move out of its way;
  - "Reset label position" in the properties panel and a double-click on the pill's grip bring it back to auto.
- **Note under the pill:** it moves with the pill.
- **Keyboard:** a selected connection's label moves with the arrow keys (1 px, or 10 px with Shift) once "Move label" is chosen in its context menu.

## 4. Fonts

- **Three families, as in Excalidraw:**

  | ID | Name (EN / FR) | Font |
  | --- | --- | --- |
  | `hand` | Hand-drawn / Manuscrite | Excalifont |
  | `normal` | Normal / Normale | Geist |
  | `code` | Code / Code | Geist Mono |

- **Per element:** components, text, notes, zone titles and connection labels get an optional `font` field. Without it, the element follows the canvas style, as today: Sketch is `hand`, Clean is `normal`.
- **Default for new elements:** the canvas menu gets "Default font" (Follow style / Hand-drawn / Normal / Code), a per-user preference next to the canvas style (`lib/canvas-preferences.ts`). A new element created with a default other than "Follow style" gets its `font` written, so collaborators see the same diagram. The room stores nothing new: Liveblocks syncs only nodes and edges.
- **Properties panel:** a three-button font row (Aa in each font) for the selection, with a mixed state when the selection has several fonts.
- **Sizes:** text and notes keep their size options. A component's label keeps its automatic size. The `code` family is set 5% smaller, so its wide letters fit the same boxes.
- **Export and video:** the PNG / SVG export embeds the fonts used. The video (49) loads them.
- **More fonts** (a serif, a rounded font) are out of scope. They would need a license check and add weight.

## 5. Data and collaboration

- **New optional fields:**
  - `CanvasEdgeData`: `sourceAnchor`, `targetAnchor`, `bend`, `labelPosition`, `font`;
  - node data (components, zones, notes, text): `font`.

  Each is validated strictly in `parseEdgeDetails` / `parseNodeDetails`, written only when set, so plain diagrams save exactly as before.
- **Live editing:** dragging an end, a segment or a label updates the field at most once per frame, and pushes one history entry on release.
- **Older clients:** they drop the new fields when they save (`edgeDetailsOf` keeps only what it knows). After the deploy, every client reloads within the usual window, so this is accepted, not migrated.
- **AI tools:** the design agent's tools can read and write `sourceAnchor` / `targetAnchor` (optional) and `font`. The architect's review (41) learns one more rule: overlapping parallel segments are a layout issue.

## 6. What changes for 38a

- Placement runs after routing and corridor spreading, on the final paths.
- Labels with a stored `labelPosition` are not moved. They are obstacles.
- The template layouts are rechecked with automatic ends: no shared trunk, no label at place 3.

## Out of scope

- Free arrows not bound to any component (Excalidraw's unbound arrows) and multi-point polylines.
- Text bound inside a line, which cuts the arrow around it (Excalidraw style). Our label stays a pill.
- Extra font families and uploaded fonts.
- Full obstacle-avoiding routing on a grid (A*). The candidate approach covers templates and typical diagrams; a grid router can come later if it isn't enough.

## Check when done

- `canvas:check`:
  - anchors: projection onto every shape's outline, snapping at 25 / 50 / 75%, the gap, a fixed anchor following a resize;
  - spreading: three automatic ends on one side are evenly spaced and ordered by their other end, with no crossing near the component;
  - routing: the chosen elbow route avoids components in crafted cases; corridor spreading separates two parallel lines;
  - bends: stored, kept relative when both components move, reset;
  - labels: snap to line, free with a leader line, `at` / `offset` kept when components move, an obstacle for auto labels;
  - fonts: each element's family, the default written on new elements, "follow style" unchanged;
  - parsing: every new field validated, invalid values rejected, plain edges and nodes saved byte for byte as before;
  - old diagrams: an edge with a handle and no anchor draws at the middle of that side as before;
  - templates: no two lines share a trunk at a component, and every label at place 1 or 2 (EN and FR).
- Headless Chrome, EN and FR, light and dark, Clean and Sketch:
  - the eight templates, with screenshots reviewed: no overlapping arrows;
  - drag a label onto the line, along it and free; drag an end along an outline; move a segment; reset each;
  - change the font of a component, a note, a text and a label; the default font in the canvas menu;
  - two clients in the same room: a moved label and a changed font appear on the other side;
  - PNG and SVG export with the three fonts, with no serif fallback;
  - drag performance with 150 connections compared with 38a's measure.

## As built (2026-12-08)

Differences from the text above, and what was added:

- **One segment handle**, on the first inner segment of an elbow path (the stored `bend` holds one segment anyway), not one per inner segment.
- **Keyboard:** the label moves with the arrow keys through a grip button shown next to the selected label (no context menu exists for connections). Double-clicking the grip resets it.
- **Code font:** set slightly tighter (`tracking-[-0.03em]`), not 5% smaller: a size class would fight the elements' own size classes.
- **Live editing:** label, end and segment drags preview locally and write the field once, on release (one history entry, no per-frame writes to the room).
- **Straightening (added):** two facing automatic ends less than 40 px apart line up, so spreading never leaves a tiny step in a line.
- **Zone titles** are obstacles for routing, like components.
- **Handles above nodes:** end and segment handles are drawn above the nodes, because a node's connection handles sat on the ends and took the press.
- **Labels above lines:** the label layer is above the edges (edges inside zones were drawn over the pills).
- **Review rule:** counted as `overlappingLines` and listed in the run's "To check".
