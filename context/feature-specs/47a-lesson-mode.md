Read `AGENTS.md`, `context/redesign-roadmap.md` (Phase 2), `context/ui-context.md` (motion, play mode, edge semantics), `context/architecture-context.md` (flows, play mode, starter templates) and specs 42 and 47 before starting.

Make a design teach itself. Play mode (spec 47) shows how a request travels through a finished diagram; it does not say why each piece is there. Lesson mode builds the diagram in front of the reader, one decision at a time, like a course: it starts from the people using the system, and every step adds the components a problem calls for, says what the problem was, why this answer, what it costs, and how the numbers move ("the cache takes redirects from 25 ms to 5 ms and storage reads from 4,000/s to 400/s"). Asked by the user on 2026-12-08, inspired by the step-by-step teaching of interactive system design courses; the look, wording and lessons are our own.

Asked again by the user on 2026-12-08 when approving this spec: the request path (spec 47) must build the diagram too, not walk through a finished one. Section 4 changes it.

This spec covers the lesson player, hand-written lessons for the eight starter templates and the request path that builds as it goes. Lessons the AI writes for any canvas are the next spec (47b) and use the same lesson format.

## Implementation

1. Lesson format (`lib/lessons/types.ts`, `lib/lessons/index.ts`, pure, checked offline).
   - a lesson belongs to a template (`templateId`) and has 6 to 14 steps, 2 to 4 metrics, and the "What you'll learn" bullets of the template (spec 42)
   - a step: `{ id, tag, adds, connections?, path?, card?, metrics? }` and text under `lessons.<messageKey>.steps.<stepId>`: `title`, `body` (one to three short paragraphs), optional `keyIdea` and `watchOut`
   - `tag` is one of `brief`, `problem`, `solution`, `tradeoff`, `recap` (shown as a small label: Brief, Problem, Solution, Trade-off, Recap)
   - `adds` lists the template's local IDs (components, zones, notes) that appear at this step; every element of the template appears in exactly one step; the first step (`brief`) adds only the clients
   - a connection appears at the first step where both its ends are shown, unless `connections` names it (`"source->target"`) in a later step, to explain it there
   - `path` (optional) names the connections a packet travels along at this step (the spec 47 packet, same colors and shapes), to show the new route ("a miss goes to the store, then fills the cache")
   - `card` (optional): a small monospaced card shown next to what was just added: a title and up to 5 lines (requirements, back-of-the-envelope numbers, an API, a table), text in the messages
   - `metrics`: the values that change at this step (`{ redirectTime: "5 ms" }`, text in the messages); a metric shows "—" until its first value and keeps its last one
   - the last step is a `recap`: everything shown, no new element, a short summary and the three "What you'll learn" bullets ticked
   - one lesson per template: URL shortener, real-time chat, e-commerce checkout, news feed, video upload and streaming, rate limiter, event-driven microservices, monolith to start; written in English and French, with real reasoning and plausible numbers stated as estimates

2. Finding the lesson for a canvas (`lib/lessons/match.ts`, pure).
   - an imported template's IDs are `{templateId}-{stamp}-{n}-{localId}` (spec 42 `instantiateTemplate`); the canvas holds a lesson's template when at least half of that template's components are there under one import prefix
   - several imports: one lesson per import, offered in the picker ("URL shortener", "URL shortener (2)")
   - elements the user deleted are skipped (a step that loses all its elements is skipped too, its text kept only if it still has a connection to show); elements the user added that are not in the lesson appear in a last step "Your additions" before the recap (an added element belongs to the lesson when a connection links it to a lesson element, or when it sits inside one of the lesson's zones); everything else on the canvas (other templates, the user's own diagram) stays hidden during the lesson
   - labels on the canvas are used as they are (renamed components keep their new names in the panel)

3. Lesson mode (`components/editor/lesson-mode.tsx`, `hooks/use-lesson-mode.ts`).
   - the Play button opens a small menu with two choices: **Lesson** (this spec; shown when the canvas has a lesson, otherwise disabled with "No lesson for this diagram yet") and **Request path** (spec 47 play mode); `P` opens the menu, `L` starts the lesson directly; menu and palette get "Start the lesson"
   - read-only like play mode (spec 47): frozen snapshot, nothing written to Liveblocks or the server, tool bar and AI panel hidden, panning and zooming stay
   - the canvas starts with only the step's elements: hidden elements are not rendered; elements added at this step fade and scale in (`ease-spring`, 320 ms), connections draw themselves (`--duration-draw`), and keep an accent halo until the next step; earlier elements stay at full color
   - the view eases to fit what is shown (48 px padding, never zooming in past 100 %, leaving room for the panels), so the diagram grows on screen as the lesson goes on
   - lesson panel on the right (glass island, `w-96`, scrolls inside): "Step 3 / 12", the tag, the title, the body, the key idea (accent tint) and the watch-out (warning tint) boxes, then Back and "Next: {next step's title}"; below it, "What you'll learn" with the bullets ticked as the lesson covers them (the bullet's step is set in the lesson)
   - metrics strip at the top left of the canvas (glass, 2 to 4 tiles: label, value); a tile whose value changed at this step shows the old value struck through for the step and a short highlight
   - step rail at the bottom (glass): numbered dots with short step names, done / current / to come; clicking a dot jumps there (the canvas shows every element up to that step, without replaying the animations of skipped steps)
   - keys: → / ← next / back, Home first step, End recap, Escape exits (focus back on the Play button); the panel's step is announced politely to screen readers; Replay (R) plays the current step's animations again
   - no autoplay: the reader moves at their pace (the path packet loops on the current step until they move on)
   - with `prefers-reduced-motion`: elements appear without fade or scale, connections without drawing, no packet, the view jumps instead of easing
   - narrow screens (below `md`): the lesson panel becomes a bottom sheet (half height, swipe or button to expand), the rail becomes "3 / 12" with back / next

4. The request path builds as it goes (changes spec 47 play mode).
   - the diagram is not shown whole: play starts with only the flow's entry component; each step makes its connection draw itself and, the first time it is reached, the target component appear (fade and scale in, accent halo), then the packet travels; components and connections the flow does not reach stay hidden, so a flow only shows its own route
   - a zone appears with the first component inside it that the flow reaches; notes and free text stay hidden
   - components reached earlier stay at 70 %, connections travelled earlier at their resting look; the view eases to fit what is shown (never zooming in past 100 %)
   - the caption explains each step in plain words: "{source} → {target}", the action, then one sentence on how they talk ("Synchronous: the browser waits for the answer", "Asynchronous: the API drops the event and carries on", stream, replication, dependency), with the protocol; when the target appears for the first time, a "New" line with its kind and what it is for (one sentence per catalog kind, `canvas.components.roles.<kind>`) and its description when it has one; the connection's note as a small badge
   - the first step also introduces the entry component the same way
   - stepping back hides what the later steps added; the animated export (spec 47) keeps showing the whole diagram

5. Text and docs.
   - all UI text in `messages/en.json` and `fr.json` (`lesson.*`); lesson content under `lessons.<messageKey>.*` in both files
   - `ui-context.md`: lesson mode (panel, metrics, rail, motion, the Play menu); `architecture-context.md`: the lesson format, matching by import prefix, lessons as static content in the codebase (not stored, not synced)
   - `progress-tracker.md`: the 47a entry and 47b as the next spec
   - the Play button, `P`, the menu and the palette offer both modes; `L` is added to the shortcuts table and sheet

## Scope Limits

- lessons only show elements of the final template appearing; no element is replaced, moved or removed during a lesson (a "first idea that breaks" is told in the text and cards, not drawn)
- no lesson for a canvas without a template yet (47b: the AI writes one, with the same format, stored with the project)
- no video export of a lesson yet (the spec 47 export stays for the request path); no quiz, progress saving or course catalog
- no presenter mode synced to collaborators
- no new edge semantics or template changes beyond what a lesson needs to name its elements

## Check When Done

- every template's lesson: each element appears in exactly one step, every connection appears once both ends are shown or at the step that names it, 6 to 14 steps, the recap shows the whole template, English and French have the same keys
- on the URL shortener: step 1 shows only the browser and the requirements card; the cache step lowers the redirect time and storage reads metrics; Next / Back / dots / keys work; Escape exits with focus back on the Play button and the full diagram is back
- a template added beside an existing diagram: only the template's elements show during its lesson; a deleted component's step is skipped or kept as described; a component added by the user shows in "Your additions"
- request path on the URL shortener: step 1 shows only the browser and the load balancer, every step adds at most its target and connection, nothing outside the flow shows, each caption has the how sentence and the new component's role in English and French
- reduced motion and narrow screens behave as described; nothing is written to Liveblocks, Prisma or Blob
- `npm run build`, lint, `i18n:check`, `canvas:check` (new lesson checks: coverage, connection timing, matching, skipped steps, additions) pass; headless-Chrome checks of the lesson player in English and French, light and dark, with screenshots of each URL shortener step looked at
