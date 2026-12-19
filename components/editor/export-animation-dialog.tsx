"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Clapperboard, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  EditorDialog,
  dialogPrimaryAction,
} from "@/components/editor/editor-dialog";
import { useFlowNames } from "@/components/editor/play-mode";
import { Button } from "@/components/ui/button";
import { lessonTextsOf, type Translate } from "@/hooks/use-lesson-mode";
import { useTheme } from "@/hooks/use-theme";
import type { CanvasFlow } from "@/lib/canvas-flows";
import {
  MAX_VIDEO_SECONDS,
  VIDEO_FORMATS,
  VIDEO_SIZES,
  VIDEO_SPEEDS,
  type VideoFormat,
  type VideoSize,
  type VideoSpeed,
} from "@/lib/flow-video";
import {
  buildVideoScene,
  downloadBlob,
  pickH264Codec,
  runVideoExport,
  VideoCancelledError,
  videoFileName,
  type FlowCaptureSource,
  type StepTexts,
  type StoryVideoTexts,
  type VideoTheme,
} from "@/lib/flow-video-capture";
import { findLessons, type ResolvedLesson } from "@/lib/lessons";
import {
  exportSources,
  lessonReadMs,
  storyFromFlows,
  storyFromLesson,
  wordCount,
  type ExportSource,
  type Story,
} from "@/lib/story";
import { cn } from "@/lib/utils";
import type { CanvasEdge, CanvasNode } from "@/types/canvas";

const VIDEO_THEMES: readonly VideoTheme[] = ["light", "dark"];

/** What the export is doing. */
type ExportState =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "encoding"; fraction: number }
  | { kind: "failed" };

/** H.264 support per MP4 size, once checked (null while checking). */
type Mp4Support = Record<VideoSize["id"], string | null> | null;

const optionClass =
  "flex h-9 flex-1 items-center justify-center rounded-lg px-2 text-sm font-medium text-copy-muted outline-none transition-colors duration-(--duration-fast) hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-elevated aria-pressed:text-copy-primary aria-pressed:shadow-card";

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
  /** Reads the rendered canvas when the export starts. */
  capture: () => FlowCaptureSource | null;
}

type Source = ExportSource<ResolvedLesson>;

const twoDigits = (value: number) => String(value).padStart(2, "0");

/**
 * "Export animation" (specs 47, 47c): a story (the scenarios of a template,
 * one person, chapter after chapter), a lesson or a request path as an MP4
 * or a GIF, made in the browser and downloaded; nothing is uploaded.
 * Options: content, format, size, theme, speed, caption (stories and paths).
 * MP4 is offered only where the browser can encode H.264; the export can be
 * cancelled while it runs.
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
  const tAll = useTranslations() as unknown as Translate;
  const names = useFlowNames(nodes);
  const sources = useMemo<Source[]>(
    () => exportSources(flows, findLessons(nodes, edges)),
    [flows, nodes, edges],
  );
  const { resolved } = useTheme();
  const ids = useId();

  const [sourceId, setSourceId] = useState<string | null>(null);
  const [format, setFormat] = useState<VideoFormat>("mp4");
  const [sizeId, setSizeId] = useState<VideoSize["id"]>("720");
  const [theme, setTheme] = useState<VideoTheme | null>(null);
  const [speed, setSpeed] = useState<VideoSpeed>(1);
  const [caption, setCaption] = useState(true);
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  const [mp4Support, setMp4Support] = useState<Mp4Support>(null);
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

  useEffect(() => {
    if (!open || mp4Support) return;
    let cancelled = false;
    void Promise.all(
      VIDEO_SIZES.mp4.map(
        async (size) =>
          [size.id, await pickH264Codec(size.width, size.height)] as const,
      ),
    ).then((entries) => {
      if (!cancelled)
        setMp4Support(
          Object.fromEntries(entries) as Record<VideoSize["id"], string | null>,
        );
    });
    return () => {
      cancelled = true;
    };
  }, [open, mp4Support]);

  const mp4Available =
    mp4Support !== null && VIDEO_SIZES.mp4.some((size) => mp4Support[size.id]);
  // Without H.264, GIF is the only choice.
  const activeFormat: VideoFormat =
    mp4Support !== null && !mp4Available ? "gif" : format;
  const sizes = VIDEO_SIZES[activeFormat];
  const size =
    sizes.find(
      (option) =>
        option.id === sizeId &&
        (activeFormat !== "mp4" || mp4Support?.[option.id]),
    ) ??
    sizes.find((option) => activeFormat !== "mp4" || mp4Support?.[option.id]) ??
    sizes[0];
  const source =
    sources.find((option) => option.id === sourceId) ?? sources[0] ?? null;
  const activeTheme = theme ?? resolved;
  const isBusy = state.kind === "preparing" || state.kind === "encoding";
  const canExport =
    source !== null &&
    !isBusy &&
    (activeFormat === "gif" || Boolean(mp4Support?.[size.id]));

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setState({ kind: "idle" });
  }

  function handleOpenChange(next: boolean) {
    if (!next && isBusy) cancel();
    onOpenChange(next);
  }

  /** A template's name or text. */
  function templateText(messageKey: string, field: string) {
    return tAll(`editor.templates.items.${messageKey}.${field}`);
  }

  function sourceName(option: Source): string {
    if (option.kind === "lesson")
      return lessonTextsOf(tAll, option.lesson, nodes).lessonName;
    if (option.kind === "path") return names.flowName(option.flow);
    const name = templateText(option.messageKey, "name");
    const same = sources.filter(
      (other) =>
        other.kind === "story" && other.messageKey === option.messageKey,
    );
    return same.length > 1
      ? tAll("lesson.ordinal", { name, number: same.indexOf(option) + 1 })
      : name;
  }

  function optionLabel(option: Source): string {
    return option.kind === "story"
      ? t("storyOption", {
          name: sourceName(option),
          count: option.flows.length,
        })
      : sourceName(option);
  }

  /** The hop steps' texts: the caption and the role callouts of what appears. */
  function hopTexts(story: Story, chapterFlows: CanvasFlow[]): StepTexts[] {
    return chapterFlows.flatMap((flow, chapter) =>
      flow.steps.map((step, index): StepTexts => {
        const fresh = new Set(
          story.steps[story.chapters[chapter].first + index]?.fresh ?? [],
        );
        const hop = names.hopText(flow, index);
        const route = tPlay("caption.route", {
          source: names.componentName(step.source),
          target: names.componentName(step.target),
        });
        const roles = [step.source, step.target].filter(
          (id, at, all) => all.indexOf(id) === at && fresh.has(id),
        );
        return {
          kind: "hop",
          caption: caption
            ? {
                number: String(step.number),
                of: t("video.of", { total: flow.steps.length }),
                route: step.back
                  ? `${route} ${tPlay("caption.response")}`
                  : route,
                message: hop?.message ?? null,
                text: hop?.explain ?? step.action,
                details: hop ? null : names.stepDetails(step) || null,
              }
            : null,
          roles: (index === 0 &&
          fresh.has(flow.entryId) &&
          !roles.includes(flow.entryId)
            ? [flow.entryId, ...roles]
            : roles
          ).flatMap((id) => {
            const intro = names.componentIntro(id, flow);
            const body = intro?.role ?? intro?.description;
            if (!intro || !body) return [];
            const name = names.componentName(id);
            const heading = [
              id === flow.entryId && chapter === 0
                ? tPlay("caption.start")
                : tPlay("caption.new"),
              name,
              ...(intro.kind && intro.kind !== name ? [intro.kind] : []),
            ].join(" · ");
            return [{ id, heading, body }];
          }),
        };
      }),
    );
  }

  /** The story to draw and its texts. */
  function storyOf(option: Source): { story: Story; texts: StoryVideoTexts } {
    const parentOf = new Map(nodes.map((node) => [node.id, node.parentId]));
    const brand = tCommon("appName");
    const cutNote = (cut: number) =>
      cut > 0
        ? t("cut", { seconds: MAX_VIDEO_SECONDS[activeFormat], count: cut })
        : null;
    const endBase = {
      brand,
      chip: t("video.recap"),
      heading: t("video.seen"),
      footer: t("video.madeWith", { app: brand }),
    };
    const footer = t("video.project", { name: projectName });

    if (option.kind === "lesson") {
      const { lesson } = option;
      const lessonTexts = lessonTextsOf(tAll, lesson, nodes);
      const stepTexts = lesson.steps.map((step) => lessonTexts.stepText(step));
      const edgeFlow = new Map(edges.map((edge) => [edge.id, edge.data?.flow]));
      const story = storyFromLesson(
        lesson,
        stepTexts.map((text) =>
          lessonReadMs(
            wordCount(
              [
                text.title,
                ...text.body,
                text.keyIdea ?? "",
                text.watchOut ?? "",
              ].join(" "),
            ),
          ),
        ),
        (id) => edgeFlow.get(id),
      );
      const learn = lessonTexts.learnAt(0).map((item) => item.text);
      return {
        story,
        texts: {
          brand,
          header: t("video.lessonHeader", { name: lessonTexts.lessonName }),
          chapters: [],
          interlude: () => ({ kicker: "", name: "" }),
          title: () => ({
            brand,
            kicker: t("video.kicker.lesson", { count: lesson.steps.length }),
            lead: null,
            name: lessonTexts.lessonName,
            description: templateText(lesson.def.messageKey, "description"),
            footer,
            card: {
              heading: t("video.learn"),
              items: learn.map((text, index) => ({
                number: twoDigits(index + 1),
                title: text,
                detail: null,
              })),
            },
          }),
          steps: stepTexts.map((text, index) => ({
            kind: "lesson",
            panel: {
              counter: t("video.stepOf", {
                number: index + 1,
                total: lesson.steps.length,
              }),
              tag: { label: tAll(`lesson.tags.${text.tag}`), tone: text.tag },
              title: text.title,
              body: text.body,
              keyIdea: text.keyIdea
                ? { label: tAll("lesson.keyIdea"), text: text.keyIdea }
                : null,
              watchOut: text.watchOut
                ? { label: tAll("lesson.watchOut"), text: text.watchOut }
                : null,
              card: text.card,
            },
            metrics: lessonTexts.metricsAt(index),
          })),
          end: (cut) => ({ ...endBase, bullets: learn, note: cutNote(cut) }),
        },
      };
    }

    const chapterFlows = option.kind === "story" ? option.flows : [option.flow];
    const story = storyFromFlows(option.kind, chapterFlows, parentOf);
    const steps = hopTexts(story, chapterFlows);
    if (option.kind === "story") {
      const name = sourceName(option);
      const learn = ([1, 2, 3] as const).map((bullet) =>
        templateText(option.messageKey, `learn${bullet}`),
      );
      const chapterNames = chapterFlows.map((flow) => names.flowName(flow));
      return {
        story,
        texts: {
          brand,
          header: projectName,
          chapters:
            chapterNames.length > 1
              ? chapterNames.map((chapter, index) =>
                  t("video.chip", {
                    number: twoDigits(index + 1),
                    name: chapter,
                  }),
                )
              : [],
          interlude: (chapter) => ({
            kicker: t("video.chapter", {
              number: chapter + 1,
              total: chapterFlows.length,
            }),
            name: chapterNames[chapter] ?? "",
          }),
          title: (minutes) => ({
            brand,
            kicker: t("video.kicker.story", { minutes }),
            lead: t("video.lead"),
            name,
            description: templateText(option.messageKey, "description"),
            footer,
            card: {
              heading: t("video.program"),
              items: chapterFlows.map((flow, index) => ({
                number: twoDigits(index + 1),
                title: chapterNames[index],
                detail: t("video.chapterSteps", { count: flow.steps.length }),
              })),
            },
          }),
          steps,
          end: (cut) => ({ ...endBase, bullets: learn, note: cutNote(cut) }),
        },
      };
    }
    const { flow } = option;
    return {
      story,
      texts: {
        brand,
        header: projectName,
        chapters: [],
        interlude: () => ({ kicker: "", name: "" }),
        title: () => ({
          brand,
          kicker: t("video.kicker.path", { count: flow.steps.length }),
          lead: null,
          name: names.flowName(flow),
          description: null,
          footer,
          card: null,
        }),
        steps,
        end: (cut) => ({
          ...endBase,
          bullets: [
            t("video.pathRecap", {
              count: flow.steps.length - cut,
              entry: names.componentName(flow.entryId),
            }),
            ...(flow.remaining > 0
              ? [tPlay("caption.more", { count: flow.remaining })]
              : []),
          ],
          note: cutNote(cut),
        }),
      },
    };
  }

  async function handleExport() {
    if (!source || !canExport) return;
    const capturing = capture();
    if (!capturing) {
      setState({ kind: "failed" });
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ kind: "preparing" });
    try {
      const { story, texts } = storyOf(source);
      const scene = await buildVideoScene(
        capturing,
        { story, format: activeFormat, size, theme: activeTheme, speed, texts },
        activeFormat === "mp4" ? (mp4Support?.[size.id] ?? null) : null,
      );
      if (controller.signal.aborted) return;
      setState({ kind: "encoding", fraction: 0 });
      const blob = await runVideoExport(scene, {
        signal: controller.signal,
        onProgress: (fraction) => {
          if (!controller.signal.aborted)
            setState({ kind: "encoding", fraction });
        },
      });
      if (controller.signal.aborted) return;
      downloadBlob(
        blob,
        videoFileName(projectName, sourceName(source), activeFormat),
      );
      abortRef.current = null;
      setState({ kind: "idle" });
      onOpenChange(false);
    } catch (error) {
      if (error instanceof VideoCancelledError || controller.signal.aborted)
        return;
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
      contentClassName="sm:max-w-lg"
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
        {sources.length === 0 ? (
          <p className="rounded-xl bg-subtle px-3 py-2 text-sm text-copy-secondary">
            {t("errors.noFlow")}
          </p>
        ) : (
          <>
            {sources.length > 1 ? (
              <div className="flex flex-col gap-2">
                <label htmlFor={`${ids}-source`} className="kicker">
                  {t("content")}
                </label>
                <select
                  id={`${ids}-source`}
                  value={source?.id ?? ""}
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
            ) : source ? (
              <p className="text-sm text-copy-secondary">
                {optionLabel(source)}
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
              <p className="-mt-2 text-xs text-copy-muted">
                {t("mp4Unavailable")}
              </p>
            ) : null}

            <OptionGroup id={`${ids}-size`} label={t("size")}>
              {sizes.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={size.id === option.id}
                  disabled={
                    isBusy ||
                    (activeFormat === "mp4" && !mp4Support?.[option.id])
                  }
                  onClick={() => setSizeId(option.id)}
                  className={cn(optionClass, "tabular")}
                >
                  {t("sizeOption", {
                    width: option.width,
                    height: option.height,
                  })}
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

            {source?.kind !== "lesson" ? (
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
                style={{
                  width: `${state.kind === "preparing" ? 4 : Math.max(percent, 4)}%`,
                }}
              />
            </div>
            <p aria-live="polite" className="tabular text-xs text-copy-muted">
              {state.kind === "preparing"
                ? t("preparing")
                : t("progress", {
                    format: t(`formats.${activeFormat}`),
                    percent,
                  })}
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

function OptionGroup({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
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
  );
}
