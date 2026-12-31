"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

import { AlertTriangle, Loader2, RefreshCw, X } from "lucide-react"
import { useTranslations } from "next-intl"

import { ComponentIcon } from "@/components/editor/component-icon"
import { DesignStatusLine, useDesignChangeText } from "@/components/editor/design-status"
import { useProjectDesigns, type ProjectDesigns } from "@/components/editor/project-designs"
import { SequenceDiagram } from "@/components/editor/sequence-diagram"
import { SpecDownloadButton } from "@/components/editor/spec-download-button"
import { AiModelMenu } from "@/components/shell/ai-model-menu"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useDesignDocument } from "@/hooks/use-project-designs"
import type { LldCanvas } from "@/lib/lld/canvas"
import { flowInvolves } from "@/lib/lld/flows"
import { designExportUrl } from "@/lib/lld/routes"
import {
  LLD_LIMITS,
  type ComponentDesignDoc,
  type DesignField,
  type DesignFlow,
  type DesignInconsistency,
} from "@/lib/lld/schema"
import { technologyName } from "@/lib/technologies"
import { cn } from "@/lib/utils"

// The design view (spec 53): a wide glass panel on the right, over the AI
// sidebar's place (full screen on a phone). Header: icon, name, technology,
// status, Redesign (with an optional instruction), Download (.md), Close.
// Tabs only for what the design type has.

type DesignTab = "overview" | "api" | "data" | "messages" | "rules" | "flows" | "questions"

const TRIGGER_CLASS =
  "h-full flex-none gap-1.5 rounded-lg px-2.5 text-xs font-medium text-copy-muted data-active:bg-surface data-active:text-copy-primary data-active:shadow-card"

function tabsOf(doc: ComponentDesignDoc, hasFlows: boolean): DesignTab[] {
  const tabs: DesignTab[] = ["overview"]
  switch (doc.designType) {
    case "service":
      tabs.push("api", "data")
      if (doc.content.eventsConsumed.length + doc.content.eventsPublished.length > 0) tabs.push("messages")
      break
    case "data":
      tabs.push("data")
      break
    case "messaging":
      tabs.push("messages")
      break
    case "edge":
      tabs.push("rules")
      break
    case "client":
    case "integration":
      tabs.push("api")
      break
  }
  if (hasFlows) tabs.push("flows")
  tabs.push("questions")
  return tabs
}

/** Mounted by the workspace; shows the open component's design, if any. */
export function DesignView({ hidden = false }: { hidden?: boolean }) {
  const designs = useProjectDesigns()
  if (!designs || !designs.openNodeId) return null
  return <OpenDesignView key={designs.openNodeId} designs={designs} nodeId={designs.openNodeId} hidden={hidden} />
}

function OpenDesignView({ designs, nodeId, hidden }: { designs: ProjectDesigns; nodeId: string; hidden: boolean }) {
  const t = useTranslations("designs.view")
  const panelRef = useRef<HTMLElement>(null)
  const status = designs.statusOf(nodeId)
  const summary = status.summary ?? designs.removed.find((item) => item.nodeId === nodeId) ?? null
  const component = designs.canvas?.components.get(nodeId) ?? null
  const { state, retry } = useDesignDocument(designs.projectId, summary?.designId ?? null)
  const doc = state.status === "ready" ? state.value : null
  const { closeDesign } = designs

  // The panel takes the focus when it opens; Escape closes it.
  const returnFocus = useRef<Element | null>(null)
  useEffect(() => {
    returnFocus.current = document.activeElement
    panelRef.current?.focus()
    return () => {
      if (returnFocus.current instanceof HTMLElement && returnFocus.current.isConnected) returnFocus.current.focus()
    }
  }, [])

  const name = component?.name ?? doc?.name ?? ""
  const kind = component?.kind ?? null
  const tech = component?.tech ?? doc?.tech ?? ""

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label={t("label", { name })}
      inert={hidden}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation()
          closeDesign()
        }
      }}
      className={cn(
        "glass-strong nokey absolute z-50 flex flex-col outline-none",
        "inset-0 md:inset-auto md:top-[4.5rem] md:right-3 md:bottom-3 md:w-[min(46rem,calc(100%-1.5rem))] md:rounded-2xl",
        hidden && "invisible",
      )}
    >
      <header className="flex items-start gap-3 border-b border-surface-border px-4 py-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-subtle">
          {kind ? <ComponentIcon kind={kind} tech={tech} className="size-5" /> : null}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-base font-semibold tracking-tight text-copy-primary">{name}</h2>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
            {tech ? <span className="truncate text-xs text-copy-muted">{technologyName(tech)}</span> : null}
            {component ? (
              <DesignStatusLine status={status} />
            ) : (
              <span className="text-xs text-warning">{t("removed")}</span>
            )}
          </div>
        </div>
        {summary ? (
          <SpecDownloadButton
            href={designExportUrl(designs.projectId, summary.designId)}
            fileName={`${name || "design"}.md`}
          />
        ) : null}
        <Button variant="ghost" size="icon-sm" onClick={closeDesign} aria-label={t("close")} title={t("close")}>
          <X />
        </Button>
      </header>

      {component ? <RedesignBar designs={designs} nodeId={nodeId} hasDesign={summary !== null} /> : null}
      {status.state === "stale" ? <StaleNote status={status} /> : null}

      <div className="flex min-h-0 flex-1 flex-col">
        {!summary ? (
          <p className="p-4 text-sm text-copy-muted">{t("notDesigned")}</p>
        ) : state.status === "loading" ? (
          <p role="status" className="flex items-center gap-2 p-4 text-sm text-copy-muted">
            <Loader2 className="size-4 animate-spin" />
            {t("loading")}
          </p>
        ) : state.status === "error" || !doc ? (
          <div role="alert" className="flex flex-col items-start gap-2 p-4">
            <p className="text-sm text-error">{t("loadFailed")}</p>
            <Button variant="outline" size="sm" onClick={retry}>
              {t("retry")}
            </Button>
          </div>
        ) : (
          <DesignTabs doc={doc} designs={designs} />
        )}
      </div>
    </section>
  )
}

function StaleNote({ status }: { status: ReturnType<ProjectDesigns["statusOf"]> }) {
  const t = useTranslations("designs.view")
  const changeText = useDesignChangeText()
  return (
    <div className="mx-4 mt-3 flex gap-2 rounded-xl bg-warning-soft px-3 py-2 text-xs text-copy-secondary">
      <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning" />
      <div className="flex flex-col gap-1">
        <p>{t("staleNote")}</p>
        {status.changes.length > 0 ? (
          <ul className="flex flex-col gap-0.5 pl-3">
            {status.changes.map((change, index) => (
              <li key={index} className="list-disc">
                {changeText(change)}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  )
}

function RedesignBar({ designs, nodeId, hasDesign }: { designs: ProjectDesigns; nodeId: string; hasDesign: boolean }) {
  const t = useTranslations("designs.view")
  const { isDisconnected } = useAiConnection()
  const [isOpen, setIsOpen] = useState(false)
  const [instruction, setInstruction] = useState("")
  const startRef = useRef<HTMLButtonElement>(null)
  const isRunning = designs.run.isRunning
  const isDesigningThis = designs.statusOf(nodeId).state === "designing"

  function start() {
    designs.design({ mode: "all", nodeIds: [nodeId], instruction })
    setIsOpen(false)
    setInstruction("")
  }

  return (
    <div className="flex flex-col gap-2 px-4 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={isRunning}
          aria-expanded={isOpen}
          onClick={() => (isOpen ? start() : setIsOpen(true))}
          ref={startRef}
        >
          {isDesigningThis ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {isDesigningThis ? t("designing") : isOpen ? t("redesignNow") : hasDesign ? t("redesign") : t("design")}
        </Button>
        {isOpen ? (
          <Button variant="ghost" size="sm" onClick={() => setIsOpen(false)}>
            {t("cancel")}
          </Button>
        ) : null}
        {isDisconnected ? null : <AiModelMenu returnFocusRef={startRef} side="bottom" />}
        {isRunning && designs.run.statusText ? (
          <p role="status" className="min-w-0 truncate text-xs text-ai-text">
            {designs.run.statusText}
          </p>
        ) : null}
      </div>
      {isOpen ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="design-instruction" className="text-xs text-copy-secondary">
            {t("instructionLabel")}
          </label>
          <Textarea
            id="design-instruction"
            value={instruction}
            maxLength={LLD_LIMITS.instruction}
            placeholder={t("instructionPlaceholder")}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                start()
              }
            }}
            className="min-h-14 resize-y rounded-xl bg-elevated text-sm"
            autoFocus
          />
          <span className="self-end text-[11px] text-copy-faint tabular-nums">
            {t("counter", { count: instruction.length, max: LLD_LIMITS.instruction })}
          </span>
        </div>
      ) : null}
      {designs.run.error && !isRunning ? (
        <p role="alert" className="text-xs text-error">
          {designs.run.error}
        </p>
      ) : null}
    </div>
  )
}

function DesignTabs({ doc, designs }: { doc: ComponentDesignDoc; designs: ProjectDesigns }) {
  const t = useTranslations("designs.view")
  const flows = (designs.flows ?? []).filter((flow) => flowInvolves(flow, doc.nodeId))
  const stepProblems = stepInconsistencies(flows, doc.nodeId, designs.canvas)
  const problems = [...doc.inconsistencies, ...stepProblems]
  const tabs = tabsOf(doc, flows.length > 0)
  const [tab, setTab] = useState<DesignTab>("overview")

  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value as DesignTab)} className="min-h-0 flex-1 gap-0">
      <div className="scrollbar-thin overflow-x-auto px-4 pt-3">
        <TabsList className="h-9 rounded-xl border border-surface-border bg-subtle/60 p-0.5">
          {tabs.map((id) => (
            <TabsTrigger key={id} value={id} className={TRIGGER_CLASS}>
              {t(`tabs.${id}`)}
              {id === "questions" && problems.length > 0 ? (
                <span className="rounded-full bg-warning-soft px-1.5 text-[10px] font-semibold text-warning tabular-nums">
                  <span className="sr-only">{t("problemCount", { count: problems.length })}</span>
                  <span aria-hidden>{problems.length}</span>
                </span>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <TabsContent value="overview" className="flex flex-col gap-5 p-4">
          <OverviewTab doc={doc} />
        </TabsContent>
        <TabsContent value="api" className="flex flex-col gap-5 p-4">
          <ApiTab doc={doc} canvas={designs.canvas} />
        </TabsContent>
        <TabsContent value="data" className="flex flex-col gap-5 p-4">
          <DataTab doc={doc} canvas={designs.canvas} />
        </TabsContent>
        <TabsContent value="messages" className="flex flex-col gap-5 p-4">
          <MessagesTab doc={doc} canvas={designs.canvas} />
        </TabsContent>
        <TabsContent value="rules" className="flex flex-col gap-5 p-4">
          <RulesTab doc={doc} canvas={designs.canvas} />
        </TabsContent>
        <TabsContent value="flows" className="flex flex-col gap-5 p-4">
          {flows.map((flow) => (
            <SequenceDiagram
              key={flow.key}
              flow={flow}
              canvas={designs.canvas}
              onSelectConnection={designs.pointAtConnection}
            />
          ))}
        </TabsContent>
        <TabsContent value="questions" className="flex flex-col gap-5 p-4">
          <QuestionsTab doc={doc} problems={problems} />
        </TabsContent>
      </div>
    </Tabs>
  )
}

/** Steps of this component's flows with no connection on the canvas. */
function stepInconsistencies(flows: DesignFlow[], nodeId: string, canvas: LldCanvas | null): DesignInconsistency[] {
  const nameOf = (id: string) => canvas?.components.get(id)?.name ?? id
  const out: DesignInconsistency[] = []
  for (const flow of flows) {
    for (const step of flow.steps) {
      if (step.edgeId !== null || (step.from !== nodeId && step.to !== nodeId)) continue
      out.push({ code: "stepNoConnection", values: { flow: flow.name, from: nameOf(step.from), to: nameOf(step.to) } })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Building blocks

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="kicker">{title}</h3>
      {children}
    </section>
  )
}

function Prose({ text }: { text: string }) {
  const t = useTranslations("designs.view")
  return <p className="text-sm leading-relaxed text-copy-secondary">{text.trim() || t("none")}</p>
}

function Bullets({ items, prefix }: { items: readonly string[]; prefix?: string }) {
  const t = useTranslations("designs.view")
  const shown = items.filter((item) => item.trim())
  if (shown.length === 0) return <p className="text-sm text-copy-muted">{t("none")}</p>
  return (
    <ul className="flex flex-col gap-1 pl-4 text-sm text-copy-secondary">
      {shown.map((item, index) => (
        <li key={index} className="list-disc">
          {prefix ? <span className="font-medium text-copy-primary">{prefix} </span> : null}
          {item}
        </li>
      ))}
    </ul>
  )
}

function Mono({ children }: { children: ReactNode }) {
  return <code className="font-mono text-[12px] text-copy-primary">{children}</code>
}

/** A compact table; `mono` columns in Geist Mono. Scrolls sideways on narrow screens. */
function Table({
  label,
  headers,
  rows,
  mono = [],
}: {
  label: string
  headers: string[]
  rows: ReactNode[][]
  mono?: number[]
}) {
  const t = useTranslations("designs.view")
  if (rows.length === 0) return <p className="text-sm text-copy-muted">{t("none")}</p>
  return (
    <div className="scrollbar-thin overflow-x-auto rounded-xl border border-surface-border">
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{label}</caption>
        <thead className="bg-subtle/70 text-copy-muted">
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col" className="px-2.5 py-1.5 font-medium whitespace-nowrap">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-surface-border align-top">
              {row.map((cell, column) => (
                <td
                  key={column}
                  className={cn(
                    "px-2.5 py-1.5 text-copy-secondary",
                    mono.includes(column) && "font-mono text-[12px] whitespace-nowrap text-copy-primary",
                  )}
                >
                  {cell === "" ? "—" : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FieldsTable({ label, fields }: { label: string; fields: readonly DesignField[] }) {
  const t = useTranslations("designs.view.columns")
  return (
    <Table
      label={label}
      headers={[t("field"), t("type"), t("required"), t("notes")]}
      mono={[0, 1]}
      rows={fields.map((field) => [field.name, field.type, field.required ? t("yes") : t("no"), field.notes])}
    />
  )
}

function useNameOf(canvas: LldCanvas | null) {
  return (id: string) => canvas?.components.get(id)?.name ?? id
}

// ---------------------------------------------------------------------------
// Tabs

function OverviewTab({ doc }: { doc: ComponentDesignDoc }) {
  const t = useTranslations("designs.view")
  const s = useTranslations("designs.view.sections")
  return (
    <>
      <Block title={s("summary")}>
        <Prose text={doc.summary} />
      </Block>
      {doc.designType === "service" ? (
        <>
          <Block title={s("responsibilities")}>
            <Bullets items={doc.content.responsibilities} />
          </Block>
          {doc.content.trigger.trim() ? (
            <Block title={s("trigger")}>
              <Prose text={doc.content.trigger} />
            </Block>
          ) : null}
          <Block title={s("scaling")}>
            <Prose text={doc.content.scaling} />
          </Block>
          <Block title={s("failure")}>
            <Prose text={doc.content.failure} />
          </Block>
        </>
      ) : null}
      {doc.designType === "data" ? (
        <Block title={s("retention")}>
          <Prose text={doc.content.retention} />
        </Block>
      ) : null}
      {doc.designType === "messaging" ? (
        <>
          <Block title={s("delivery")}>
            <Prose text={doc.content.delivery} />
          </Block>
          <Block title={s("retries")}>
            <Prose text={doc.content.retries} />
          </Block>
          <Block title={s("deadLetter")}>
            <Prose text={doc.content.deadLetter} />
          </Block>
        </>
      ) : null}
      {doc.designType === "edge" ? (
        <>
          <Block title={s("tls")}>
            <Prose text={doc.content.tls} />
          </Block>
          <Block title={s("healthChecks")}>
            <Bullets items={doc.content.healthChecks} />
          </Block>
        </>
      ) : null}
      {doc.designType === "client" ? (
        <Block title={s("localState")}>
          <Bullets items={doc.content.localState} />
        </Block>
      ) : null}
      {doc.designType === "integration" ? (
        <>
          <Block title={s("authentication")}>
            <Prose text={doc.content.authentication} />
          </Block>
          <Block title={s("limits")}>
            <Bullets items={doc.content.limits} />
          </Block>
          <Block title={s("failureHandling")}>
            <Prose text={doc.content.failureHandling} />
          </Block>
          <Block title={s("secrets")}>
            <Bullets items={doc.content.secrets} />
          </Block>
        </>
      ) : null}
      {doc.assumptions.length > 0 ? (
        <Block title={s("assumptions")}>
          <Bullets items={doc.assumptions} prefix={t("assumed")} />
        </Block>
      ) : null}
    </>
  )
}

function ApiTab({ doc, canvas }: { doc: ComponentDesignDoc; canvas: LldCanvas | null }) {
  const s = useTranslations("designs.view.sections")
  const c = useTranslations("designs.view.columns")
  const nameOf = useNameOf(canvas)
  if (doc.designType === "service") {
    return (
      <>
        <Block title={s("endpoints")}>
          {doc.content.endpoints.length === 0 ? <Bullets items={[]} /> : null}
          {doc.content.endpoints.map((endpoint, index) => (
            <details key={index} className="group rounded-xl border border-surface-border" open={index === 0}>
              <summary className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                <span className="rounded-md bg-brand/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-ink">
                  {endpoint.method}
                </span>
                <Mono>{endpoint.path}</Mono>
                <span className="min-w-0 flex-1 truncate text-xs text-copy-muted">{endpoint.summary}</span>
              </summary>
              <div className="flex flex-col gap-3 border-t border-surface-border px-3 py-3">
                <p className="text-xs text-copy-secondary">
                  <span className="font-medium text-copy-primary">{c("auth")}: </span>
                  {endpoint.auth || "—"}
                </p>
                <FieldsTable label={s("request")} fields={endpoint.request} />
                <FieldsTable label={s("response")} fields={endpoint.response} />
                <Table
                  label={s("statusCodes")}
                  headers={[c("code"), c("meaning")]}
                  mono={[0]}
                  rows={endpoint.statusCodes.map((item) => [String(item.code), item.meaning])}
                />
                {endpoint.errors.length > 0 ? <Bullets items={endpoint.errors} /> : null}
                {endpoint.idempotency.trim() ? (
                  <p className="text-xs text-copy-secondary">
                    <span className="font-medium text-copy-primary">{c("idempotency")}: </span>
                    {endpoint.idempotency}
                  </p>
                ) : null}
              </div>
            </details>
          ))}
        </Block>
        <Block title={s("calls")}>
          <Table
            label={s("calls")}
            headers={[c("target"), c("endpoint"), c("purpose")]}
            mono={[1]}
            rows={doc.content.calls.map((call) => [nameOf(call.target), call.endpoint, call.purpose])}
          />
        </Block>
      </>
    )
  }
  if (doc.designType === "client") {
    return (
      <Block title={s("screens")}>
        <Table
          label={s("screens")}
          headers={[c("screen"), c("purpose"), c("calls")]}
          rows={doc.content.screens.map((screen) => [
            screen.name,
            screen.purpose,
            screen.calls.map((call) => `${nameOf(call.target)}: ${call.endpoint}`).join(" · "),
          ])}
        />
      </Block>
    )
  }
  if (doc.designType === "integration") {
    return (
      <>
        <Block title={s("operations")}>
          <Table
            label={s("operations")}
            headers={[c("operation"), c("purpose"), c("usedBy")]}
            mono={[0]}
            rows={doc.content.operations.map((operation) => [
              operation.name,
              operation.purpose,
              operation.usedBy.map(nameOf).join(", "),
            ])}
          />
        </Block>
        <Block title={s("callbacks")}>
          <Table
            label={s("callbacks")}
            headers={[c("name"), c("target"), c("endpoint"), c("purpose")]}
            mono={[2]}
            rows={doc.content.callbacks.map((callback) => [
              callback.name,
              nameOf(callback.target),
              callback.endpoint,
              callback.purpose,
            ])}
          />
        </Block>
      </>
    )
  }
  return null
}

function DataTab({ doc, canvas }: { doc: ComponentDesignDoc; canvas: LldCanvas | null }) {
  const s = useTranslations("designs.view.sections")
  const c = useTranslations("designs.view.columns")
  const nameOf = useNameOf(canvas)
  if (doc.designType === "service") {
    return (
      <Block title={s("dataAccess")}>
        <Table
          label={s("dataAccess")}
          headers={[c("store"), c("entity"), c("mode"), c("pattern")]}
          mono={[1]}
          rows={doc.content.dataAccess.map((access) => [
            nameOf(access.store),
            access.entity,
            c(`modes.${access.mode}`),
            access.pattern,
          ])}
        />
      </Block>
    )
  }
  if (doc.designType !== "data") return null
  const { entities, accessPatterns, cacheKeys, storagePaths } = doc.content
  return (
    <>
      {entities.length > 0 ? (
        <Block title={s("entities")}>
          {entities.map((entity) => (
            <div key={entity.name} className="flex flex-col gap-2 rounded-xl border border-surface-border p-3">
              <h4 className="font-mono text-sm font-semibold text-copy-primary">{entity.name}</h4>
              <FieldsTable label={entity.name} fields={entity.fields} />
              <p className="text-xs text-copy-secondary">
                <span className="font-medium text-copy-primary">{c("primaryKey")}: </span>
                <Mono>{entity.primaryKey.join(", ") || "—"}</Mono>
              </p>
              {entity.indexes.length > 0 ? (
                <Table
                  label={s("indexes")}
                  headers={[c("index"), c("fields"), c("unique")]}
                  mono={[0, 1]}
                  rows={entity.indexes.map((index) => [
                    index.name,
                    index.fields.join(", "),
                    index.unique ? c("yes") : c("no"),
                  ])}
                />
              ) : null}
              {entity.relations.length > 0 ? (
                <Table
                  label={s("relations")}
                  headers={[c("field"), c("references")]}
                  mono={[0, 1]}
                  rows={entity.relations.map((relation) => [relation.field, relation.references])}
                />
              ) : null}
              {entity.notes.trim() ? <p className="text-xs text-copy-muted">{entity.notes}</p> : null}
            </div>
          ))}
        </Block>
      ) : null}
      {cacheKeys.length > 0 ? (
        <Block title={s("cacheKeys")}>
          <Table
            label={s("cacheKeys")}
            headers={[c("pattern"), c("value"), c("ttl"), c("invalidation")]}
            mono={[0]}
            rows={cacheKeys.map((key) => [key.pattern, key.value, key.ttl, key.invalidation])}
          />
        </Block>
      ) : null}
      {storagePaths.length > 0 ? (
        <Block title={s("storagePaths")}>
          <Table
            label={s("storagePaths")}
            headers={[c("pattern"), c("contents")]}
            mono={[0]}
            rows={storagePaths.map((path) => [path.pattern, path.contents])}
          />
        </Block>
      ) : null}
      <Block title={s("accessPatterns")}>
        <Table
          label={s("accessPatterns")}
          headers={[c("who"), c("query"), c("frequency")]}
          rows={accessPatterns.map((pattern) => [nameOf(pattern.who), pattern.query, pattern.frequency])}
        />
      </Block>
    </>
  )
}

function MessagesTab({ doc, canvas }: { doc: ComponentDesignDoc; canvas: LldCanvas | null }) {
  const s = useTranslations("designs.view.sections")
  const c = useTranslations("designs.view.columns")
  const nameOf = useNameOf(canvas)
  if (doc.designType === "service") {
    return (
      <>
        <Block title={s("eventsPublished")}>
          <Table
            label={s("eventsPublished")}
            headers={[c("event"), c("topic"), c("when")]}
            mono={[0]}
            rows={doc.content.eventsPublished.map((event) => [event.event, nameOf(event.topic), event.when])}
          />
        </Block>
        <Block title={s("eventsConsumed")}>
          <Table
            label={s("eventsConsumed")}
            headers={[c("event"), c("topic"), c("handling")]}
            mono={[0]}
            rows={doc.content.eventsConsumed.map((event) => [event.event, nameOf(event.topic), event.handling])}
          />
        </Block>
      </>
    )
  }
  if (doc.designType !== "messaging") return null
  return (
    <Block title={s("messages")}>
      {doc.content.messages.length === 0 ? <Bullets items={[]} /> : null}
      {doc.content.messages.map((message) => (
        <div key={message.name} className="flex flex-col gap-2 rounded-xl border border-surface-border p-3">
          <h4 className="font-mono text-sm font-semibold text-copy-primary">{message.name}</h4>
          <FieldsTable label={message.name} fields={message.fields} />
          <p className="text-xs text-copy-secondary">
            <span className="font-medium text-copy-primary">{c("producers")}: </span>
            {message.producers.map(nameOf).join(", ") || "—"}
            <span className="mx-2 text-copy-faint">·</span>
            <span className="font-medium text-copy-primary">{c("consumers")}: </span>
            {message.consumers.map(nameOf).join(", ") || "—"}
          </p>
          {message.orderingKey.trim() ? (
            <p className="text-xs text-copy-secondary">
              <span className="font-medium text-copy-primary">{c("orderingKey")}: </span>
              <Mono>{message.orderingKey}</Mono>
            </p>
          ) : null}
        </div>
      ))}
    </Block>
  )
}

function RulesTab({ doc, canvas }: { doc: ComponentDesignDoc; canvas: LldCanvas | null }) {
  const s = useTranslations("designs.view.sections")
  const c = useTranslations("designs.view.columns")
  const nameOf = useNameOf(canvas)
  if (doc.designType !== "edge") return null
  return (
    <>
      <Block title={s("routes")}>
        <Table
          label={s("routes")}
          headers={[c("match"), c("target"), c("notes")]}
          mono={[0]}
          rows={doc.content.routes.map((route) => [route.match, nameOf(route.target), route.notes])}
        />
      </Block>
      <Block title={s("caching")}>
        <Bullets items={doc.content.caching} />
      </Block>
      <Block title={s("limits")}>
        <Bullets items={doc.content.limits} />
      </Block>
    </>
  )
}

function QuestionsTab({ doc, problems }: { doc: ComponentDesignDoc; problems: DesignInconsistency[] }) {
  const s = useTranslations("designs.view.sections")
  const tProblem = useTranslations("designs.inconsistencies")
  return (
    <>
      {problems.length > 0 ? (
        <Block title={s("inconsistencies")}>
          <ul className="flex flex-col gap-1.5">
            {problems.map((problem, index) => (
              <li key={index} className="flex gap-2 rounded-xl bg-warning-soft px-3 py-2 text-xs text-copy-secondary">
                <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning" />
                <span>{tProblem(problem.code, problemValues(problem))}</span>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      <Block title={s("openQuestions")}>
        <Bullets items={doc.openQuestions} />
      </Block>
    </>
  )
}

const PROBLEM_KEYS = ["ref", "target", "endpoint", "store", "entity", "topic", "event", "field", "type", "flow", "from", "to"] as const

/** Every placeholder an inconsistency message may use, empty when absent. */
function problemValues(problem: DesignInconsistency): Record<(typeof PROBLEM_KEYS)[number], string> {
  const out = {} as Record<(typeof PROBLEM_KEYS)[number], string>
  for (const key of PROBLEM_KEYS) out[key] = problem.values[key] ?? ""
  return out
}
