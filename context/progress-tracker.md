# Progress Tracker

Update this file whenever the current phase, active feature, or implementation state changes.

## Current Phase

- Phase 1: Foundation

## Current Goal

- 05 Prisma schema and data layer is complete; next feature unit not yet defined.

## Completed

- 01 Design System (`context/feature-specs/01-design-system.md`): shadcn/ui (base-nova, Base UI) initialized; Button, Card, Dialog, Input, Tabs, Textarea, ScrollArea added; lucide-react installed; `lib/utils.ts` exports `cn()`; dark palette tokens in `globals.css`. Verified with tsc, `next build` and a temporary render page.
- 02 Editor chrome (`context/feature-specs/02-editor.md`): `components/editor/` has `editor-navbar.tsx`, `project-sidebar.tsx` and `editor-dialog.tsx` (dialog pattern; no actual dialogs yet). Navbar and sidebar are mounted on `/editor` through `app/editor/layout.tsx` and `components/editor/editor-shell.tsx` (sidebar state); the page is an empty canvas placeholder. Verified with tsc, lint, `next build` and screenshots of a temporary page.
- 03 Auth (`context/feature-specs/03-auth.md`): `@clerk/ui` installed; `ClerkProvider` wraps the root layout with `lib/clerk-appearance.ts` (Clerk `dark` theme, variables mapped to palette CSS variables). `proxy.ts` at the root protects every route except the sign-in/sign-up paths (`lib/auth-routes.ts`). Sign-in and sign-up pages (`app/sign-in/[[...sign-in]]`, `app/sign-up/[[...sign-up]]`) use `components/auth/auth-layout.tsx` (two panels on `lg`, form only below). `/` redirects to `/editor` or `/sign-in`; `/editor` also calls `auth.protect()` (with `loading.tsx`). `UserButton` sits in the editor navbar's right section. Verified with tsc, lint, `next build`, and signed-out requests against `next start` (`/`, `/editor`, unknown paths redirect to `/sign-in`; auth pages return 200). Signed-in flow not yet tested in a browser.
- 04 Project dialogs & editor home (`context/feature-specs/04-project-dialogs`): `/editor` renders `components/editor/editor-home.tsx` (heading, description, `New Project` button). `hooks/use-project-dialogs.ts` owns dialog, form (name + live slug from `lib/project-slug.ts`) and loading state, and applies create/rename/delete to an in-memory copy of `lib/mock-projects.ts` (`ProjectSummary` in `types/project.ts`); no API calls or persistence. `editor-shell.tsx` calls the hook, shares it through `ProjectDialogsContext` (`components/editor/project-dialogs-context.ts`) and renders `components/editor/project-dialogs.tsx` (Create with slug preview; Rename prefilled, auto-focused, Enter submits; Delete destructive confirmation). `EditorDialog` gained `initialFocus`. Sidebar lists projects in My Projects / Shared, shows rename/delete only when `isOwner`, and has a mobile-only (`< md`) backdrop scrim that closes it on tap. Verified with tsc, lint and `next build`; not yet tested in a signed-in browser.
- 05 Prisma (`context/feature-specs/05-prisma.md`): `prisma/models/project.prisma` defines `ProjectStatus` (`DRAFT`, `ARCHIVED`), `Project` (cuid `id`, `ownerId` = Clerk user ID, `name`, optional `description`, `status` default `DRAFT`, optional `canvasJsonPath`, `createdAt`/`updatedAt`; indexes on `ownerId` and `createdAt`) and `ProjectCollaborator` (`project` relation with `onDelete: Cascade`, `email`, `createdAt`; unique `[projectId, email]`; indexes on `email` and `[projectId, createdAt]`). `lib/prisma.ts` (`server-only`) exports one `prisma` instance: `accelerateUrl` for `prisma+postgres://` URLs, `PrismaPg` adapter otherwise; cached on `globalThis` outside production. Migration `20261204014954_init` applied to the hosted database; client generated to `app/generated/prisma` (gitignored). `prisma` CLI pinned to 7.10.1 (devDependency) to match `@prisma/client`. Verified with tsc, lint, `npm run build`, and count queries through `lib/prisma.ts` against the database.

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
- Cache Components is on: auth reads (`auth()`, `auth.protect()`) go inside `<Suspense>` or a page with a sibling `loading.tsx`; Clerk catch-all components are wrapped in `<Suspense>`.

## Session Notes

- Add context needed to resume work in the next session.
