"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Clapperboard, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  EditorDialog,
  dialogPrimaryAction,
} from "@/components/editor/editor-dialog";
import {
  OptionGroup,
  OptionNote,
  PresetPicker,
} from "@/components/editor/export-video-options";
import { ExportVideoPreview } from "@/components/editor/export-video-preview";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/use-theme";
import {
  useEncoderSupport,
  useVideoIcons,
  useVideoPlan,
} from "@/hooks/use-video-plan";
import { useVideoStories, type VideoSource } from "@/hooks/use-video-stories";
import type { CanvasFlow } from "@/lib/canvas-flows";
import { VIDEO_FPS, VIDEO_SIZES } from "@/lib/flow-video";
import {
  buildVideoScene,
  pickH264Codec,
  runVideoExport,
  type FlowCaptureSource,
} from "@/lib/flow-video-capture";
import { storyTimeline } from "@/lib/story";
import { VideoCancelledError } from "@/lib/video/encode";
import { exportVideo, type ExportRun } from "@/lib/video/export";
import { downloadBlob, videoFileName } from "@/lib/video/files";
import {
  estimatedExportSeconds,
  formatVideoTime,
  GIF_FRAME_RATE,
  isHeavyExport,
  MAX_VIDEO_SECONDS,
  MP4_FRAME_RATES,
  platformsTooShortFor,
  supportedSize,
  VIDEO_FORMATS,
  VIDEO_PRESETS,
  VIDEO_SPEEDS,
  type Mp4FrameRate,
  type OutputSize,
  type VideoFormat,
  type VideoPresetId,
  type VideoSpeed,
} from "@/lib/video/formats";
import { VIDEO_THEMES, type VideoTheme } from "@/lib/video/types";
import type { CanvasEdge, CanvasNode } from "@/types/canvas";

/** What the export is doing. */
type ExportState =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "encoding"; fraction: number; secondsLeft: number | null }
  | { kind: "failed" };

/** The vector videos of spec 49, or the 47c ones (kept for one release). */
const VIDEO_LOOKS = ["new", "classic"] as const;
type VideoLook = (typeof VIDEO_LOOKS)[number];

interface ExportAnimationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  /** The request paths of the canvas (the canvas's, or play mode's copy). */
  flows: CanvasFlow[];
  /** The nodes and edges they come from, for the lessons and the names shown. */
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  /** The story, lesson or path picked first (what is being played). */
  initialSourceId?: string | null;
  /** Reads the rendered canvas when a classic export starts. */
  capture: () => FlowCaptureSource | null;
}

/**
 * "Export animation" (specs 47, 47c, 49): a story, a lesson or a request
 * path as an MP4 or a GIF, in the format of the place it is made for, with
 * a live preview. Made in the browser and downloaded; nothing is uploaded.
 */
export function ExportAnimationDialog({
  open,
  onOpenChange,
  projectName,
  flows,
  nodes,
  edges,
  initialSourceId,
  capture,
}: ExportAnimationDialogProps) {
  const t = useTranslations("exportAnimation");
  const tPlay = useTranslations("play");
  const tCommon = useTranslations("common");
  const stories = useVideoStories({ flows, nodes, edges, projectName });
  const { resolved } = useTheme();
  const ids = useId();

  const [sourceId, setSourceId] = useState<string | null>(null);
  const [preset, setPreset] = useState<VideoPresetId>("wide");
  const [format, setFormat] = useState<VideoFormat>("mp4");
  const [sizeId, setSizeId] = useState("1080");
  const [frameRate, setFrameRate] = useState<Mp4FrameRate>(60);
  const [theme, setTheme] = useState<VideoTheme | null>(null);
  const [speed, setSpeed] = useState<VideoSpeed>(1);
  const [caption, setCaption] = useState(true);
  const [look, setLook] = useState<VideoLook>("new");
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  const abortRef = useRef<AbortController | null>(null);

  // Each opening starts from the played flow (or the first) and the current theme.
  const [seenOpen, setSeenOpen] = useState(open);
  if (open !== seenOpen) {
    setSeenOpen(open);
    if (open) {
      setSourceId(initialSourceId ?? null);
      setTheme(null);
      setState({ kind: "idle" });
    }
  }

  const { sources } = stories;
  const source =
    sources.find((option) => option.id === sourceId) ?? sources[0] ?? null;
  const isClassic = look === "classic";
  const activePreset = VIDEO_PRESETS[isClassic ? "wide" : preset];
  const fps = isClassic ? VIDEO_FPS.mp4 : frameRate;
  const support = useEncoderSupport(activePreset.id, fps, open);

  // What the choices come down to, given what the browser can encode.
  const mp4Sizes: readonly OutputSize[] = isClassic
    ? VIDEO_SIZES.mp4
    : activePreset.mp4;
  const bestSize = supportedSize(mp4Sizes, sizeId, (option) =>
    Boolean(support?.[option.id]?.length),
  );
  const hasMp4 = support === null || bestSize !== null;
  const activeFormat: VideoFormat =
    activePreset.gif && (format === "gif" || !hasMp4) ? "gif" : "mp4";
  const wantedSize =
    mp4Sizes.find((option) => option.id === sizeId) ?? mp4Sizes[0];
  const size =
    activeFormat === "gif" && activePreset.gif
      ? activePreset.gif
      : (bestSize ?? wantedSize);
  const activeTheme: VideoTheme =
    isClassic && theme === "sketch" ? resolved : (theme ?? resolved);
  const outputFps = activeFormat === "gif" ? GIF_FRAME_RATE : fps;

  const { plan, isLoading, hasFailed } = useVideoPlan(
    {
      stories,
      source,
      nodes,
      edges,
      preset: activePreset.id,
      format: activeFormat,
      theme: activeTheme,
      speed,
      caption,
    },
    open && !isClassic,
  );
  const loadIcons = useVideoIcons();

  const isBusy = state.kind === "preparing" || state.kind === "encoding";
  const canExport =
    source !== null &&
    !isBusy &&
    (activeFormat === "gif" || Boolean(support && bestSize)) &&
    (isClassic || (plan !== null && !isLoading));

  const seconds = source
    ? storyTimeline(
        stories.storyOf(source, { format: activeFormat, caption }).story,
        speed,
        MAX_VIDEO_SECONDS[activeFormat],
      ).total
    : 0;
  const estimate = estimatedExportSeconds(
    size,
    outputFps,
    seconds,
    activeFormat,
  );
  const tooShort = platformsTooShortFor(activePreset, seconds);
  const pixels = ({ width, height }: { width: number; height: number }) =>
    t("sizeOption", { width, height });

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setState({ kind: "idle" });
  }

  function handleOpenChange(next: boolean) {
    if (!next && isBusy) cancel();
    onOpenChange(next);
  }

  function optionLabel(option: VideoSource): string {
    const name = stories.nameOf(option);
    return option.kind === "story"
      ? t("storyOption", { name, count: option.flows.length })
      : name;
  }

  async function makeFile(
    from: VideoSource,
    run: ExportRun,
  ): Promise<Blob | null> {
    if (!isClassic) {
      if (!plan) return null;
      const icons = await loadIcons(plan, size);
      return exportVideo(
        {
          ...plan,
          size,
          fps: outputFps,
          encoders: support?.[size.id] ?? [],
          icons,
        },
        run,
      );
    }
    const capturing = capture();
    const classicSize = VIDEO_SIZES[activeFormat].find(
      (option) => option.id === size.id,
    );
    if (!capturing || !classicSize || activeTheme === "sketch") return null;
    const { story, texts } = stories.storyOf(from, {
      format: activeFormat,
      caption,
    });
    const codec =
      activeFormat === "mp4"
        ? await pickH264Codec(classicSize.width, classicSize.height)
        : null;
    const scene = await buildVideoScene(
      capturing,
      {
        story,
        texts,
        format: activeFormat,
        size: classicSize,
        theme: activeTheme,
        speed,
      },
      codec,
    );
    return runVideoExport(scene, run);
  }

  async function handleExport() {
    if (!source || !canExport) return;
    const controller = new AbortController();
    const { signal } = controller;
    abortRef.current = controller;
    setState({ kind: "preparing" });
    let startedAt: number | null = null;
    try {
      const blob = await makeFile(source, {
        signal,
        onProgress: (fraction) => {
          if (signal.aborted) return;
          const now = performance.now();
          startedAt ??= now;
          const elapsed = (now - startedAt) / 1000;
          setState({
            kind: "encoding",
            fraction,
            // The first frames say little about the pace.
            secondsLeft:
              fraction > 0.02 && elapsed > 1
                ? (elapsed / fraction) * (1 - fraction)
                : null,
          });
        },
      });
      if (signal.aborted) return;
      if (!blob) throw new Error("Nothing to draw");
      downloadBlob(
        blob,
        videoFileName(projectName, stories.nameOf(source), activeFormat),
      );
      abortRef.current = null;
      setState({ kind: "idle" });
      onOpenChange(false);
    } catch (error) {
      if (error instanceof VideoCancelledError || signal.aborted) return;
      console.error("Animated export failed", error);
      abortRef.current = null;
      setState({ kind: "failed" });
    }
  }

  // Stop an export still running if the dialog goes away.
  useEffect(() => () => abortRef.current?.abort(), []);

  const percent =
    state.kind === "encoding" ? Math.round(state.fraction * 100) : 0;

  return (
    <EditorDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("title")}
      description={t("description")}
      contentClassName="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg lg:max-w-5xl"
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => (isBusy ? cancel() : handleOpenChange(false))}
          >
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
        {source === null ? (
          <p className="rounded-xl bg-subtle px-3 py-2 text-sm text-copy-secondary">
            {t("errors.noFlow")}
          </p>
        ) : (
          <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              {sources.length > 1 ? (
                <div className="flex flex-col gap-2">
                  <label htmlFor={`${ids}-source`} className="kicker">
                    {t("content")}
                  </label>
                  <select
                    id={`${ids}-source`}
                    value={source.id}
                    disabled={isBusy}
                    onChange={(event) => setSourceId(event.target.value)}
                    className="h-9 rounded-xl border border-surface-border bg-surface px-3 text-sm text-copy-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {(["story", "lesson", "path"] as const).map((kind) => {
                      const group = sources.filter(
                        (option) => option.kind === kind,
                      );
                      return group.length > 0 ? (
                        <optgroup key={kind} label={t(`groups.${kind}`)}>
                          {group.map((option) => (
                            <option key={option.id} value={option.id}>
                              {optionLabel(option)}
                            </option>
                          ))}
                        </optgroup>
                      ) : null;
                    })}
                  </select>
                </div>
              ) : (
                <p className="text-sm text-copy-secondary">
                  {optionLabel(source)}
                </p>
              )}

              {isClassic ? null : (
                <PresetPicker
                  id={`${ids}-preset`}
                  value={preset}
                  disabled={isBusy}
                  onChange={setPreset}
                />
              )}

              <div className="grid grid-cols-2 gap-4">
                <OptionGroup
                  id={`${ids}-format`}
                  label={t("format")}
                  value={activeFormat}
                  disabled={isBusy}
                  onChange={setFormat}
                  options={VIDEO_FORMATS.map((option) => ({
                    value: option,
                    label: t(`formats.${option}`),
                    disabled: option === "mp4" ? !hasMp4 : !activePreset.gif,
                  }))}
                />
                {activeFormat === "mp4" && !isClassic ? (
                  <OptionGroup
                    id={`${ids}-fps`}
                    label={t("frameRate")}
                    value={frameRate}
                    disabled={isBusy}
                    onChange={setFrameRate}
                    options={MP4_FRAME_RATES.map((option) => ({
                      value: option,
                      label: t("frameRateOption", { fps: option }),
                    }))}
                  />
                ) : null}
              </div>
              {hasMp4 ? null : <OptionNote>{t("mp4Unavailable")}</OptionNote>}
              {activePreset.gif ? null : (
                <OptionNote>{t("gifOnly")}</OptionNote>
              )}

              {activeFormat === "gif" ? (
                <OptionNote>
                  {t("gifWhy", { width: size.width, height: size.height })}
                </OptionNote>
              ) : (
                <>
                  <OptionGroup
                    id={`${ids}-size`}
                    label={t("size")}
                    value={size.id}
                    disabled={isBusy}
                    onChange={setSizeId}
                    grid
                    options={mp4Sizes.map((option) => ({
                      value: option.id,
                      label:
                        option.id === "2160"
                          ? t("sizeOption4k", {
                              width: option.width,
                              height: option.height,
                            })
                          : pixels(option),
                    }))}
                  />
                  {support && bestSize && bestSize.id !== wantedSize.id ? (
                    <OptionNote tone="warning">
                      {t("sizeFallback", {
                        wanted: pixels(wantedSize),
                        best: pixels(bestSize),
                      })}
                    </OptionNote>
                  ) : null}
                </>
              )}

              <OptionGroup
                id={`${ids}-theme`}
                label={t("theme")}
                value={activeTheme}
                disabled={isBusy}
                onChange={setTheme}
                options={VIDEO_THEMES.filter(
                  (option) => !isClassic || option !== "sketch",
                ).map((option) => ({
                  value: option,
                  label: t(`themes.${option}`),
                }))}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <OptionGroup
                  id={`${ids}-speed`}
                  label={t("speed")}
                  value={speed}
                  disabled={isBusy}
                  onChange={setSpeed}
                  options={VIDEO_SPEEDS.map((option) => ({
                    value: option,
                    label: tPlay("controls.speedOption", { speed: option }),
                  }))}
                />
                <OptionGroup
                  id={`${ids}-look`}
                  label={t("look")}
                  value={look}
                  disabled={isBusy}
                  onChange={setLook}
                  options={VIDEO_LOOKS.map((option) => ({
                    value: option,
                    label: t(`looks.${option}`),
                  }))}
                />
              </div>
              {isClassic ? <OptionNote>{t("classicNote")}</OptionNote> : null}

              {source.kind !== "lesson" ? (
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
              ) : null}
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex min-h-40 flex-1 items-center justify-center">
                {isClassic || hasFailed || !plan ? (
                  <p
                    aria-live="polite"
                    className="flex items-center gap-2 text-sm text-copy-muted"
                  >
                    {isClassic ? (
                      t("preview.none")
                    ) : hasFailed ? (
                      t("preview.failed")
                    ) : (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        {t("preview.loading")}
                      </>
                    )}
                  </p>
                ) : (
                  <PlannedPreview
                    plan={plan}
                    loadIcons={loadIcons}
                    isPaused={isBusy}
                  />
                )}
              </div>
              <p className="tabular text-sm text-copy-secondary">
                {[
                  pixels(size),
                  t("length", { time: formatVideoTime(seconds) }),
                  t("estimate", { time: formatVideoTime(estimate) }),
                ].join(" · ")}
              </p>
              {tooShort.map((limit) => (
                <OptionNote key={limit.name} tone="warning">
                  {t("platformLimit", {
                    platform: limit.name,
                    limit: formatVideoTime(limit.seconds),
                    time: formatVideoTime(seconds),
                  })}
                </OptionNote>
              ))}
              {activeFormat === "mp4" && isHeavyExport(size, seconds) ? (
                <OptionNote tone="warning">{t("memory")}</OptionNote>
              ) : null}
              <OptionNote>{t("local")}</OptionNote>
            </div>
          </div>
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
                style={{ width: `${Math.max(percent, 4)}%` }}
              />
            </div>
            <p className="tabular text-xs text-copy-muted">
              {state.kind === "encoding"
                ? [
                    t("progress", {
                      format: t(`formats.${activeFormat}`),
                      percent,
                    }),
                    ...(state.secondsLeft === null
                      ? []
                      : [
                          t("timeLeft", {
                            time: formatVideoTime(state.secondsLeft),
                          }),
                        ]),
                  ].join(" · ")
                : t("preparing")}
            </p>
          </div>
        ) : null}

        {state.kind === "failed" ? (
          <p
            role="alert"
            className="rounded-xl bg-error-soft px-3 py-2 text-sm text-error"
          >
            {t("errors.failed")}
          </p>
        ) : null}
      </div>
    </EditorDialog>
  );
}

/** A preview per plan: a new one starts again on its first step. */
function PlannedPreview(props: React.ComponentProps<typeof ExportVideoPreview>) {
  const [seen, setSeen] = useState({ plan: props.plan, number: 0 });
  if (seen.plan !== props.plan) {
    setSeen({ plan: props.plan, number: seen.number + 1 });
  }
  return <ExportVideoPreview key={seen.number} {...props} />;
}
