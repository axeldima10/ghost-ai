import { useMessages, useTranslations } from "next-intl"

import { DemoDiagram, placeDemoCard, shownDiagram } from "@/components/landing/demo-diagram"
import { DemoFrame, ESTIMATED_HOP_CARD, HopCard } from "@/components/landing/demo-frame"
import { DemoLoader } from "@/components/landing/demo-loader"
import { PlayOnView } from "@/components/landing/play-on-view"
import { pageWidth, sectionLead, sectionTitle } from "@/components/landing/styles"
import { isComponentNode } from "@/lib/canvas-nodes"
import type { Locale } from "@/lib/i18n/config"
import type { CanvasSnapshot } from "@/types/canvas"
import { findScenarioFlows, hopMessage } from "@/lib/lessons"
import { instantiateTemplate, localizeTemplate } from "@/lib/starter-templates"
import { urlShortener } from "@/lib/starter-templates/url-shortener"

export const DEMO_ID = "example"

/**
 * The example (spec 52). The server draws its first step as a still picture,
 * which is all there is without JavaScript; `DemoLoader` brings the player.
 */
export function DemoSection({ locale }: { locale: Locale }) {
  const t = useTranslations("landing.demo")

  return (
    <section
      id={DEMO_ID}
      aria-labelledby="example-title"
      className={`${pageWidth} flex scroll-mt-24 flex-col gap-8`}
    >
      <PlayOnView className="reveal flex flex-col gap-4">
        <h2 id="example-title" className={sectionTitle}>
          {t("title")}
        </h2>
        <p className={sectionLead}>{t("lead")}</p>
      </PlayOnView>
      {/* Keyed by language: the player keeps nothing from the other one. */}
      <DemoLoader key={locale}>
        <DemoStill />
      </DemoLoader>
    </section>
  )
}

/**
 * The URL shortener in the recommended stack, named in the page's language:
 * the example's still and the hero's picture (spec 52b).
 */
export function useShortenerDiagram(): CanvasSnapshot {
  const tTemplates = useTranslations("editor.templates.items")
  const translate = tTemplates as unknown as (key: string, values: Record<string, string>) => string
  return instantiateTemplate(
    urlShortener,
    localizeTemplate(urlShortener, (key, values) =>
      translate(`${urlShortener.messageKey}.canvas.${key}`, values),
    ),
    "still",
  )
}

/** The first request in the recommended stack: its first step, and the others as a list. */
function DemoStill() {
  const t = useTranslations("landing.demo")
  const hops = useMessages().scenarios.urlShortener.createLink.hops
  const diagram = useShortenerDiagram()
  const [flow] = findScenarioFlows(diagram.nodes, diagram.edges)
  const [first] = flow.steps
  const nodeOf = (id: string) => diagram.nodes.find((node) => node.id === id)
  const nameOf = (id: string) => {
    const node = nodeOf(id)
    return node && isComponentNode(node) ? node.data.label : ""
  }
  const messages = Object.values(hops).map(({ message }, index) =>
    hopMessage(message, flow, flow.steps[index], nodeOf),
  )

  return (
    <DemoFrame
      diagram={<DemoDiagram diagram={diagram} label={t("diagram")} hop={first} />}
      card={
        <HopCard
          placement={placeDemoCard(shownDiagram(diagram), first, ESTIMATED_HOP_CARD)}
          number={first.number}
          total={flow.steps.length}
          source={nameOf(first.source)}
          target={nameOf(first.target)}
          isResponse={false}
          message={messages[0]}
          explain={hops["1"].explain}
        />
      }
      side={
        <ol aria-label={t("steps")} className="flex flex-col">
          {messages.map((message, index) => (
            <li key={index} className="flex h-8 items-center gap-2.5 px-2.5 text-xs text-copy-secondary">
              <span className="tabular w-3 shrink-0 font-semibold">{index + 1}</span>
              <span className="truncate font-mono">{message}</span>
            </li>
          ))}
        </ol>
      }
    />
  )
}
