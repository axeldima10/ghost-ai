Read `AGENTS.md`, `context/redesign-roadmap.md` and the voice guide in `context/ui-context.md` before starting.

Translate the whole workspace (navbar, canvas, toolbars, AI sidebar, specs) and make Ghost AI answer and write specs in the user's language.

## Implementation

1. Move every hard-coded string in `components/editor/*` and the editor hooks to the `editor`, `canvas`, `ai` and `specs` message groups, rewritten with the voice guide. Examples of the expected tone:
   - Save status: "Saved" / "Enregistré", "Saving…" / "Enregistrement…", "Couldn't save — retry" / "Échec de l'enregistrement — réessayer"
   - Node placeholder: "Name this component" / "Nommez ce composant"
   - Edge hint: "Describe this connection" / "Décrivez cette connexion"
   - AI input placeholder: "Describe the system you want to build…" / "Décrivez le système que vous voulez concevoir…"
   - Starter chips rewritten as real requests ("A URL shortener for 100M links a day" / "Un raccourcisseur d'URL pour 100 M de liens par jour")

2. Accessible names (`aria-label`, `title`, tooltips) are translated too.

3. AI language.
   - the client sends its locale with `POST /api/ai/design` and `POST /api/ai/spec` (`locale: "en" | "fr"`, validated with Zod, default `en`)
   - the design task tells the model to write its summary, node labels and edge labels in that language, keeping standard technical names untranslated (PostgreSQL, Redis, "load balancer" stays understood in French)
   - the spec task writes the whole spec in that language; section headings come from a per-locale list in `trigger/spec/instructions.ts`
   - status feed texts written by the task (`started`, `processing`, tallies, errors) are stored as **message keys plus values**, not sentences, so each client shows them in its own language: extend `AiStatusMessage` with an optional `code` and `values`; keep `text` as the fallback for old messages

4. Spec file names stay ASCII and language-neutral (`{slug}-spec-{date}.md`).

## Scope Limits

- no visual redesign here (spec 35)
- do not translate user content (labels people typed, chat messages)
- do not change the AI tools or the canvas schema

## Check When Done

- No user-visible English string remains in the workspace in French (search the components for string literals in JSX).
- A prompt sent in French produces French labels and a French summary; a French spec has French headings.
- Two collaborators with different languages each see the status pill in their own language.
- `npm run i18n:check`, build and lint pass.
