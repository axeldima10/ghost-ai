import type { CSSProperties, ReactNode } from "react"

import { getTranslations } from "next-intl/server"

import { StoryDiagram } from "@/components/auth/story-diagram"
import { Backdrop } from "@/components/shell/backdrop"
import { GhostMark } from "@/components/shell/ghost-mark"
import { LanguageSwitch } from "@/components/shell/language-switch"

const BEATS = ["describe", "draw", "refine"] as const

interface AuthLayoutProps {
  children: ReactNode
}

/**
 * Sign-in and sign-up layout: backdrop glows, the product story in three
 * beats with a small animated diagram (large screens), and the Clerk card on
 * strong glass (`authCardAppearance`). The language switch sits in a corner;
 * there is no theme toggle here (the theme follows the system until it is
 * changed in the app).
 */
export async function AuthLayout({ children }: AuthLayoutProps) {
  const t = await getTranslations("auth")

  return (
    <div className="relative isolate flex min-h-dvh flex-1">
      <Backdrop />
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitch />
      </div>

      <aside className="glass enter m-4 hidden w-full max-w-md flex-col justify-center gap-10 rounded-3xl px-12 py-10 lg:flex">
        <GhostMark withName />
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-copy-primary">
            {t("tagline")}
          </h1>
          <p className="text-sm text-copy-muted">{t("subtitle")}</p>
        </div>

        <StoryDiagram />

        <ol className="flex flex-col gap-4">
          {BEATS.map((beat, index) => (
            <li
              key={beat}
              className="enter flex gap-3"
              style={{ "--stagger": index + 2 } as CSSProperties}
            >
              <span
                aria-hidden
                className="tabular flex size-6 shrink-0 items-center justify-center rounded-lg bg-accent-dim text-xs font-semibold text-brand-ink"
              >
                {index + 1}
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="text-sm font-medium text-copy-primary">
                  {t(`beats.${beat}.title`)}
                </h2>
                <p className="text-sm text-copy-muted">
                  {t(`beats.${beat}.text`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </aside>

      <main className="enter flex flex-1 items-center justify-center p-6 pt-20 lg:pt-6">
        {children}
      </main>
    </div>
  )
}
