"use client"

import type { ReactNode, Ref } from "react"

import { Menu } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { GhostMark } from "@/components/shell/ghost-mark"
import { LanguageSwitch } from "@/components/shell/language-switch"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { UserMenu } from "@/components/shell/user-menu"
import { Button } from "@/components/ui/button"
import { EDITOR_HOME_PATH } from "@/lib/editor-routes"

interface EditorNavbarProps {
  /** The current page's title: "Projects", or the open project's name. */
  title: string
  /** Renders the title as the page's `<h1>` (the workspace has no other). */
  titleIsHeading?: boolean
  /** Small screens: opens the projects sheet. */
  onOpenSidebar: () => void
  isSidebarOpen: boolean
  menuButtonRef?: Ref<HTMLButtonElement>
  /** Page actions shown before the theme and language controls. */
  actions?: ReactNode
}

/**
 * Floating glass bar: the Ghost AI mark (back to the projects home), the
 * page title, page actions, then theme, language and the user menu.
 */
export function EditorNavbar({
  title,
  titleIsHeading,
  onOpenSidebar,
  isSidebarOpen,
  menuButtonRef,
  actions,
}: EditorNavbarProps) {
  const t = useTranslations("editor.navbar")
  const tCommon = useTranslations("common")
  const Title = titleIsHeading ? "h1" : "p"

  return (
    <div className="relative z-40 shrink-0 px-2 pt-2">
      <header className="glass flex h-12 items-center gap-2 rounded-2xl px-2">
        <Button
          ref={menuButtonRef}
          variant="ghost"
          size="icon-lg"
          onClick={onOpenSidebar}
          aria-label={t("openSidebar")}
          aria-expanded={isSidebarOpen}
          className="rounded-xl lg:hidden"
        >
          <Menu className="size-5" />
        </Button>
        <Link
          href={EDITOR_HOME_PATH}
          aria-label={tCommon("appName")}
          className="flex shrink-0 items-center rounded-xl p-0.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <GhostMark />
        </Link>
        <span aria-hidden className="h-5 w-px shrink-0 bg-surface-border" />
        <Title className="min-w-0 flex-1 truncate text-sm font-medium text-copy-primary">
          {title}
        </Title>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <ThemeToggle className="max-md:hidden" />
          <LanguageSwitch className="max-lg:hidden" />
          <UserMenu />
        </div>
      </header>
    </div>
  )
}
