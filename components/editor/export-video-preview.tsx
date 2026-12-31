"use client";

import { useEffect, useRef, useState } from "react";

import { Loader2, Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { formatVideoTime } from "@/lib/video/formats";
import { pageCanvas, type VideoPlan } from "@/lib/video/export";
import { fontFamilies } from "@/lib/video/fonts";
import { VideoRenderer } from "@/lib/video/render";

/** Largest preview, in CSS pixels. */
const BOX = { width: 520, height: 400 };

interface ExportVideoPreviewProps {
  plan: VideoPlan;
  loadIcons: (
    plan: VideoPlan,
    size: { width: number },
  ) => Promise<[string, ImageBitmap][]>;
  /** An export is running: the preview leaves it the machine. */
  isPaused: boolean;
}

/**
 * The video as it will be saved (spec 49): the export's own renderer at
 * preview size, in real time. Starts on the first step, not on the title;
 * mount it again for another plan.
 */
export function ExportVideoPreview({
  plan,
  loadIcons,
  isPaused,
}: ExportVideoPreviewProps) {
  const t = useTranslations("exportAnimation.preview");
  const { scene, layout } = plan;
  const { timeline, frame } = scene;
  const first = timeline.steps[0].start;
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderer, setRenderer] = useState<VideoRenderer | null>(null);
  const [wantsPlay, setWantsPlay] = useState<boolean | null>(null);
  const [time, setTime] = useState(first);
  const isPlaying = (wantsPlay ?? !reducedMotion) && !isPaused;

  const scale = Math.min(BOX.width / frame.width, BOX.height / frame.height);
  const width = Math.round(frame.width * scale);
  const height = Math.round(frame.height * scale);

  useEffect(() => {
    let isCurrent = true;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const size = { width: width * density, height: height * density };
    loadIcons(plan, size).then(
      (icons) => {
        if (!isCurrent) return;
        setRenderer(
          new VideoRenderer(
            scene,
            layout,
            { icons: new Map(icons), fonts: fontFamilies(scene.theme) },
            size,
            pageCanvas,
          ),
        );
      },
      (error: unknown) => console.error("Preview icons failed", error),
    );
    return () => {
      isCurrent = false;
    };
  }, [plan, scene, layout, loadIcons, width, height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderer) return;
    if (canvas.width !== renderer.size.width) {
      canvas.width = renderer.size.width;
      canvas.height = renderer.size.height;
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    if (ctx) renderer.draw(ctx, time);
  }, [renderer, time]);

  useEffect(() => {
    if (!isPlaying || !renderer) return;
    let request = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      // A tab left in the background resumes where it stopped.
      const passed = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      setTime((at) => (at + passed >= timeline.total ? first : at + passed));
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [isPlaying, renderer, timeline.total, first]);

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t("label")}
          className="h-auto max-w-full rounded-xl border border-surface-border bg-subtle"
          style={{ width, aspectRatio: `${frame.width} / ${frame.height}` }}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          disabled={isPaused || !renderer}
          aria-label={isPlaying ? t("pause") : t("play")}
          onClick={() => setWantsPlay(!isPlaying)}
        >
          {!renderer ? (
            <Loader2 className="animate-spin" />
          ) : isPlaying ? (
            <Pause />
          ) : (
            <Play />
          )}
        </Button>
        <input
          type="range"
          min={0}
          max={timeline.total}
          step={0.01}
          value={time}
          aria-label={t("scrub")}
          aria-valuetext={formatVideoTime(time)}
          onChange={(event) => {
            setWantsPlay(false);
            // The very end is past the last frame.
            setTime(Math.min(Number(event.target.value), timeline.total - 0.01));
          }}
          className="h-1.5 min-w-0 flex-1 accent-(--accent-primary)"
        />
        <span className="tabular shrink-0 text-xs text-copy-muted">
          {formatVideoTime(time)} / {formatVideoTime(timeline.total)}
        </span>
      </div>
    </div>
  );
}
