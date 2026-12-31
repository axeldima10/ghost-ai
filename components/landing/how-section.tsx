import type { ReactNode } from "react"

import { ArrowUp } from "lucide-react"
import { useTranslations } from "next-intl"

import { TemplatePreview } from "@/components/editor/template-preview"
import { HowStory } from "@/components/landing/how-story"
import { PACK_FILES } from "@/components/landing/pack-files"
import { PlayOnView } from "@/components/landing/play-on-view"
import { pageWidth, sectionTitle } from "@/components/landing/styles"
import { GhostMark } from "@/components/shell/ghost-mark"
import { urlShortener } from "@/lib/starter-templates/url-shortener"

export const HOW_STEPS = ["describe", "refine", "export"] as const

/**
 * Scroll storytelling (spec 52a): from `lg` up, the picture stays pinned
 * while the three steps scroll past, and the numbered tabs follow. On
 * smaller screens each step shows its own picture.
 */
export function HowSection() {
  const t = useTranslations("landing.how")
  const steps = HOW_STEPS.map((step) => ({
    id: step,
    title: t(`steps.${step}.title`),
    text: t(`steps.${step}.text`),
  }))
  const pictures: ReactNode[] = [<DescribePicture key="describe" />, <RefinePicture key="refine" />, <ExportPicture key="export" />]

  return (
    <section id="how" aria-labelledby="how-title" className={`${pageWidth} flex scroll-mt-24 flex-col gap-10`}>
      <PlayOnView className="reveal">
        <h2 id="how-title" className={sectionTitle}>
          {t("title")}
        </h2>
      </PlayOnView>
      <HowStory steps={steps} pictures={pictures} tabsLabel={t("tabs")} />
    </section>
  )
}

/** A frame around each step's picture, the same size for all three. */
function PictureFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex aspect-[4/3] w-full flex-col justify-center rounded-[2rem] border border-surface-border bg-surface p-5 shadow-card sm:p-8">
      {children}
    </div>
  )
}

function DescribePicture() {
  const t = useTranslations("landing.how.pictures")
  return (
    <PictureFrame>
      <div className="flex flex-col gap-4">
        <GhostMark withName />
        <div className="flex items-end gap-3 rounded-2xl border border-surface-border-subtle bg-page p-4">
          <p className="flex-1 text-base text-pretty text-copy-primary sm:text-lg">{t("prompt")}</p>
          <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
            <ArrowUp className="size-4" />
          </span>
        </div>
        <ul className="flex flex-wrap gap-2">
          {(["browser", "loadBalancer", "cache", "database"] as const).map((part) => (
            <li key={part} className="rounded-full bg-accent-dim px-3 py-1 text-xs font-medium text-brand-ink">
              {t(`parts.${part}`)}
            </li>
          ))}
        </ul>
      </div>
    </PictureFrame>
  )
}

function RefinePicture() {
  return (
    <PictureFrame>
      <TemplatePreview diagram={urlShortener} className="border-none bg-transparent" />
    </PictureFrame>
  )
}

function ExportPicture() {
  const t = useTranslations("landing.how.pictures")
  return (
    <PictureFrame>
      <pre
        aria-label={t("packTree")}
        role="img"
        className="overflow-x-auto font-mono text-xs leading-6 text-copy-secondary sm:text-sm sm:leading-7"
      >
        {PACK_FILES.join("\n")}
      </pre>
    </PictureFrame>
  )
}
