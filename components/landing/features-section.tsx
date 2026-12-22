import { useTranslations } from "next-intl"

import { sectionTitle } from "@/components/landing/styles"
import { AGENTS_FILE, BUILD_PACK_CONTEXT_FILES } from "@/lib/build-pack-plan"
import { cn } from "@/lib/utils"

const ITEMS = ["diagrams", "playback", "together"] as const

/** A pack's real layout (`buildPackFilePaths`, split), with example specs. */
const PACK_FILES = [
  AGENTS_FILE,
  "context/",
  ...BUILD_PACK_CONTEXT_FILES.map((file) => `  ${file}.md`),
  "  feature-specs/",
  "    01-project-setup.md",
  "    02-short-links.md",
]

export function FeaturesSection() {
  const t = useTranslations("landing.features")

  return (
    <section aria-labelledby="features-title" className="flex flex-col gap-8">
      <h2 id="features-title" className={sectionTitle}>
        {t("title")}
      </h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="surface flex flex-col justify-between gap-6 p-6 sm:p-8">
          <Feature title={t("items.pack.title")} text={t("items.pack.text")} isLarge />
          <pre
            aria-label={t("packTree")}
            role="img"
            className="overflow-x-auto rounded-xl bg-subtle p-4 font-mono text-xs leading-6 text-copy-secondary"
          >
            {PACK_FILES.join("\n")}
          </pre>
        </div>
        <ul className="surface flex flex-col divide-y divide-surface-border px-6 sm:px-8">
          {ITEMS.map((item) => (
            <li key={item} className="flex flex-1 flex-col justify-center py-6">
              <Feature title={t(`items.${item}.title`)} text={t(`items.${item}.text`)} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Feature({ title, text, isLarge = false }: { title: string; text: string; isLarge?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className={cn("font-semibold text-copy-primary", isLarge ? "text-xl" : "text-lg")}>{title}</h3>
      <p className="text-sm text-pretty text-copy-secondary">{text}</p>
    </div>
  )
}
