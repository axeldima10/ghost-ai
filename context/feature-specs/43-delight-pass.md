Read `AGENTS.md`, `context/redesign-roadmap.md` and `context/ui-context.md` before starting.

Add the small things that make the product feel fast, guided and lovable: a command palette, a shortcuts sheet, toasts, first-run guidance and purposeful motion.

## Implementation

1. Command palette (`cmdk`, Ctrl/Cmd+K).
   - glass dialog; groups: Actions (new project, share, generate spec, toggle theme, switch language, Sketch / Clean), Insert (any catalog component or technology, zone, note), Navigate (recent projects), Ask Ghost AI (sends the typed text to the AI sidebar)
   - fuzzy search in both languages, shortcuts shown on the right
   - in the workspace and on the home

2. Shortcuts sheet ("?" key and the help button).
   - grouped list (Tools, Edit, View, AI) generated from one shortcuts table shared with `useKeyboardShortcuts`, so it never drifts; shows ⌘ on Mac and Ctrl elsewhere

3. Toasts (`sonner`).
   - glass style, bottom-center, short human messages with an action when useful: "Spec ready — Open", "Link copied", "Template added — Undo"
   - replace ad-hoc inline success messages where a toast is clearer; keep inline errors next to inputs

4. First run.
   - first time in a workspace: a three-step coach mark (tool bar, library, AI) that can be skipped, never shown again (stored per user locally)
   - empty canvas: a centered hint "Describe a system to Ghost AI, pick a template, or press K for components" with the three actions as buttons; fades away on the first node

5. Motion (all through tokens, disabled with reduced motion).
   - nodes added by the AI scale in from 0.96 with a soft violet glow that fades (makes the AI's work visible)
   - a newly created edge draws itself (stroke-dashoffset, 250 ms)
   - panels and islands enter with a short spring; nothing animates longer than 400 ms
   - spec generated: the Specs tab badge pulses once

6. Small polish.
   - copy / paste nodes with edges between them (Ctrl/Cmd+C / V, offset paste), duplicate (Ctrl/Cmd+D) if not already done in spec 39
   - snap-to-grid toggle and alignment guides while dragging (lines when edges or centers align with a neighbor)
   - export the canvas as PNG and SVG from the menu (theme-aware, padding, optional transparent background)

## Scope Limits

- no new backend
- no analytics or onboarding emails
- no collaborative features beyond what exists

## Check When Done

- Command palette, shortcuts sheet and toasts work in both languages and themes.
- First-run hints appear once and can be skipped.
- AI-added nodes and new edges animate; reduced motion disables it.
- Copy / paste, alignment guides and PNG / SVG export work.
- `npm run build` and lint pass.
