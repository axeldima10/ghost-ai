"use client"

import { useEffect, useState } from "react"

import { excalifont } from "@/app/fonts/excalifont"
import { videoIconSvg } from "@/components/editor/kind-icons/svg"
import type { VideoSource, VideoStories } from "@/hooks/use-video-stories"
import { planVideo, rasterizeIcons, supportedEncoders, type VideoPlan } from "@/lib/video/export"
import { VIDEO_PRESETS, type EncoderSettings, type VideoFormat, type VideoPresetId } from "@/lib/video/formats"
import type { VideoTheme } from "@/lib/video/types"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

export interface VideoPlanInput {
  stories: VideoStories
  source: VideoSource | null
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  preset: VideoPresetId
  format: VideoFormat
  theme: VideoTheme
  speed: number
  caption: boolean
}

export type VideoPlanState = { plan: VideoPlan | null; isLoading: boolean; hasFailed: boolean }

/**
 * The video for the chosen options, ready to draw (spec 49). The last one
 * stays while the next is prepared. Nothing is prepared when not `enabled`.
 */
export function useVideoPlan(input: VideoPlanInput, enabled: boolean): VideoPlanState {
  const { stories, source, nodes, edges, preset, format, theme, speed, caption } = input
  const [state, setState] = useState<{ of: unknown; plan: VideoPlan | null; hasFailed: boolean }>({
    of: null,
    plan: null,
    hasFailed: false,
  })
  // What the plan on screen was made from, to know when it is out of date.
  const key = enabled && source ? `${source.id}|${preset}|${format}|${theme}|${speed}|${caption}` : null

  useEffect(() => {
    if (!enabled || !source || key === null) return
    let isCurrent = true
    const run = async () => {
      const root = getComputedStyle(document.documentElement)
      const { story, texts } = stories.storyOf(source, { format, caption })
      return planVideo(
        { nodes, edges, story, texts, names: stories.sceneNames, preset, format, theme, speed },
        {
          sans: root.getPropertyValue("--font-geist-sans"),
          mono: root.getPropertyValue("--font-geist-mono"),
          sketch: excalifont.style.fontFamily,
        },
      )
    }
    run().then(
      (plan) => isCurrent && setState({ of: key, plan, hasFailed: false }),
      (error: unknown) => {
        console.error("Video preview failed", error)
        if (isCurrent) setState({ of: key, plan: null, hasFailed: true })
      },
    )
    return () => {
      isCurrent = false
    }
  }, [enabled, key, stories, source, nodes, edges, preset, format, theme, speed, caption])

  return { plan: state.plan, isLoading: key !== null && state.of !== key, hasFailed: state.hasFailed && state.of === key }
}

/** Rasterizes a plan's icons for an output width; each one is made once. */
export function useVideoIcons() {
  const [load] = useState(() => {
    const cache = new Map<string, Promise<ImageBitmap>>()
    return (plan: VideoPlan, size: { width: number }) => rasterizeIcons(plan.scene, size, videoIconSvg, cache)
  })
  return load
}

/** The encoder settings per size ID; an empty list when a size is not supported. */
export type EncoderSupport = Record<string, EncoderSettings[]>

const supportCache = new Map<string, Promise<EncoderSupport>>()

/** What this browser can encode for a format; null while checking. */
export function useEncoderSupport(preset: VideoPresetId, fps: number, enabled: boolean): EncoderSupport | null {
  const key = `${preset}|${fps}`
  const [known, setKnown] = useState<Record<string, EncoderSupport>>({})
  useEffect(() => {
    if (!enabled) return
    let isCurrent = true
    let checking = supportCache.get(key)
    if (!checking) {
      checking = Promise.all(
        VIDEO_PRESETS[preset].mp4.map(async (size) => [size.id, await supportedEncoders(size, fps)] as const),
      ).then((entries) => Object.fromEntries(entries))
      supportCache.set(key, checking)
    }
    void checking.then((support) => {
      if (isCurrent) setKnown((all) => ({ ...all, [key]: support }))
    })
    return () => {
      isCurrent = false
    }
  }, [enabled, key, preset, fps])
  return known[key] ?? null
}
