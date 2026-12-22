import { Package, Play, Users, Workflow, type LucideIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import { eyebrow, pageWidth, sectionTitle } from "@/components/landing/styles"
import { cn } from "@/lib/utils"

const ITEMS: { id: "pack" | "diagrams" | "playback" | "together"; icon: LucideIcon; tile: string }[] = [
  { id: "pack", icon: Package, tile: "bg-brand text-on-brand lg:row-span-2" },
  { id: "diagrams", icon: Workflow, tile: "border border-surface-border bg-surface" },
  { id: "playback", icon: Play, tile: "dark ink-block" },
  { id: "together", icon: Users, tile: "border border-surface-border bg-surface lg:col-span-2" },
]

/** Colour blocks (spec 52a): the build pack on the accent, the rest around it. */
export function FeaturesSection() {
  const t = useTranslations("landing.features")

  return (
    <section aria-labelledby="features-title" className={`${pageWidth} flex flex-col gap-10`}>
      <div className="flex flex-col gap-4">
        <p className={eyebrow}>{t("eyebrow")}</p>
        <h2 id="features-title" className={sectionTitle}>
          {t("title")}
        </h2>
      </div>
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map(({ id, icon: Icon, tile }) => {
          const isAccent = id === "pack"
          return (
            <li
              key={id}
              className={cn("flex flex-col justify-between gap-10 rounded-[2rem] p-7 sm:p-9", tile)}
            >
              <span
                aria-hidden
                className={cn(
                  "inline-flex size-12 items-center justify-center rounded-full",
                  isAccent ? "bg-on-brand/15" : "bg-accent-dim text-brand-ink",
                )}
              >
                <Icon className="size-5" />
              </span>
              <div className="flex flex-col gap-3">
                <h3
                  className={cn(
                    "font-display font-semibold tracking-tight text-balance",
                    isAccent ? "text-3xl sm:text-4xl" : "text-2xl text-copy-primary",
                  )}
                >
                  {t(`items.${id}.title`)}
                </h3>
                <p
                  className={cn(
                    "max-w-md text-pretty",
                    isAccent ? "text-base opacity-90 sm:text-lg" : "text-sm text-copy-secondary sm:text-base",
                  )}
                >
                  {t(`items.${id}.text`)}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
