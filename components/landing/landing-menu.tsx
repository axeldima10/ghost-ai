"use client"

import { Menu } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { saveLandingTemplate } from "@/lib/pending-start"
import { signInUrl } from "@/lib/auth-routes"
import { cn } from "@/lib/utils"

/** The header's links on screens too narrow to show them (spec 52a). */
export function LandingMenu({
  links,
  signInLabel,
  className,
}: {
  links: { href: string; label: string }[]
  signInLabel: string
  className?: string
}) {
  const t = useTranslations("landing.header")
  const item = "h-10 rounded-lg px-3 text-sm"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("menu")}
        title={t("menu")}
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-surface-border text-copy-primary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-subtle",
          className,
        )}
      >
        <Menu aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-56 rounded-2xl p-1.5">
        {links.map((link) => (
          <DropdownMenuItem key={link.href} className={item} render={<a href={link.href} />}>
            {link.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className="sm:hidden" />
        <DropdownMenuItem
          className={cn(item, "sm:hidden")}
          render={<a href={signInUrl} />}
          onClick={() => saveLandingTemplate(null)}
        >
          {signInLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
