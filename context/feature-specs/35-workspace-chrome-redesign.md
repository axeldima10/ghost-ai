Read `AGENTS.md`, `context/redesign-roadmap.md` and `context/ui-context.md` before starting.

Rebuild the workspace chrome around floating glass islands, Excalidraw-style, so the canvas fills the whole screen and every tool is one key away.

## Implementation

1. Layout.
   - the canvas fills the viewport; no full-width navbar in the workspace
   - top-left island: menu button (back to projects, rename, export later), project name (click to rename inline), save status as a small dot + word ("Saved" / "Saving…" / "Offline")
   - top-center island: the **tool bar** (below)
   - top-right island: presence avatars, Share button (accent), AI button with the AI glow when generating
   - bottom-left island: zoom out / zoom % (click resets to 100%) / zoom in, fit view, undo / redo
   - bottom-right: help button ("?") opening the shortcuts sheet (spec 43)
   - all islands `.glass`, `rounded-2xl`, 12px from the edges, never overlapping on mobile (collapse to a single bottom bar below `md`)

2. Tool bar (replaces the bottom shape panel).
   - tools: Select (V / 1), Hand (H / 2), Component library (K / 3, opens spec 37 panel), Rectangle (R / 4), Diamond (D / 5), Ellipse (O / 6), Cylinder (C / 7), Connector (A / 8), Text (T / 9), Note (N / 0)
   - every tool shows its number in the corner of the button and a tooltip with name + shortcut, like Excalidraw
   - active tool uses the accent tint; a lock toggle keeps the tool active after placing (Q)
   - shape tools create by **click** (default size at the click point) or **drag** (draw the size); drag-and-drop from the bar keeps working
   - Hand tool and Space+drag pan; Connector draws an edge from a node to a node
   - shortcuts are ignored while typing; reuse and extend `hooks/useKeyboardShortcuts.ts`

3. AI sidebar.
   - floating glass panel on the right (not edge-to-edge), resizable width (320–520px, remembered locally)
   - header: Ghost AI mark with a soft violet glow while working, tabs "Architect" / "Specs" as a segmented control
   - chat: user bubbles on ink, AI messages on glass with the AI mark; message entrance animation; the working strip becomes a slim animated gradient line with the current step text
   - composer: auto-growing, `Enter` sends, `Shift+Enter` new line, send button in accent; suggestion chips above when the chat is empty
   - replace the green chat accent from spec 26 with tokens (ink for user bubbles, accent for send)

4. Canvas overlays.
   - status pill, live cursors and presence restyled to the glass language
   - live cursors: name badge in the user color with a 150 ms position smoothing

5. Dialogs in the workspace (share, templates, spec preview) use the glass dialog style from spec 34.

## Scope Limits

- node and edge rendering are specs 36 and 38
- the component library panel content is spec 37 (the K tool can open an empty panel until then)
- no change to Liveblocks, autosave or AI behavior

## Check When Done

- Canvas is full-screen with the five islands placed as described, in light and dark.
- Every tool works with its letter and its number, and shows the hint in its tooltip.
- Shapes can be created by click, by drag-to-size, and by drag-and-drop.
- The AI sidebar resizes, remembers its width and reads well in both themes.
- Mobile layout has no overlapping islands.
- `npm run build` and lint pass.
