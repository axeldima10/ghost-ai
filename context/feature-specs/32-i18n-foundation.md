Read `AGENTS.md` and `context/redesign-roadmap.md` (decision D5) before starting.

Make the app bilingual (English and French) with human, easy wording, starting with the infrastructure, the shell, the auth pages and the projects home.

## Implementation

1. Add `next-intl` without locale routing.
   - URLs do not change (no `/fr/...` prefix: the app is behind sign-in)
   - locale resolution: `NEXT_LOCALE` cookie → `Accept-Language` → `en`
   - supported locales `["en", "fr"]` in one shared constant (`lib/i18n/config.ts`)
   - request config in `i18n/request.ts`; plugin in `next.config.ts`
   - messages in `messages/en.json` and `messages/fr.json`, grouped by area (`common`, `auth`, `home`, `projects`, `share`, `editor`, `canvas`, `ai`, `specs`)
   - read the installed Next.js docs first: with Cache Components on, reading the cookie is dynamic and must sit inside the existing Suspense / `loading.tsx` boundaries
   - `<html lang>` follows the locale

2. Type the messages.
   - `en.json` is the source of truth; TypeScript checks keys (`next-intl` global `Messages` type)
   - `fr.json` must have the same keys; add a small script (`npm run i18n:check`) that fails on missing or extra keys

3. Language switch.
   - `components/shell/language-switch.tsx`: "English" / "Français" written in their own language, never flags
   - a server action sets the cookie and refreshes the page; no full reload
   - placed in the user menu and on the auth pages

4. Clerk localization.
   - `@clerk/localizations` (`frFR` / `enUS`) passed to `ClerkProvider` from the current locale

5. Formatting.
   - dates and times through `next-intl` formatters (`useFormatter`), relative times ("il y a 2 min" / "2 min ago") where it reads better
   - replace hand-made date formatting in the specs list and chat timestamps

6. Translate the shell, auth layout, projects home, project dialogs (create, rename, delete), share dialog and access denied page.

7. Write the voice guide in `context/ui-context.md` ("Voice and wording"):
   - speak to the user as "you" / "vous"; short sentences; verbs on buttons ("Create project", "Créer le projet")
   - say what happens and what to do next; never blame the user; no jargon in UI chrome ("Something went wrong while saving. Your changes are safe on this device — try again." rather than "Error 502")
   - system design vocabulary stays precise (load balancer, cache, queue) and keeps the industry term in French when it is the one engineers use ("load balancer", "cache", "file de messages")
   - empty states: one sentence of why + one action
   - a glossary table EN ↔ FR for recurring words (project, canvas / canevas, collaborator / collaborateur, spec / spécification, template / modèle, node / composant, edge / connexion)

## Scope Limits

- editor, canvas and AI strings are spec 33
- no locale in URLs, no translated slugs
- no other languages yet, but adding one must only need a new messages file and a config entry

## Check When Done

- Switching language changes every string on the auth pages, home, dialogs and share dialog, and survives a reload.
- First visit with a French browser shows French.
- `npm run i18n:check` passes; a missing key fails it.
- Clerk sign-in is in the selected language.
- `npm run build` and lint pass.
