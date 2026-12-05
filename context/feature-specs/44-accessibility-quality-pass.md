Read `AGENTS.md`, `context/redesign-roadmap.md` and `context/ui-context.md` before starting. Use the `web-design-guidelines` and `vercel-react-best-practices` skills for the review.

Review the redesigned product end to end and fix what keeps it from feeling industry-standard: accessibility, performance and consistency.

## Implementation

1. Accessibility review (WCAG 2.2 AA).
   - run `web-design-guidelines` over `components/` and `app/`; fix every finding or record why it does not apply
   - contrast of every text and icon token in both themes, including node palette entries and edge labels
   - focus: visible ring everywhere, logical order, focus returned to the trigger when dialogs and panels close
   - canvas: nodes and edges reachable with the keyboard (Tab cycles, arrows move a selected node by the grid step, Enter edits), selection announced through a live region ("Cache Redis selected, 3 connections")
   - reduced motion and reduced transparency honored everywhere
   - touch targets ≥ 24px, ≥ 40px for primary controls on touch devices

2. Performance review.
   - run `vercel-react-best-practices` over the canvas, sidebar and home; fix re-render hot spots (memoized node/edge components, stable callbacks, selectors on Liveblocks hooks)
   - target: smooth pan and drag with 300 nodes / 400 edges in Sketch mode on a mid-range laptop; measure with the React profiler and record the numbers
   - lazy-load heavy parts (rough.js, Excalifont, simple-icons sets, cmdk, Markdown renderer) where they are not needed on first paint

3. Consistency review.
   - one pass through every screen in EN/FR × light/dark × Sketch/Clean, with screenshots saved under `context/screenshots/` (gitignored if large)
   - check spacing, radius scale, icon sizes, tooltip wording, empty / loading / error states against `ui-context.md`
   - fix strings that break the voice guide

4. Update `context/ui-context.md`, `context/architecture-context.md` and `context/progress-tracker.md` so they describe the product as it now is.

## Scope Limits

- no new features; only fixes found by the review
- do not modify `components/ui/*` unless a fix requires it and it is noted

## Check When Done

- The guideline review has no open findings (fixed or justified).
- Keyboard-only users can create, connect, edit and delete components.
- Performance numbers are recorded and meet the target.
- Context files match the implementation.
- `npm run build` and lint pass.
