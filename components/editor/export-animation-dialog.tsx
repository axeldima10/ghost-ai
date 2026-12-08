"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"

import { Clapperboard, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"

import { EditorDialog, dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { useFlowNames } from "@/components/editor/play-mode"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/hooks/use-theme"
import type { CanvasFlow } from "@/lib/canvas-flows"
import {
  MAX_VIDEO_SECONDS,
  VIDEO_FORMATS,
  VIDEO_SIZES,
  VIDEO_SPEEDS,
  type VideoFormat,
  type VideoSize,
  type VideoSpeed,
} from "@/lib/flow-video"
import {
  buildVideoScene,
  downloadBlob,
  pickH264Codec,
  runVideoExport,
  VideoCancelledError,
  videoFileName,
  type FlowCaptureSource,
  type VideoTheme,
} from "@/lib/flow-video-capture"
import { cn } from "@/lib/utils"
import type { CanvasNode } from "@/types/canvas"

const VIDEO_THEMES: readonly VideoTheme[] = ["light", "dark"]

/** What the export is doing. */
type ExportState =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "encoding"; fraction: number }
  | { kind: "failed" }

/** H.264 support per MP4 size, once checked (null while checking). */
type Mp4Support = Record<VideoSize["id"], string | null> | null

const optionClass =
  "flex h-9 flex-1 items-center justify-center rounded-lg px-2 text-sm font-medium text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-elevated aria-pressed:text-copy-primary aria-pressed:shadow-card"

interface ExportAnimationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectName: string
  /** The flows to choose from (the canvas's, or play mode's copy). */
  flows: CanvasFlow[]
  /** The nodes the flows come from, for the names shown. */
  nodes: CanvasNode[]
  /** The flow picked first (the one being played). */
  initialFlowId?: string | null
  /** Reads the rendered canvas when the export starts. */
  capture: () => FlowCaptureSource | null
}

/**
 * "Export animation" (spec 47): one flow as an MP4 or a GIF, made in the
 * browser and downloaded; nothing is uploaded. Options: flow, format, size,
 * theme, speed, caption. MP4 is offered only where the browser can encode
 * H.264; the export can be cancelled while it runs.
 */
export function ExportAnimationDialog({
  open,
  onOpenChange,
  projectName,
  flows,
  nodes,
  initialFlowId,
  capture,
}: ExportAnimationDialogProps) {
  const t = useTranslations("exportAnimation")
  const tPlay = useTranslations("play")
  const tCommon = useTranslations("common")
  const names = useFlowNames(nodes)
  const { resolved } = useTheme()
  const ids = useId()

  const [flowId, setFlowId] = useState<string | null>(null)
  const [format, setFormat] = useState<VideoFormat>("mp4")
  const [sizeId, setSizeId] = useState<VideoSize["id"]>("720")
  const [theme, setTheme] = useState<VideoTheme | null>(null)
  const [speed, setSpeed] = useState<VideoSpeed>(1)
  const [caption, setCaption] = useState(true)
  const [state, setState] = useState<ExportState>({ kind: "idle" })
  const [mp4Support, setMp4Support] = useState<Mp4Support>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Each opening starts from the played flow (or the first) and the current theme.
  const [seenOpen, setSeenOpen] = useState(open)
  if (open !== seenOpen) {
    setSeenOpen(open)
    if (open) {
      setFlowId(initialFlowId ?? null)
      setTheme(null)
      setState({ kind: "idle" })
    }
  }

  useEffect(() => {
    if (!open || mp4Support) return
    let cancelled = false
    void Promise.all(
      VIDEO_SIZES.mp4.map(async (size) => [size.id, await pickH264Codec(size.width, size.height)] as const),
    ).then((entries) => {
      if (!cancelled) setMp4Support(Object.fromEntries(entries) as Record<VideoSize["id"], string | null>)
    })
    return () => {
      cancelled = true
    }
  }, [open, mp4Support])

  const mp4Available = mp4Support !== null && VIDEO_SIZES.mp4.some((size) => mp4Support[size.id])
  // Without H.264, GIF is the only choice.
  const activeFormat: VideoFormat = mp4Support !== null && !mp4Available ? "gif" : format
  const sizes = VIDEO_SIZES[activeFormat]
  const size =
    sizes.find((option) => option.id === sizeId && (activeFormat !== "mp4" || mp4Support?.[option.id])) ??
    sizes.find((option) => activeFormat !== "mp4" || mp4Support?.[option.id]) ??
    sizes[0]
  const flow = flows.find((option) => option.id === flowId) ?? flows[0] ?? null
  const activeTheme = theme ?? resolved
  const isBusy = state.kind === "preparing" || state.kind === "encoding"
  const canExport =
    flow !== null && !isBusy && (activeFormat === "gif" || Boolean(mp4Support?.[size.id]))

  function cancel() {
    abortRef.current?.abort()
    abortRef.current = null
    setState({ kind: "idle" })
  }

  function handleOpenChange(next: boolean) {
    if (!next && isBusy) cancel()
    onOpenChange(next)
  }

  async function handleExport() {
    if (!flow || !canExport) return
    const source = capture()
    if (!source) {
      setState({ kind: "failed" })
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setState({ kind: "preparing" })
    const flowName = names.flowName(flow)
    const total = flow.steps.length
    try {
      const scene = await buildVideoScene(
        source,
        {
          flow,
          format: activeFormat,
          size,
          theme: activeTheme,
          speed,
          caption,
          texts: {
            title: t("titleCard", { project: projectName, flow: flowName }),
            captions: flow.steps.map((step) => ({
              kicker: tPlay("caption.step", { number: step.number, total }),
              route: tPlay("caption.route", {
                source: names.componentName(step.source),
                target: names.componentName(step.target),
              }),
              action: step.action,
              details: names.stepDetails(step),
            })),
            final: (cut) => ({
              heading: t("finalHeading", { flow: flowName, count: total - cut }),
              lines: [
                ...(cut > 0
                  ? [t("cut", { seconds: MAX_VIDEO_SECONDS[activeFormat], count: cut })]
                  : []),
                ...(flow.remaining > 0 ? [tPlay("caption.more", { count: flow.remaining })] : []),
              ],
            }),
          },
        },
        activeFormat === "mp4" ? (mp4Support?.[size.id] ?? null) : null,
      )
      if (controller.signal.aborted) return
      setState({ kind: "encoding", fraction: 0 })
      const blob = await runVideoExport(scene, {
        signal: controller.signal,
        onProgress: (fraction) => {
          if (!controller.signal.aborted) setState({ kind: "encoding", fraction })
        },
      })
      if (controller.signal.aborted) return
      downloadBlob(blob, videoFileName(projectName, flowName, activeFormat))
      abortRef.current = null
      setState({ kind: "idle" })
      onOpenChange(false)
    } catch (error) {
      if (error instanceof VideoCancelledError || controller.signal.aborted) return
      console.error("Animated export failed", error)
      abortRef.current = null
      setState({ kind: "failed" })
    }
  }

  // Stop an export still running if the dialog goes away.
  useEffect(() => () => abortRef.current?.abort(), [])

  const percent = state.kind === "encoding" ? Math.round(state.fraction * 100) : 0

  return (
    <EditorDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("title")}
      description={t("description")}
      contentClassName="sm:max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={() => (isBusy ? cancel() : handleOpenChange(false))}>
            {tCommon("cancel")}
          </Button>
          <Button
            className={dialogPrimaryAction}
            disabled={!canExport}
            onClick={() => void handleExport()}
          >
            {isBusy ? <Loader2 className="animate-spin" /> : <Clapperboard />}
            {t("export", { format: t(`formats.${activeFormat}`) })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {flows.length === 0 ? (
          <p className="rounded-xl bg-subtle px-3 py-2 text-sm text-copy-secondary">{t("errors.noFlow")}</p>
        ) : (
          <>
            {flows.length > 1 ? (
              <div className="flex flex-col gap-2">
                <label htmlFor={`${ids}-flow`} className="kicker">
                  {t("flow")}
                </label>
                <select
                  id={`${ids}-flow`}
                  value={flow?.id ?? ""}
                  disabled={isBusy}
                  onChange={(event) => setFlowId(event.target.value)}
                  className="h-9 rounded-xl border border-surface-border bg-surface px-3 text-sm text-copy-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {flows.map((option) => (
                    <option key={option.id} value={option.id}>
                      {names.flowName(option)}
                    </option>
                  ))}
                </select>
              </div>
            ) : flow ? (
              <p className="text-sm text-copy-secondary">
                {t("onlyFlow", { flow: names.flowName(flow), count: flow.steps.length })}
              </p>
            ) : null}

            <OptionGroup id={`${ids}-format`} label={t("format")}>
              {VIDEO_FORMATS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={activeFormat === option}
                  disabled={isBusy || (option === "mp4" && !mp4Available)}
                  onClick={() => setFormat(option)}
                  className={optionClass}
                >
                  {t(`formats.${option}`)}
                </button>
              ))}
            </OptionGroup>
            {mp4Support !== null && !mp4Available ? (
              <p className="-mt-2 text-xs text-copy-muted">{t("mp4Unavailable")}</p>
            ) : null}

            <OptionGroup id={`${ids}-size`} label={t("size")}>
              {sizes.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={size.id === option.id}
                  disabled={isBusy || (activeFormat === "mp4" && !mp4Support?.[option.id])}
                  onClick={() => setSizeId(option.id)}
                  className={cn(optionClass, "tabular")}
                >
                  {t("sizeOption", { width: option.width, height: option.height })}
                </button>
              ))}
            </OptionGroup>

            <div className="grid grid-cols-2 gap-4">
              <OptionGroup id={`${ids}-theme`} label={t("theme")}>
                {VIDEO_THEMES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={activeTheme === option}
                    disabled={isBusy}
                    onClick={() => setTheme(option)}
                    className={optionClass}
                  >
                    {t(`themes.${option}`)}
                  </button>
                ))}
              </OptionGroup>
              <OptionGroup id={`${ids}-speed`} label={t("speed")}>
                {VIDEO_SPEEDS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={speed === option}
                    disabled={isBusy}
                    onClick={() => setSpeed(option)}
                    className={cn(optionClass, "tabular")}
                  >
                    {tPlay("controls.speedOption", { speed: option })}
                  </button>
                ))}
              </OptionGroup>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-copy-secondary">
              <input
                type="checkbox"
                checked={caption}
                disabled={isBusy}
                onChange={(event) => setCaption(event.target.checked)}
                className="size-4 rounded accent-(--accent-primary)"
              />
              {t("caption")}
            </label>
            <p className="text-xs text-copy-muted">{t("local")}</p>
          </>
        )}

        {isBusy ? (
          <div className="flex flex-col gap-2">
            <div
              role="progressbar"
              aria-label={t("progressLabel")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-1.5 overflow-hidden rounded-full bg-subtle"
            >
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-(--duration-base)"
                style={{ width: `${state.kind === "preparing" ? 4 : Math.max(percent, 4)}%` }}
              />
            </div>
            <p aria-live="polite" className="tabular text-xs text-copy-muted">
              {state.kind === "preparing"
                ? t("preparing")
                : t("progress", { format: t(`formats.${activeFormat}`), percent })}
            </p>
          </div>
        ) : null}

        {state.kind === "failed" ? (
          <p role="alert" className="rounded-xl bg-error-soft px-3 py-2 text-sm text-error">
            {t("errors.failed")}
          </p>
        ) : null}
      </div>
    </EditorDialog>
  )
}

function OptionGroup({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={id} className="kicker">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={id}
        className="flex rounded-xl border border-surface-border bg-subtle/60 p-0.5"
      >
        {children}
      </div>
    </div>
  )
}
