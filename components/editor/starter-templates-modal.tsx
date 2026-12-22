"use client"

import { useEffect, useMemo, useRef, useState, type ComponentType, type RefObject } from "react"

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Replace,
  Search,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from "lucide-react"
import { useTranslations } from "next-intl"

import type { TemplateImportMode } from "@/components/editor/collaborative-canvas"
import { EditorDialog, dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { TemplatePreview } from "@/components/editor/template-preview"
import { previewIcon } from "@/components/editor/preview-icon"
import { TemplateStackStep } from "@/components/editor/template-stack-step"
import { Button } from "@/components/ui/button"
import { normalizeSearchText } from "@/lib/component-library"
import {
  applyStack,
  CANVAS_TEMPLATES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_LEARN_KEYS,
  readRememberedStack,
  rememberStack,
  type CanvasTemplate,
  type TemplateCategory,
  type TemplateLevel,
  type TemplateStack,
} from "@/lib/starter-templates"
import { cn } from "@/lib/utils"

interface StarterTemplatesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /**
   * Called with the chosen template and how to import it. Returns whether it
   * was imported: the modal closes on success and stays open with an error
   * otherwise.
   */
  onImport: (template: CanvasTemplate, mode: TemplateImportMode) => boolean
}

type CategoryFilter = TemplateCategory | "all"

const LEVEL_ICONS: Record<TemplateLevel, ComponentType<{ className?: string }>> = {
  beginner: SignalLow,
  intermediate: SignalMedium,
  advanced: SignalHigh,
}

const chipClass =
  "inline-flex h-8 items-center rounded-full border border-surface-border px-3 text-xs font-medium text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-transparent aria-pressed:bg-accent-dim aria-pressed:text-brand-ink"

/**
 * The starter template gallery (spec 42): category chips and a search field
 * over cards (preview, name, one-line description, level). Choosing a card
 * opens a larger preview with what the template teaches and two actions: add
 * it at once in its recommended stack, or choose a stack first (spec 51) and
 * then replace the canvas or add the template to the right of what is there.
 */
export function StarterTemplatesModal({
  open,
  onOpenChange,
  onImport,
}: StarterTemplatesModalProps) {
  const t = useTranslations("editor.templates")
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<CategoryFilter>("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The stack step (spec 51), open while a stack is being chosen.
  const [stack, setStack] = useState<TemplateStack | null>(null)
  const [hasImportError, setHasImportError] = useState(false)
  const backRef = useRef<HTMLButtonElement>(null)
  const cardRefs = useRef(new Map<string, HTMLButtonElement>())
  // The card to focus again when coming back from its details.
  const returnFocusId = useRef<string | null>(null)

  // Search text of each template in the current language: name,
  // description, topics, category and level.
  const searchable = useMemo(
    () =>
      CANVAS_TEMPLATES.map((template) => ({
        template,
        text: normalizeSearchText(
          [
            t(`items.${template.messageKey}.name`),
            t(`items.${template.messageKey}.description`),
            ...template.tags.map((tag) => t(`tags.${tag}`)),
            t(`categories.${template.category}`),
            t(`levels.${template.level}`),
          ].join(" "),
        ),
      })),
    [t],
  )

  const words = normalizeSearchText(query).split(" ").filter(Boolean)
  const visible = searchable
    .filter(({ template }) => category === "all" || template.category === category)
    .filter(({ text }) => words.every((word) => text.includes(word)))
    .map(({ template }) => template)
  const selected = CANVAS_TEMPLATES.find((template) => template.id === selectedId) ?? null

  const stepOpen = stack !== null

  useEffect(() => {
    if (stepOpen) return
    if (selectedId) {
      backRef.current?.focus()
    } else if (returnFocusId.current) {
      cardRefs.current.get(returnFocusId.current)?.focus()
      returnFocusId.current = null
    }
  }, [selectedId, stepOpen])

  function handleOpenChange(next: boolean) {
    setHasImportError(false)
    if (!next) {
      setSelectedId(null)
      setStack(null)
    }
    onOpenChange(next)
  }

  function handleImport(template: CanvasTemplate, mode: TemplateImportMode) {
    if (onImport(template, mode)) {
      handleOpenChange(false)
    } else {
      setHasImportError(true)
    }
  }

  /** Imports the template in the chosen stack, and starts from it next time. */
  function handleImportWithStack(
    template: CanvasTemplate,
    chosen: TemplateStack,
    mode: TemplateImportMode,
  ) {
    rememberStack(chosen)
    handleImport(applyStack(template, chosen), mode)
  }

  function showDetails(template: CanvasTemplate) {
    setHasImportError(false)
    setSelectedId(template.id)
  }

  function showGallery() {
    returnFocusId.current = selectedId
    setHasImportError(false)
    setSelectedId(null)
  }

  return (
    <EditorDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={stack ? t("stack.title") : t("title")}
      description={stack ? t("stack.description") : t("description")}
      contentClassName="sm:max-w-4xl"
      footer={
        selected &&
        (stack ? (
          <>
            <Button
              variant="outline"
              onClick={() => handleImportWithStack(selected, stack, "replace")}
            >
              <Replace />
              {t("replace")}
            </Button>
            <Button
              className={dialogPrimaryAction}
              onClick={() => handleImportWithStack(selected, stack, "append")}
            >
              <Plus />
              {t("add")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={() => handleImport(selected, "append")}>
              <Plus />
              {t("useRecommended")}
            </Button>
            <Button
              className={dialogPrimaryAction}
              onClick={() => setStack(readRememberedStack() ?? selected.stack)}
            >
              {t("use")}
              <ArrowRight />
            </Button>
          </>
        ))
      }
    >
      {hasImportError && (
        <p role="alert" className="text-sm text-error">
          {t("notReady")}
        </p>
      )}
      {selected && stack ? (
        <TemplateStackStep
          template={selected}
          stack={stack}
          onChange={setStack}
          onBack={() => setStack(null)}
        />
      ) : selected ? (
        <TemplateDetails template={selected} backRef={backRef} onBack={showGallery} />
      ) : (
        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div role="group" aria-label={t("filterLabel")} className="flex flex-wrap gap-1.5">
              {(["all", ...TEMPLATE_CATEGORIES] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={category === id}
                  onClick={() => setCategory(id)}
                  className={chipClass}
                >
                  {id === "all" ? t("allCategories") : t(`categories.${id}`)}
                </button>
              ))}
            </div>
            <label className="relative block sm:w-64">
              <span className="sr-only">{t("searchLabel")}</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-copy-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  // Escape clears the search first, then closes the dialog.
                  if (event.key !== "Escape" || !query) return
                  event.stopPropagation()
                  setQuery("")
                }}
                placeholder={t("searchPlaceholder")}
                autoComplete="off"
                spellCheck={false}
                className="h-9 w-full rounded-xl border border-surface-border bg-elevated/70 pr-3 pl-9 text-sm text-copy-primary transition-colors outline-none placeholder:text-copy-faint focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
              />
            </label>
          </div>

          {visible.length > 0 ? (
            <ul className="-mx-2 grid max-h-[60vh] grid-cols-1 gap-3 overflow-y-auto px-2 py-1 [scrollbar-width:thin] sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((template) => {
                const name = t(`items.${template.messageKey}.name`)
                return (
                  <li key={template.id}>
                    <button
                      type="button"
                      ref={(element) => {
                        if (element) cardRefs.current.set(template.id, element)
                        else cardRefs.current.delete(template.id)
                      }}
                      onClick={() => showDetails(template)}
                      aria-label={t("openNamed", { name })}
                      className="card-lift group flex h-full w-full flex-col gap-3 rounded-2xl border border-surface-border bg-surface p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <TemplatePreview diagram={template} renderIcon={previewIcon} />
                      <span className="flex flex-1 flex-col gap-1 px-0.5">
                        <span className="text-sm font-medium text-copy-primary">{name}</span>
                        <span className="line-clamp-2 text-xs text-copy-muted">
                          {t(`items.${template.messageKey}.description`)}
                        </span>
                      </span>
                      <LevelBadge level={template.level} className="mx-0.5" />
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-surface-border-subtle px-4 py-10 text-center">
              <p className="text-sm text-copy-muted">
                {words.length > 0 ? t("noResults", { query: query.trim() }) : t("noCategoryResults")}
              </p>
              {words.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                  {t("clearSearch")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </EditorDialog>
  )
}

/** A larger preview of one template with what it teaches. */
function TemplateDetails({
  template,
  backRef,
  onBack,
}: {
  template: CanvasTemplate
  backRef: RefObject<HTMLButtonElement | null>
  onBack: () => void
}) {
  const t = useTranslations("editor.templates")
  const name = t(`items.${template.messageKey}.name`)

  return (
    <div className="-mx-2 flex max-h-[62vh] flex-col gap-4 overflow-y-auto px-2 py-1 [scrollbar-width:thin]">
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        className="inline-flex w-fit items-center gap-1.5 rounded-xl px-2 py-1 text-sm text-copy-secondary outline-none transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("back")}
      </button>
      <div className="grid gap-5 md:grid-cols-[3fr_2fr]">
        <TemplatePreview
          diagram={template}
          label={t("preview", { name })}
          renderIcon={previewIcon}
          className="bg-surface"
        />
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold tracking-tight text-copy-primary">{name}</h3>
            <LevelBadge level={template.level} />
            <p className="text-sm text-copy-secondary">
              {t(`items.${template.messageKey}.description`)}
            </p>
          </div>
          <section className="flex flex-col gap-2">
            <h4 className="kicker">{t("learnTitle")}</h4>
            <ul className="flex flex-col gap-1.5">
              {TEMPLATE_LEARN_KEYS.map((key) => (
                <li key={key} className="flex gap-2 text-sm text-copy-primary">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-ink" />
                  {t(`items.${template.messageKey}.${key}`)}
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-2">
            <h4 className="kicker">{t("topics")}</h4>
            <ul className="flex flex-wrap gap-1.5">
              {template.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full border border-surface-border px-2.5 py-0.5 text-xs text-copy-secondary"
                >
                  {t(`tags.${tag}`)}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <p className="text-xs text-copy-muted">{t("importHint")}</p>
    </div>
  )
}

function LevelBadge({ level, className }: { level: TemplateLevel; className?: string }) {
  const t = useTranslations("editor.templates.levels")
  const Icon = LEVEL_ICONS[level]
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-copy-secondary",
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {t(level)}
    </span>
  )
}
