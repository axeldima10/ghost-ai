import type { ReactNode } from "react"

import { ArrowUp, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"

import { TemplatePreview } from "@/components/editor/template-preview"
import { HowStory } from "@/components/landing/how-story"
import { eyebrow, pageWidth, sectionTitle } from "@/components/landing/styles"
import { AGENTS_FILE, BUILD_PACK_CONTEXT_FILES } from "@/lib/build-pack-plan"
import { urlShortener } from "@/lib/starter-templates/url-shortener"

export const HOW_STEPS = ["describe", "refine", "export"] as const

/** A pack's real layout (`buildPackFilePaths`, split), with example specs. */
const PACK_FILES = [
  AGENTS_FILE,
  "context/",
  ...BUILD_PACK_CONTEXT_FILES.map((file) => `  ${file}.md`),
  "  feature-specs/",
  "    01-project-setup.md",
  "    02-short-links.md",
]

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
      <div className="flex flex-col gap-4">
        <p className={eyebrow}>{t("eyebrow")}</p>
        <h2 id="how-title" className={sectionTitle}>
          {t("title")}
        </h2>
      </div>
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
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-ink">
          <Sparkles aria-hidden className="size-4" />
          Ghost AI
        </p>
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
        className="overflow-x-auto rounded-2xl bg-page p-5 font-mono text-xs leading-6 text-copy-secondary sm:text-sm sm:leading-7"
      >
        {PACK_FILES.join("\n")}
      </pre>
    </PictureFrame>
  )
}
