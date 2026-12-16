# 38a: Edge label placement (labels that never tangle with the arrows)

Addendum to 38 (edge semantics). Asked by the user on 2026-12-08, from a screenshot of the URL shortener template: labels and arrows look tangled.

## Why

Today a connection's label always sits at the midpoint React Flow returns for the path, whatever its shape and length:

- On an elbow connection, the midpoint is often on a vertical segment, so a horizontal pill crosses the line ("HTTPS · crée un lien court" on the trunk out of the load balancer).
- When the connection is shorter than its label, the pill runs over the components at both ends ("HTTPS · ouvre et crée des liens" over the load balancer, "Redis · lit, remplit si absent" under the cache's border).
- Two connections that share a trunk put their labels on the same line.
- The note badge ("≈ 100 lectures par écriture") sits beside the pill and makes it even wider.
- Some template connections pass behind a component that is not one of their ends (ID generator → URL store goes behind the URL cache).

## 1. Where a label goes

The label is placed on the connection's drawn path, in this order of preference:

1. **On a horizontal segment that fits.** The segment must be long enough for the label plus 12 px of space on each side, after the arrowheads and the rounded corners. The label is centered on the segment, and its background covers the line, as today.
2. **Beside a vertical segment.** The label stays horizontal and sits 8 px to the left or right of the line, never across it. Its side is the one with more free room.
3. **Above or below the longest segment**, when nothing else fits. The label sits 6 px from the line.

A candidate is refused when it overlaps:

- a component, note or zone label (zone outlines may be crossed);
- another label already placed;
- another connection's line, unless no candidate is free of it.

Labels are placed one after the other: selected first, then longest label first, then by ID, so the result is stable. If no candidate is free, the label takes the one with the smallest overlap. The placement never changes the data: nothing is saved, every client computes the same result.

## 2. A more compact label

- **On the line:** the protocol (mono) and the action, cut at 220 px with "…" (180 px at first, widened at the user's request on 2026-12-08). The full text shows on hover and focus (title), and stays in the properties panel.
- **The note** moves under the pill (small, muted, centered), no longer beside it. It shows only when the label fits in place 1 or 2, or when the connection is hovered or selected.
- **Editing in place** (double-click) is unchanged; while editing, the input sits where the label was.

## 3. Templates without collisions

The starter templates are checked and fixed when needed:

- every connection's label fits at place 1 or 2 at the template's layout;
- no connection passes behind a component other than its two ends.

Fixes move components or zones, or change which handle a connection uses. No text changes.

## 4. Everywhere

- The same placement in the Clean and Sketch styles, in lesson mode (labels stay visible there), and in the image export (spec 43).
- The request path still hides labels while it plays (47b). The video never draws them (47c).
- Placement follows the canvas live: moving a component re-places the labels of the connections around it, without lag on a 150-connection canvas.

## Out of scope

- Dragging a label by hand.
- Rerouting connections around obstacles (automatic routing). Templates are fixed by layout instead.

## Check when done

- `canvas:check`:
  - the path of each routing (elbow, curved, straight) turned into segments;
  - placement:
    - a horizontal segment that fits;
    - a vertical trunk: the label goes beside it;
    - two connections on one trunk: two labels apart;
    - a short connection: no overlap with its ends;
  - stable order;
  - every template: labels at place 1 or 2, no label over a component, no connection behind a component.
- Headless Chrome, EN and FR, light and dark, Clean and Sketch: screenshots of the eight templates show no label crossing a line or a component. Placement is checked while dragging a component and on a 150-connection canvas.
