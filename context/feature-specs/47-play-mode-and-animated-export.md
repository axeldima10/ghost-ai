Read `AGENTS.md`, `context/redesign-roadmap.md` (Phase 2), `context/ui-context.md` (motion, edge semantics), `context/architecture-context.md` (Storage Model: edge semantics, image export) and specs 38, 41 and 43 before starting.

Make a design explain itself. Play mode walks through the diagram's flows one connection at a time: a request leaves the client, travels each labeled connection in order, and a caption says what happens ("3. Redirect API → URL cache: reads, fills on a miss · RESP · sync"). The same walk-through can be exported as an MP4 or a GIF to drop into a README, a slide or a chat. Everything runs in the browser, on the person's own screen: nothing is stored, synced or uploaded.

## Implementation

1. Flows (`lib/canvas-flows.ts`, pure, checked offline).
   - an entry point is a component with no incoming connection (a two-way connection counts both ways), or a component whose kind is a client (web app, mobile app, user / client kinds of the catalog); entry points are ordered left to right, then top to bottom
   - one flow per entry point that reaches at least one connection: its steps follow the connections breadth-first in the direction of their arrows; connections leaving the same component at the same depth are ordered sync, then stream, then async, then replication, then dependency, then by target position; each connection plays once per flow (cycles stop there)
   - a step is one connection: `{ number, edgeId, source, target, action, protocol, flow, note }`; at most 40 steps per flow (longer flows stop with "…and N more connections")
   - the flow's name is its entry component's label ("From Browser"); a canvas without connections has no flow
   - zones, notes and free text never take part in a flow; components inside zones do
   - the flows are computed from a snapshot taken when play starts, so edits by collaborators during play do not move the steps (they show when play ends)

2. Play mode (`components/editor/play-mode.tsx`, `hooks/use-play-mode.ts`).
   - started from a Play button in the top-right island, the menu, the command palette ("Play the flows") and the `P` key (added to the shortcuts table and sheet); disabled while the canvas is loading or has no flow, with a tooltip saying why
   - while playing: the canvas is read-only (no selection, drag, connect, delete, tools, library or properties panel; panning and zooming stay), the tool bar and side panels slide away, presence and cursors stay
   - the current step: its connection in the accent color with a packet (a small dot) travelling along it from source to target (two-way connections send it back after), its two components lit; every other component and connection is dimmed to 35 %; components already visited stay half-lit
   - async and stream connections send a hollow packet, replication two packets; the packet's speed follows the playback speed
   - caption card at the bottom (glass, like the other islands): step number and total, "{source} → {target}", the action, then protocol · flow · note when set; names as on the canvas
   - controls in the caption card: previous, play / pause, next, restart, speed (0.5×, 1×, 2×), the flow picker (when there are several) and Exit; keyboard: Space play / pause, ← → previous / next, Home restart, Escape exits; all with accessible names and the current step announced politely to screen readers
   - default timing at 1×: 1.4 s per step (0.9 s travel, 0.5 s pause on arrival); the view gently pans to keep the current step visible (no zoom change unless it is off screen)
   - with `prefers-reduced-motion`: no travelling packet or pan animation; each step simply lights its connection and components, and steps advance only on next / previous (no autoplay)
   - local to each person: starting play changes nothing for collaborators and writes nothing to Liveblocks or the server

3. Animated export (`lib/flow-video.ts`, `components/editor/export-animation-dialog.tsx`).
   - opened from the Export menu (next to "Export image"), the palette ("Export animation") and the caption card's export button
   - options: flow, format **MP4** or **GIF**, size (MP4: 1280×720 or 1920×1080; GIF: 960×540), theme (light, dark; the current one by default), speed (1× or 2×), caption on or off
   - frames are drawn on a 2D canvas, not captured from the DOM: one static image of the diagram per theme (the spec 43 export pipeline, at the output size, fitted to the flow's components with 48 px padding), then per frame the dim layer, the lit components, the current connection's path (read from the rendered edge paths, in flow coordinates), the packet and the caption, drawn in the app's fonts
   - MP4: H.264 through WebCodecs (`VideoEncoder`) muxed with `mp4-muxer` (pinned exactly), 30 fps; GIF: `gifenc` (pinned exactly), 15 fps, a palette per export, at most 20 s (longer flows are cut with a last frame saying so)
   - a title card of 1 s ("{project} · From Browser") and a final frame of 1.5 s with the whole flow lit
   - progress bar with Cancel; the file downloads as `{project-slug}-{flow-slug}-{yyyy-mm-dd}.mp4` or `.gif`; nothing is uploaded
   - MP4 is disabled, with a line saying why, where the browser cannot encode H.264 (GIF stays available); the export runs off the main thread where the browser allows (`OffscreenCanvas` in a worker), otherwise in small batches that keep the page responsive
   - limits: 40 steps, 60 s of MP4, the canvas size cap of spec 43

4. Text and docs.
   - all text in `messages/en.json` and `fr.json` (`play.*`, `exportAnimation.*`, palette actions and keywords, the shortcut)
   - `ui-context.md`: play mode visuals and controls; `architecture-context.md`: flows (pure, derived, not stored) and the client-only video export

## Scope Limits

- no flows defined by hand, no saved or named scenarios, no branching choices during play (the next spec that needs them adds them)
- no presenter mode synced to collaborators, no recording of the screen or the voice
- no server-side rendering, no upload, no sharing link for the video
- no new edge semantics: play reads what spec 38 stores (action, flow, protocol, note, arrowheads)
- the AI does not write or narrate the flows in v1

## Check When Done

- on the "URL shortener" template: one flow from Browser, its steps in arrow order with sync before async at each branch, every connection reachable from Browser played once, captions with action, protocol and flow
- the "Real-time chat" and "E-commerce checkout" templates play without a cycle or a skipped reachable connection; a canvas with two clients offers two flows
- during play nothing can be edited, a collaborator's edit does not change the steps, and Exit restores the tools, panels and the edit state
- keyboard only: P starts, Space, ← → and Home work, Escape exits with focus back on the Play button; reduced motion shows steps without moving packets or autoplay
- an MP4 (720p and 1080p) and a GIF export of the URL shortener flow open in a browser and a video player, in light and dark, in English and French, with the right file names; MP4 disabled cleanly where H.264 encoding is not available; Cancel stops an export
- nothing is written to Liveblocks, Prisma or Blob by play or export
- `npm run build`, lint, `i18n:check`, `canvas:check` (new flow checks: entry points, ordering, cycles, two-way connections, limits, every template) pass; headless-Chrome checks of play controls and both exports
