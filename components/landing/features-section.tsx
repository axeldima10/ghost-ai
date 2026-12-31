import type { CSSProperties, ReactNode } from "react"

import { MousePointer2, Workflow } from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { PACK_FILES } from "@/components/landing/pack-files"
import { PlayOnView } from "@/components/landing/play-on-view"
import { pageWidth, sectionTitle } from "@/components/landing/styles"
import { cn } from "@/lib/utils"
import type { ComponentKind } from "@/types/canvas"

type FeatureId = "pack" | "diagrams" | "playback" | "together"

/**
 * Colour blocks (spec 52a), each showing what it says (spec 52b): the build
 * pack's files typed on the accent, a request crossing three components, two
 * people's cursors on one canvas. Each picture plays once, then stays still.
 */
export function FeaturesSection() {
  const t = useTranslations("landing.features")

  return (
    <section aria-labelledby="features-title" className={`${pageWidth} flex flex-col gap-10`}>
      <PlayOnView className="reveal">
        <h2 id="features-title" className={sectionTitle}>
          {t("title")}
        </h2>
      </PlayOnView>
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Tile id="pack" className="bg-brand text-on-brand lg:row-span-2" picture={<PackPicture />} isAccent />
        <Tile id="diagrams" className="border border-surface-border bg-surface" picture={<DiagramsIcon />} />
        <Tile id="playback" className="dark ink-block" picture={<PlaybackPicture />} />
        <Tile
          id="together"
          className="border border-surface-border bg-surface md:col-span-2"
          picture={<TogetherPicture />}
          isWide
        />
      </ul>
    </section>
  )
}

function Tile({
  id,
  className,
  picture,
  isAccent = false,
  isWide = false,
}: {
  id: FeatureId
  className: string
  picture: ReactNode
  isAccent?: boolean
  isWide?: boolean
}) {
  const t = useTranslations("landing.features")
  return (
    <li
      className={cn(
        "flex min-w-0 flex-col justify-between gap-10 rounded-[2rem] p-7 sm:p-9",
        isWide && "sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center",
        className,
      )}
    >
      {picture}
      <div className={cn("flex flex-col gap-3", isWide && "sm:order-first")}>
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
}

function step(index: number): CSSProperties {
  return { "--step": index } as CSSProperties
}

/** The pack's files, typed line by line on the accent block. */
function PackPicture() {
  const t = useTranslations("landing.how.pictures")
  return (
    <PlayOnView scene>
      <pre
        role="img"
        aria-label={t("packTree")}
        className="overflow-x-auto font-mono text-sm leading-7 text-on-brand/85 sm:text-[0.9375rem] sm:leading-8"
      >
        {PACK_FILES.map((line, index) => (
          <span key={line} className="scene-type block w-fit" style={step(index)}>
            {line}
          </span>
        ))}
      </pre>
    </PlayOnView>
  )
}

function DiagramsIcon() {
  return (
    <span aria-hidden className="inline-flex size-12 items-center justify-center rounded-full bg-accent-dim text-brand-ink">
      <Workflow className="size-5" />
    </span>
  )
}

const PLAYBACK_KINDS: ComponentKind[] = ["web-app", "service", "cache"]

/** Three components in a row; one request crosses them once. */
function PlaybackPicture() {
  return (
    <PlayOnView scene>
      <div aria-hidden className="relative flex items-center justify-between py-2">
        <span className="absolute inset-x-6 top-1/2 h-px bg-surface-border" />
        <span className="scene-travel absolute inset-y-0 right-6 left-6 z-[1]">
          <span className="absolute top-1/2 left-0 size-3 -translate-1/2 rounded-full bg-brand opacity-0 shadow-[0_0_0_4px_var(--accent-primary-dim)]" />
        </span>
        {PLAYBACK_KINDS.map((kind, index) => (
          <span
            key={kind}
            className="scene-node relative z-[2] inline-flex size-12 items-center justify-center rounded-2xl border border-surface-border bg-surface"
            style={step(index * 0.5)}
          >
            <ComponentIcon kind={kind} className="size-6" />
          </span>
        ))}
      </div>
    </PlayOnView>
  )
}

/** Two components on a canvas; two people's cursors arrive and rest on them. */
function TogetherPicture() {
  return (
    <PlayOnView scene>
      <div aria-hidden className="relative h-40">
        <span className="absolute top-1/2 right-[22%] left-[22%] h-px bg-surface-border" />
        <span className="absolute top-1/2 left-[10%] inline-flex size-14 -translate-y-1/2 items-center justify-center rounded-2xl border border-surface-border bg-elevated shadow-card">
          <ComponentIcon kind="service" className="size-7" />
        </span>
        <span className="absolute top-1/2 right-[10%] inline-flex size-14 -translate-y-1/2 items-center justify-center rounded-2xl border border-surface-border bg-elevated shadow-card">
          <ComponentIcon kind="sql-database" className="size-7" />
        </span>
        <span
          className="scene-cursor absolute top-[58%] left-[24%] text-brand"
          style={{ "--step": 0, "--from-x": "-3rem", "--from-y": "2.5rem" } as CSSProperties}
        >
          <MousePointer2 className="size-6 fill-current" />
        </span>
        <span
          className="scene-cursor absolute top-[12%] right-[20%] text-info"
          style={{ "--step": 1, "--from-x": "3rem", "--from-y": "-1.5rem" } as CSSProperties}
        >
          <MousePointer2 className="size-6 fill-current" />
        </span>
      </div>
    </PlayOnView>
  )
}
