import type { ReactNode } from "react"

import { useTranslations } from "next-intl"

/**
 * The example's card, the same for the still the server draws and for the
 * player that replaces it: the diagram over its caption, the choices beside
 * them (below on small screens). The heights are reserved so the swap does
 * not move the page.
 */
export function DemoFrame({
  diagram,
  caption,
  controls,
  side,
}: {
  diagram: ReactNode
  caption: ReactNode
  controls?: ReactNode
  side?: ReactNode
}) {
  return (
    <div className="surface grid gap-5 rounded-3xl p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {diagram}
        <div className="flex min-h-36 items-start justify-between gap-4 px-1 max-sm:min-h-60 max-sm:flex-col-reverse max-sm:justify-end">
          {caption}
          <div className="h-9 shrink-0">{controls}</div>
        </div>
      </div>
      <div className="flex min-h-80 min-w-0 flex-col gap-5 sm:min-h-64 lg:min-h-[36rem]">{side}</div>
    </div>
  )
}

/** One step in words: who talks to whom, the message, and what it means. */
export function DemoCaption({
  number,
  total,
  source,
  target,
  isResponse,
  message,
  explain,
}: {
  number: number
  total: number
  source: string
  target: string
  isResponse: boolean
  message: string
  explain: string
}) {
  const t = useTranslations("play.caption")
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 max-sm:w-full">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-copy-primary">
        <span className="tabular text-brand-ink">{t("step", { number, total })}</span>
        {t("route", { source, target })}
        {isResponse && <span className="font-normal text-copy-muted">{t("response")}</span>}
      </p>
      <p className="rounded-xl bg-subtle px-3 py-2 font-mono text-xs break-words text-copy-primary">
        {message}
      </p>
      <p className="max-w-prose text-sm text-copy-secondary">{explain}</p>
    </div>
  )
}
