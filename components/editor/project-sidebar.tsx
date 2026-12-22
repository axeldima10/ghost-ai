"use client"

import { useState, type ReactNode, type RefObject } from "react"

import {
  FolderOpen,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"

import { LanguageMenu } from "@/components/shell/language-menu"
import { ThemeButton } from "@/components/shell/theme-button"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { workspacePath } from "@/lib/editor-routes"
import { getInitials } from "@/lib/initials"
import { cn } from "@/lib/utils"
import type { EditorProjects, ProjectSummary } from "@/types/project"

interface ProjectSidebarProps extends EditorProjects {
  /** Large screens: icon rail instead of the full panel. */
  isCollapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  /** Small screens: the sidebar is a sheet. */
  isSheetOpen: boolean
  onSheetOpenChange: (open: boolean) => void
  /** Focus the search field when the sheet opens (opened with `/`). */
  focusSearchOnOpen: boolean
  /** The full panel's search field, focused by the `/` shortcut. */
  searchRef: RefObject<HTMLInputElement | null>
  /** Search field inside the sheet. */
  sheetSearchRef: RefObject<HTMLInputElement | null>
  /** Expands the rail and focuses the search field. */
  onRequestSearch: () => void
  onCreateProject: () => void
  onRenameProject: (project: ProjectSummary) => void
  onDeleteProject: (project: ProjectSummary) => void
}

/** Lowercase, without accents, for "as you type" matching. */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

type ProjectTab = "mine" | "shared"

/** Same look as the AI sidebar's Architect / Specs switcher. */
const tabTriggerClass =
  "gap-2 text-copy-muted hover:text-copy-primary data-active:bg-accent-dim data-active:text-brand-ink dark:text-copy-muted dark:hover:text-copy-primary dark:data-active:border-transparent dark:data-active:bg-accent-dim dark:data-active:text-brand-ink"

function filterProjects(projects: ProjectSummary[], query: string) {
  const needle = normalize(query.trim())
  if (!needle) return projects
  return projects.filter((project) => normalize(project.name).includes(needle))
}

/**
 * Projects sidebar. Large screens: a floating glass panel below the navbar,
 * collapsible to an icon rail. Small screens: a sheet opened from the navbar.
 * Both share the search query and the selected tab (My projects / Shared
 * with me), which starts on the tab holding the open project.
 */
export function ProjectSidebar({
  isCollapsed,
  onCollapsedChange,
  isSheetOpen,
  onSheetOpenChange,
  focusSearchOnOpen,
  searchRef,
  sheetSearchRef,
  onRequestSearch,
  ...panelProps
}: ProjectSidebarProps) {
  const t = useTranslations("projects.sidebar")
  const tCommon = useTranslations("common")
  const pathname = usePathname()
  const [query, setQuery] = useState("")
  const [tab, setTab] = useState<ProjectTab>(() =>
    panelProps.sharedProjects.some(({ id }) => pathname === workspacePath(id))
      ? "shared"
      : "mine",
  )

  return (
    <>
      <aside
        aria-label={t("title")}
        className={cn(
          "glass fixed top-16 bottom-2 left-2 z-30 hidden flex-col overflow-hidden rounded-2xl transition-[width] duration-(--duration-slow) ease-out-expo lg:flex",
          isCollapsed ? "w-14" : "w-72",
        )}
      >
        {isCollapsed ? (
          <SidebarRail
            {...panelProps}
            onExpand={() => onCollapsedChange(false)}
            onRequestSearch={onRequestSearch}
          />
        ) : (
          <SidebarPanel
            {...panelProps}
            query={query}
            onQueryChange={setQuery}
            tab={tab}
            onTabChange={setTab}
            searchRef={searchRef}
            headerAction={
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onCollapsedChange(true)}
                aria-label={t("collapse")}
                title={t("collapse")}
              >
                <PanelLeftClose className="size-4.5" />
              </Button>
            }
          />
        )}
      </aside>

      <Sheet open={isSheetOpen} onOpenChange={onSheetOpenChange}>
        <SheetContent
          side="left"
          showCloseButton={false}
          initialFocus={focusSearchOnOpen ? sheetSearchRef : true}
          className="glass-strong bg-glass-strong m-2 h-auto w-[min(20rem,calc(100vw-1rem))] gap-0 rounded-2xl p-0 shadow-glass data-[side=left]:inset-y-0 data-[side=left]:border-r-0 lg:hidden"
        >
          <SheetTitle className="sr-only">{t("title")}</SheetTitle>
          <SidebarPanel
            {...panelProps}
            query={query}
            onQueryChange={setQuery}
            tab={tab}
            onTabChange={setTab}
            searchRef={sheetSearchRef}
            onNavigate={() => onSheetOpenChange(false)}
            footerExtra={
              // The navbar hides these on small screens.
              <div className="flex items-center justify-between gap-2 md:justify-end">
                <LanguageMenu align="start" />
                <ThemeButton className="md:hidden" />
              </div>
            }
            headerAction={
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onSheetOpenChange(false)}
                aria-label={tCommon("close")}
              >
                <X className="size-4.5" />
              </Button>
            }
          />
        </SheetContent>
      </Sheet>
    </>
  )
}

type PanelProps = EditorProjects &
  Pick<
    ProjectSidebarProps,
    "onCreateProject" | "onRenameProject" | "onDeleteProject"
  >

interface SidebarPanelProps extends PanelProps {
  query: string
  onQueryChange: (query: string) => void
  tab: ProjectTab
  onTabChange: (tab: ProjectTab) => void
  searchRef: RefObject<HTMLInputElement | null>
  headerAction: ReactNode
  /** Shown above the New project button. */
  footerExtra?: ReactNode
  /** Called when a project link is followed (closes the sheet). */
  onNavigate?: () => void
}

/**
 * The full sidebar: search, a My projects / Shared with me switcher with
 * counts, the selected list, New project. The search filters both lists (the
 * counts follow); when only the other tab has matches, a link switches to it.
 */
function SidebarPanel({
  ownedProjects,
  sharedProjects,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  query,
  onQueryChange,
  tab,
  onTabChange,
  searchRef,
  headerAction,
  footerExtra,
  onNavigate,
}: SidebarPanelProps) {
  const t = useTranslations("projects.sidebar")
  const owned = filterProjects(ownedProjects, query)
  const shared = filterProjects(sharedProjects, query)
  const trimmedQuery = query.trim()
  const isSearching = trimmedQuery !== ""

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between py-2 pr-2 pl-4">
        <h2 className="text-sm font-semibold text-copy-primary">{t("title")}</h2>
        {headerAction}
      </div>

      <div className="px-3 pb-2">
        <label className="relative block">
          <span className="sr-only">{t("search")}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-copy-muted"
          />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.stopPropagation()
                onQueryChange("")
              }
            }}
            placeholder={t("searchPlaceholder")}
            aria-keyshortcuts="/"
            autoComplete="off"
            className="h-9 w-full rounded-xl border border-surface-border bg-elevated/70 pr-9 pl-9 text-sm text-copy-primary transition-colors outline-none placeholder:text-copy-faint focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
          <kbd
            aria-hidden
            title={t("searchShortcut")}
            className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-md border border-surface-border px-1.5 font-mono text-[0.7rem] text-copy-muted pointer-fine:block"
          >
            /
          </kbd>
        </label>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as ProjectTab)}
        className="min-h-0 flex-1 gap-0"
      >
        <div className="px-3 pb-1">
          <TabsList className="h-9 w-full bg-elevated/70 group-data-horizontal/tabs:h-9">
            <TabTrigger value="mine" label={t("mine")} count={owned.length} />
            <TabTrigger value="shared" label={t("shared")} count={shared.length} />
          </TabsList>
        </div>
        <TabsContent
          value="mine"
          className="scrollbar-thin min-h-0 overflow-y-auto px-3 py-2"
        >
          <ProjectList
            projects={owned}
            empty={
              isSearching ? (
                <NoMatch
                  query={trimmedQuery}
                  otherCount={shared.length}
                  otherLabel={t("shared")}
                  onShowOther={() => onTabChange("shared")}
                />
              ) : (
                <EmptyList icon={FolderOpen} message={t("emptyMine")} />
              )
            }
            actions={{ onRename: onRenameProject, onDelete: onDeleteProject }}
            onNavigate={onNavigate}
          />
        </TabsContent>
        <TabsContent
          value="shared"
          className="scrollbar-thin min-h-0 overflow-y-auto px-3 py-2"
        >
          <ProjectList
            projects={shared}
            empty={
              isSearching ? (
                <NoMatch
                  query={trimmedQuery}
                  otherCount={owned.length}
                  otherLabel={t("mine")}
                  onShowOther={() => onTabChange("mine")}
                />
              ) : (
                <EmptyList icon={Users} message={t("emptyShared")} />
              )
            }
            onNavigate={onNavigate}
          />
        </TabsContent>
      </Tabs>

      <div className="flex flex-col gap-3 p-3">
        {footerExtra}
        <Button size="lg" className="w-full rounded-xl" onClick={onCreateProject}>
          <Plus />
          {t("newProject")}
        </Button>
      </div>
    </div>
  )
}

function TabTrigger({
  value,
  label,
  count,
}: {
  value: ProjectTab
  label: string
  count: number
}) {
  return (
    <TabsTrigger value={value} title={label} className={cn(tabTriggerClass, "min-w-0")}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="tabular rounded-full bg-subtle px-1.5 text-[0.7rem] leading-4 text-copy-muted">
        {count}
      </span>
    </TabsTrigger>
  )
}

/** Search without matches in this tab; offers the other tab's matches. */
function NoMatch({
  query,
  otherCount,
  otherLabel,
  onShowOther,
}: {
  query: string
  otherCount: number
  otherLabel: string
  onShowOther: () => void
}) {
  const t = useTranslations("projects.sidebar")
  return (
    <div role="status" className="flex flex-col items-center gap-2 px-2 py-6 text-center">
      <p className="text-sm text-copy-muted">{t("noResults", { query })}</p>
      {otherCount > 0 && (
        <button
          type="button"
          onClick={onShowOther}
          className="rounded-lg px-2 py-1 text-sm font-medium text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {t("matchesElsewhere", { count: otherCount, tab: otherLabel })}
        </button>
      )}
    </div>
  )
}

function EmptyList({ icon: Icon, message }: { icon: LucideIcon; message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-copy-muted">
      <Icon aria-hidden className="size-6" />
      <p>{message}</p>
    </div>
  )
}

interface ProjectListProps {
  projects: ProjectSummary[]
  /** Shown when the list is empty. */
  empty: ReactNode
  /** Rename and delete; omitted for shared projects, which only the owner may change. */
  actions?: {
    onRename: (project: ProjectSummary) => void
    onDelete: (project: ProjectSummary) => void
  }
  onNavigate?: () => void
}

function ProjectList({ projects, empty, actions, onNavigate }: ProjectListProps) {
  const pathname = usePathname()
  if (projects.length === 0) return empty

  return (
    <ul className="flex flex-col gap-0.5">
      {projects.map((project) => (
        <ProjectRow
          key={project.id}
          project={project}
          isCurrent={pathname === workspacePath(project.id)}
          actions={actions}
          onNavigate={onNavigate}
        />
      ))}
    </ul>
  )
}

interface ProjectRowProps {
  project: ProjectSummary
  isCurrent: boolean
  actions: ProjectListProps["actions"]
  onNavigate?: () => void
}

function ProjectRow({ project, isCurrent, actions, onNavigate }: ProjectRowProps) {
  const t = useTranslations("projects.sidebar")

  return (
    <li
      className={cn(
        "group relative flex items-center rounded-xl text-sm transition-colors duration-(--duration-fast)",
        isCurrent
          ? "bg-accent-dim text-brand-ink"
          : "text-copy-secondary hover:bg-subtle/70 hover:text-copy-primary",
      )}
    >
      <Link
        href={workspacePath(project.id)}
        aria-current={isCurrent ? "page" : undefined}
        onClick={onNavigate}
        className="min-w-0 flex-1 truncate rounded-xl px-3 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:font-medium"
      >
        {project.name}
      </Link>
      {actions && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("actions", { name: project.name })}
                // Always shown on touch screens; on hover or focus with a mouse.
                className="mr-1 shrink-0 text-current pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100 aria-expanded:opacity-100"
              />
            }
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="glass-strong bg-glass-strong w-auto min-w-40 rounded-xl p-1 shadow-glass ring-0"
          >
            <DropdownMenuItem
              onClick={() => actions.onRename(project)}
              className="gap-2 rounded-lg px-2 py-1.5"
            >
              <Pencil />
              {t("rename")}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => actions.onDelete(project)}
              className="gap-2 rounded-lg px-2 py-1.5"
            >
              <Trash2 />
              {t("delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}

interface SidebarRailProps extends PanelProps {
  onExpand: () => void
  onRequestSearch: () => void
}

/** Collapsed sidebar (large screens): expand, search, new project, then projects as initials. */
function SidebarRail({
  ownedProjects,
  sharedProjects,
  onCreateProject,
  onExpand,
  onRequestSearch,
}: SidebarRailProps) {
  const t = useTranslations("projects.sidebar")
  const pathname = usePathname()
  const projects = [...ownedProjects, ...sharedProjects]

  const railButton = (
    label: string,
    Icon: LucideIcon,
    onClick: () => void,
  ) => (
    <Button
      variant="ghost"
      size="icon-lg"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="rounded-xl text-copy-secondary"
    >
      <Icon className="size-4.5" />
    </Button>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-1 py-2">
      {railButton(t("expand"), PanelLeftOpen, onExpand)}
      {railButton(t("search"), Search, onRequestSearch)}
      {railButton(t("newProject"), Plus, onCreateProject)}
      <div aria-hidden className="my-1 h-px w-6 bg-surface-border" />
      <ul className="scrollbar-thin flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-1 pb-1">
        {projects.map((project) => {
          const isCurrent = pathname === workspacePath(project.id)
          return (
            <li key={project.id}>
              <Link
                href={workspacePath(project.id)}
                aria-current={isCurrent ? "page" : undefined}
                aria-label={project.name}
                title={project.name}
                className={cn(
                  "flex size-9 items-center justify-center rounded-xl text-xs font-semibold outline-none transition-colors duration-(--duration-fast) focus-visible:ring-3 focus-visible:ring-ring/50",
                  isCurrent
                    ? "bg-accent-dim text-brand-ink"
                    : "bg-subtle/60 text-copy-secondary hover:bg-subtle hover:text-copy-primary",
                )}
              >
                {getInitials(project.name)}
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
