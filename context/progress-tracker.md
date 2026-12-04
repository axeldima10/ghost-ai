# Progress Tracker

Update this file whenever the current phase, active feature, or implementation state changes.

## Current Phase

- Phase 1: Foundation

## Current Goal

- 07 Wire editor home is complete; next feature unit not yet defined (likely the workspace canvas at `/editor/[projectId]`).

## Completed

- 01 Design System (`context/feature-specs/01-design-system.md`): shadcn/ui (base-nova, Base UI) initialized; Button, Card, Dialog, Input, Tabs, Textarea, ScrollArea added; lucide-react installed; `lib/utils.ts` exports `cn()`; dark palette tokens in `globals.css`. Verified with tsc, `next build` and a temporary render page.
- 02 Editor chrome (`context/feature-specs/02-editor.md`): `components/editor/` has `editor-navbar.tsx`, `project-sidebar.tsx` and `editor-dialog.tsx` (dialog pattern; no actual dialogs yet). Navbar and sidebar are mounted on `/editor` through `app/editor/layout.tsx` and `components/editor/editor-shell.tsx` (sidebar state); the page is an empty canvas placeholder. Verified with tsc, lint, `next build` and screenshots of a temporary page.
- 03 Auth (`context/feature-specs/03-auth.md`): `@clerk/ui` installed; `ClerkProvider` wraps the root layout with `lib/clerk-appearance.ts` (Clerk `dark` theme, variables mapped to palette CSS variables). `proxy.ts` at the root protects every route except the sign-in/sign-up paths (`lib/auth-routes.ts`). Sign-in and sign-up pages (`app/sign-in/[[...sign-in]]`, `app/sign-up/[[...sign-up]]`) use `components/auth/auth-layout.tsx` (two panels on `lg`, form only below). `/` redirects to `/editor` or `/sign-in`; `/editor` also calls `auth.protect()` (with `loading.tsx`). `UserButton` sits in the editor navbar's right section. Verified with tsc, lint, `next build`, and signed-out requests against `next start` (`/`, `/editor`, unknown paths redirect to `/sign-in`; auth pages return 200). Signed-in flow not yet tested in a browser.
- 04 Project dialogs & editor home (`context/feature-specs/04-project-dialogs`): `/editor` renders `components/editor/editor-home.tsx` (heading, description, `New Project` button). `hooks/use-project-dialogs.ts` owns dialog, form (name + live slug from `lib/project-slug.ts`) and loading state, and applies create/rename/delete to an in-memory copy of `lib/mock-projects.ts` (`ProjectSummary` in `types/project.ts`); no API calls or persistence. `editor-shell.tsx` calls the hook, shares it through `ProjectDialogsContext` (`components/editor/project-dialogs-context.ts`) and renders `components/editor/project-dialogs.tsx` (Create with slug preview; Rename prefilled, auto-focused, Enter submits; Delete destructive confirmation). `EditorDialog` gained `initialFocus`. Sidebar lists projects in My Projects / Shared, shows rename/delete only when `isOwner`, and has a mobile-only (`< md`) backdrop scrim that closes it on tap. Verified with tsc, lint and `next build`; not yet tested in a signed-in browser.
- 05 Prisma (`context/feature-specs/05-prisma.md`): `prisma/models/project.prisma` defines `ProjectStatus` (`DRAFT`, `ARCHIVED`), `Project` (cuid `id`, `ownerId` = Clerk user ID, `name`, optional `description`, `status` default `DRAFT`, optional `canvasJsonPath`, `createdAt`/`updatedAt`; indexes on `ownerId` and `createdAt`) and `ProjectCollaborator` (`project` relation with `onDelete: Cascade`, `email`, `createdAt`; unique `[projectId, email]`; indexes on `email` and `[projectId, createdAt]`). `lib/prisma.ts` (`server-only`) exports one `prisma` instance: `accelerateUrl` for `prisma+postgres://` URLs, `PrismaPg` adapter otherwise; cached on `globalThis` outside production. Migration `20261204014954_init` applied to the hosted database; client generated to `app/generated/prisma` (gitignored). `prisma` CLI pinned to 7.10.1 (devDependency) to match `@prisma/client`. Verified with tsc, lint, `npm run build`, and count queries through `lib/prisma.ts` against the database.

- 06 Project APIs (`context/feature-specs/06-project-apis.md`): `app/api/projects/route.ts` (`GET` lists the signed-in user's own projects newest first → `{ projects }`; `POST` creates with body `{ name? }`, missing/blank name → `Untitled Project`, cuid ID from the schema → `201 { project }`) and `app/api/projects/[projectId]/route.ts` (`PATCH` renames with required non-blank `{ name }` → `{ project }`; `DELETE` → `{ deleted: true, id }`, collaborators cascade). `ownerId` is the Clerk `userId` from `auth()`. Handlers stay thin: `lib/project-input.ts` parses/validates bodies (bad JSON or wrong types → 400), `lib/projects.ts` (`server-only`) holds Prisma queries and `checkProjectOwnership` (`owner` / `forbidden` → 403 / `not_found` → 404); mutations also filter on `ownerId`. `lib/api-response.ts` gives every error the shape `{ error }`. `proxy.ts` now answers signed-out `/api/*` requests with `401` JSON instead of redirecting (`isApiRoute` in `lib/auth-routes.ts`); handlers also return 401 themselves. UI still uses mock data (not wired). Verified with lint, `npm run build`, signed-out curl against `next start` (all four endpoints → 401; `/editor` still redirects), and a script against the database exercising create/list/ownership/rename/delete for two user IDs (non-owner rename/delete refused). Signed-in HTTP requests not yet tested in a browser.
- 07 Wire editor home (`context/feature-specs/07-wire-editor-home.md`): `/editor` is a server component that fetches owned + shared projects (`lib/editor-projects.ts` → `listOwnedProjects` / new `listSharedProjects` in `lib/projects.ts`) and passes both lists to `EditorShell` → `ProjectSidebar` (no client fetching on load; `app/editor/layout.tsx` removed). `hooks/use-project-actions.ts` (`useProjectActions`, replaces `use-project-dialogs`; shared through `components/editor/project-actions-context.ts`) owns dialog state, the name input and a 6-char random suffix; Create builds the room ID `{slug}-{suffix}`, `POST`s `{ name, id }` and navigates to `/editor/{id}`; Rename `PATCH`es and `router.refresh()`es; Delete `DELETE`s, then `router.replace("/editor")` if it was the open workspace, else refreshes. API errors show in the dialog; a failed create draws a new suffix. Create dialog previews the room ID, Rename pre-fills, Delete names the project. `POST /api/projects` accepts an optional validated `id` (409 if taken). Sidebar items link to their workspace. Added a placeholder workspace page `app/editor/[projectId]/page.tsx` (not in the spec, needed so create can navigate): owner or collaborator only (`findAccessibleProject`, else 404), shows the project name. `lib/mock-projects.ts` deleted; `ProjectSummary` is now `{ id, name }`. Verified with tsc, lint, `npm run build`, and a script against the database (create with room ID, duplicate ID → null/409, shared listing for a collaborator email case-insensitively, owner excluded from shared, workspace access for stranger vs collaborator, delete). Signed-in browser flow (create → navigate, rename, delete redirect) not yet tested.

## In Progress

- None.

## Next Up

- Add the next planned feature unit here.

## Open Questions

- None.

## Architecture Decisions

- Dark only: `<html>` carries `class="dark"` so shadcn `dark:` variants always apply; shadcn semantic tokens (`--background`, `--primary`, ...) are aliased to the project palette variables in `globals.css`.
- shadcn style is `base-nova` (Base UI primitives, not Radix): compose triggers with the `render` prop, not `asChild`.
- `cn()` uses shadcn's `cn` package (drop-in for clsx + tailwind-merge).
- The page background utility is `bg-page` (CSS variable `--bg-base`): a `--color-base` theme token made `text-base` also set a near-black text color.
- Auth: public routes come from Clerk's `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `NEXT_PUBLIC_CLERK_SIGN_UP_URL` (added to `.env.local` as `/sign-in` and `/sign-up`; set them in every deployment environment). `proxy.ts` checks paths itself rather than using `createRouteMatcher`, which is deprecated in `@clerk/nextjs` 7. The proxy is the default gate; pages, route handlers and server actions still call `auth.protect()` themselves.
- Prisma 7 with the `prisma-client` generator; the client is imported from `@/app/generated/prisma/client`, never `@prisma/client`. Schema files live under `prisma/` (`schema.prisma` holds generator + datasource; models in `prisma/models/`). `prisma.config.ts` loads `.env.local` then `.env` (Next.js precedence), so the CLI migrates the same database the app uses. `.env.local` currently holds the hosted direct `postgres://` URL (adapter-pg branch); `.env` holds a local `prisma dev` URL that is shadowed. The generated client is gitignored: run `npx prisma generate` after a fresh clone and before `next build`.
- API errors: route handlers return `{ error: string }` with 400 (invalid input), 401 (signed out), 403 (not the owner), 404 (no such project), 409 (project ID already taken).
- Project ID = Liveblocks room ID: the client builds it as `{slug}-{6-char suffix}` (`toProjectRoomId` in `lib/project-slug.ts`; slug capped at 48 chars) and sends it as `id` to `POST /api/projects`, which validates it (`isProjectRoomId`: `[a-z0-9]` groups joined by single hyphens, ≤ 64 chars) and answers 409 on a collision. Without `id` the schema's cuid default still applies. Workspace URL: `/editor/{projectId}` (`lib/editor-routes.ts`).
- Shared projects: a project is shared with a user when a `ProjectCollaborator.email` matches one of the user's verified Clerk email addresses (case-insensitive); the owner's own projects are never listed as shared.
- Editor pages are server components that fetch sidebar data themselves (`lib/editor-projects.ts`, Clerk user looked up once per request via React `cache`) and render `EditorShell`; there is no `app/editor/layout.tsx`, so the shell remounts between `/editor` and a workspace. Signed-out `/api/*` requests get 401 from the proxy rather than a sign-in redirect.
- Cache Components is on: auth reads (`auth()`, `auth.protect()`) go inside `<Suspense>` or a page with a sibling `loading.tsx`; Clerk catch-all components are wrapped in `<Suspense>`.

## Session Notes

- Add context needed to resume work in the next session.
