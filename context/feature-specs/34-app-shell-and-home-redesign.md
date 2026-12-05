Read `AGENTS.md`, `context/redesign-roadmap.md` and `context/ui-context.md` (after spec 31) before starting.

Redesign the projects home, the project sidebar and the auth pages into a premium glass experience that makes starting a new design feel effortless.

## Implementation

1. Auth pages (`components/auth/auth-layout.tsx`).
   - backdrop glows behind; Clerk card on `.glass-strong`
   - the side panel tells the product story in three short beats with a small animated diagram (a few nodes connecting one after another, pure SVG/CSS, respects reduced motion)
   - language switch and theme toggle in a corner

2. App shell.
   - navbar becomes a floating glass bar (`.glass`, `rounded-2xl`, margin from the edges) with the Ghost AI mark, the current page title, and on the right: theme toggle, language switch, user menu
   - project sidebar becomes a floating glass panel: search field at the top (filters as you type), "My projects" / "Shared with me" with counts, the current project highlighted with the accent tint, hover actions (rename, delete) in a `…` menu instead of inline buttons
   - collapsible to icons on large screens, a sheet on mobile

3. Projects home (`components/editor/editor-home.tsx`).
   - greeting with the user's first name ("Good evening, Axel" / "Bonsoir Axel") and one line of guidance
   - a prominent "Describe a system" prompt box: typing a description and pressing Enter creates a project and opens it with that prompt sent to the AI (reuse the existing create flow and `useDesignRun`; the name comes from the first words, editable later)
   - quick starts: "Blank canvas", and three starter templates as cards with their preview
   - recent projects as cards: preview thumbnail of the canvas (reuse `TemplatePreview` with the saved snapshot), name, last edited ("edited 3 h ago"), collaborator avatars; skeletons while loading
   - empty state for a first-time user: friendly illustration made from canvas shapes, one sentence, one action

4. Motion.
   - page entrance: fade + 12px rise with `--ease-out-expo`; cards stagger by 40 ms (capped)
   - cards lift 2px with a stronger shadow on hover; press scales to 0.98
   - everything disabled with reduced motion

5. Dialogs (create, rename, delete, share) restyled on `.glass-strong`, `rounded-3xl`, with clear primary actions (accent only on the main action, destructive in error color).

## Scope Limits

- no new backend except what the prompt-to-project flow needs from existing routes (if a thumbnail needs the saved snapshot, read it through the existing canvas route; do not add storage)
- workspace chrome is spec 35
- do not modify `components/ui/*`

## Check When Done

- Home, sidebar, navbar, dialogs and auth pages match the glass design in light and dark.
- Typing a description on the home creates a project and starts generation in the workspace.
- Recent projects show previews, relative edit times and skeletons while loading.
- Keyboard: every action reachable with Tab, visible focus ring; `/` focuses the search.
- Reduced motion and reduced transparency respected.
- `npm run build` and lint pass.
