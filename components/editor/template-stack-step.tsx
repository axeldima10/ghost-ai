"use client"

import { useMemo, useRef, useEffect, type ReactNode } from "react"

import { ArrowLeft, RotateCcw } from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { TemplatePreview } from "@/components/editor/template-preview"
import { Button } from "@/components/ui/button"
import { useLocalizeTemplate } from "@/hooks/use-localize-template"
import { isComponentNode } from "@/lib/canvas-nodes"
import { TECH_ICONS } from "@/lib/generated/tech-icons"
import {
  applyStack,
  STACK_CLOUDS,
  STACK_DATA,
  STACK_LANGUAGES,
  STACK_MOBILE,
  STACK_WEB,
  type CanvasTemplate,
  type StackCloud,
  type TemplateStack,
} from "@/lib/starter-templates"
import { technologyName, technologyOf } from "@/lib/technologies"
import type { ComponentNode } from "@/types/canvas"

/** Product names: the same in every language. */
const CLOUD_NAMES: Record<Exclude<StackCloud, "agnostic">, string> = {
  aws: "AWS",
  azure: "Azure",
  gcp: "Google Cloud",
}

/** A component's icon inside a preview tile, drawn in a 16 × 16 box. */
export function previewIcon(node: ComponentNode): ReactNode {
  const { kind, tech } = node.data
  if (!kind) return null
  const technology = technologyOf(tech)
  return (
    <>
      {technology && TECH_ICONS[technology.id]?.badge && (
        <rect x={-1.5} y={-1.5} width={19} height={19} rx={4} className="fill-(--logo-badge)" />
      )}
      {/* A nested <svg> ignores its CSS size and fills its viewport: give it one. */}
      <svg width={16} height={16}>
        <ComponentIcon kind={kind} tech={tech} />
      </svg>
    </>
  )
}

/**
 * The gallery's last step (spec 51): the cloud, the back-end language and,
 * when the template has them, the front-ends and the main data store. The
 * preview and the component list follow every choice; layout never changes.
 */
export function TemplateStackStep({
  template,
  stack,
  onChange,
  onBack,
}: {
  template: CanvasTemplate
  stack: TemplateStack
  onChange: (stack: TemplateStack) => void
  onBack: () => void
}) {
  const t = useTranslations("editor.templates")
  const localize = useLocalizeTemplate()
  const backRef = useRef<HTMLButtonElement>(null)
  useEffect(() => backRef.current?.focus(), [])

  const applied = useMemo(() => applyStack(template, stack), [template, stack])
  const components = useMemo(
    () => localize(applied).nodes.filter(isComponentNode),
    [applied, localize],
  )
  const slots = new Set(Object.values(template.slots))
  const name = t(`items.${template.messageKey}.name`)
  const cloudName = (cloud: StackCloud) =>
    cloud === "agnostic" ? t("stack.agnostic") : CLOUD_NAMES[cloud]
  const techOption = (id: string) => {
    const kind = technologyOf(id)?.kind
    return (
      <>
        {kind && <ComponentIcon kind={kind} tech={id} />}
        {technologyName(id)}
      </>
    )
  }
  const set = (change: Partial<TemplateStack>) => onChange({ ...stack, ...change })
  const isRecommended = (Object.keys(template.stack) as (keyof TemplateStack)[]).every(
    (key) => template.stack[key] === stack[key],
  )

  return (
    <div className="-mx-2 flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-2 py-1 [scrollbar-width:thin]">
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        className="inline-flex w-fit items-center gap-1.5 rounded-xl px-2 py-1 text-sm text-copy-secondary outline-none transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("stack.back")}
      </button>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-subtle max-sm:flex-col max-sm:items-start px-4 py-3">
        <p className="min-w-0 flex-1 text-sm text-copy-secondary">
          <span className="font-medium text-copy-primary">
            {t("stack.recommended", {
              cloud: cloudName(template.stack.cloud),
              language: technologyName(template.stack.language),
            })}
          </span>{" "}
          {t(`stack.reasons.${template.messageKey}`)}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={isRecommended}
          onClick={() => onChange(template.stack)}
        >
          <RotateCcw />
          {t("stack.reset")}
        </Button>
      </div>
      <div className="grid gap-5 md:grid-cols-[2fr_3fr]">
        <div className="flex flex-col gap-4">
          <ChoiceGroup
            label={t("stack.cloud")}
            options={STACK_CLOUDS}
            value={stack.cloud}
            onPick={(cloud) => set({ cloud })}
            render={cloudName}
          />
          {slots.has("service") && (
            <ChoiceGroup
              label={t("stack.language")}
              options={STACK_LANGUAGES}
              value={stack.language}
              onPick={(language) => set({ language })}
              render={techOption}
            />
          )}
          {slots.has("web") && (
            <ChoiceGroup
              label={t("stack.web")}
              options={STACK_WEB}
              value={stack.web}
              onPick={(web) => set({ web })}
              render={techOption}
            />
          )}
          {slots.has("mobile") && (
            <ChoiceGroup
              label={t("stack.mobile")}
              options={STACK_MOBILE}
              value={stack.mobile}
              onPick={(mobile) => set({ mobile })}
              render={techOption}
            />
          )}
          {slots.has("mainStore") && (
            <ChoiceGroup
              label={t("stack.data")}
              options={STACK_DATA}
              value={stack.data}
              onPick={(data) => set({ data })}
              render={(data) => t(`stack.dataOptions.${data}`)}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TemplatePreview
            diagram={applied}
            label={t("preview", { name })}
            renderIcon={previewIcon}
            className="bg-surface"
          />
          <section className="flex flex-col gap-2">
            <h3 className="kicker">{t("stack.components")}</h3>
            <ul className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {components.map(({ id, data }) => (
                <li key={id} className="flex min-w-0 items-center gap-2">
                  {data.kind && (
                    <ComponentIcon kind={data.kind} tech={data.tech} className="size-5" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-copy-primary">
                      {data.label}
                    </span>
                    {data.tech && (
                      <span className="block truncate text-xs text-copy-muted">
                        {technologyName(data.tech)}
                        {!(id in template.slots) && ` · ${t("stack.fixed")}`}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}

/** One question: a radio group of chips (native radios, so arrows work). */
function ChoiceGroup<V extends string>({
  label,
  options,
  value,
  onPick,
  render,
}: {
  label: string
  options: readonly V[]
  value: V
  onPick: (value: V) => void
  render: (option: V) => ReactNode
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="kicker mb-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label key={option} className="cursor-pointer">
            <input
              type="radio"
              name={label}
              value={option}
              checked={option === value}
              onChange={() => onPick(option)}
              className="peer sr-only"
            />
            <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-surface-border px-3 text-sm text-copy-secondary transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary peer-checked:border-brand peer-checked:bg-accent-dim peer-checked:text-brand-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
              {render(option)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
