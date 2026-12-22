Read `AGENTS.md`, `context/feature-specs/47-play-mode-and-animated-export.md`, `context/feature-specs/47c-story-videos.md`, `context/feature-specs/38a-edge-label-placement.md`, `context/feature-specs/48-component-icons.md` and `context/ui-context.md` before starting.

# 49: Premium video renderer (drawn for video, social formats, up to 4K)

Asked by the user on 2026-12-08. They find the 47c videos better, but still generic, not premium. They want:

- results close to ByteByteGo and other industry explainers;
- a download at the speed and in the format they choose: LinkedIn, Instagram and so on;
- 4K, or at least Ultra HD, if feasible.

If it can't be done well, they want to be told and the spec dropped.

**Verdict (given to the user on 2026-12-08):** a hand-made ByteByteGo look, with illustrations animated by motion designers and a voice-over, cannot be produced automatically. A very clean, professional explainer can, and that is what this spec targets. 4K is feasible in the browser on most recent machines, with a clear fallback when it isn't.

**Recommended setup for the implementation:** Fable 5.2, high effort. The work is long code with a lot of visual judgment, done by reviewing real frames.

**Depends on:** 50 (connections and labels, if approved), because the video reuses the canvas's connection geometry and label positions. It can start without it, but would then redo its connection drawing after 50.

## Why the current video looks generic

The 47 / 47c pipeline photographs the canvas: `html-to-image` turns the DOM into bitmaps (layers per zone, cropped), and the frame renderer moves and blends those bitmaps.

- **Sharpness:** text and icons are bitmaps captured at canvas zoom. Scaling them to 1080p softens them, and 4K would be blurry.
- **Look:** the frame shows the editor's look: canvas chrome, hairline strokes made for a screen at 100%, labels sized for editing.
- **Motion:** only whole layers can move: fade, scale, halo. A line cannot draw itself, a card cannot lift, a label cannot type in.
- **Speed:** each capture clones the DOM and its styles. It is slow and depends on what the editor shows.

Premium explainers draw every element as vector, in a style made for video, and animate each element on its own.

## 1. A vector scene renderer

The video is drawn from data, not captured from the DOM.

- **Scene model** (`lib/video/scene.ts`, pure): built from the canvas snapshot and the story (`lib/story.ts`). It holds:
  - every node: kind, technology, label, subtitle, palette color, box, zone;
  - every connection: its path as points (the same geometry as the canvas: `getSmoothStepPath` and friends from `@xyflow/system`), its label and its label place (`placeLabels`, 38a);
  - zones, notes and the timeline (title, chapters, steps, interludes, end).

  The model holds no DOM and no React, so `canvas:check` can test it.
- **Renderer** (`lib/video/render.ts`): draws one frame for a time `t` onto a 2D canvas (`OffscreenCanvas` in the export worker, a normal canvas in the preview). The same `t` always gives the same pixels, with no `Date.now()` and no random draws without a seed.
  - **Shapes:** `Path2D` with real anti-aliasing at the output size.
  - **Icons:** the kind icons (48) and technology icons (`TECH_ICONS`) rasterized once per output size from their SVG (`createImageBitmap` on an SVG blob, at 2× the drawn size), then cached.
  - **Text:** drawn with `fillText` in the app's fonts (Geist, Geist Mono, and Excalifont for the Sketch theme). The fonts are loaded as `FontFace` in the worker from the same self-hosted files. Rendering waits until they are ready and never falls back to a serif font.
- **Resolution independence:** every size in the design is in frame units (1 unit = 1/1080 of the short side), so a 4K frame is the 1080p frame drawn at 2×, never upscaled.
- **Frame rate:** 60 fps for MP4 (30 fps stays as an option for smaller files) and 15 fps for GIF.
- **The 47c pipeline stays** as a fallback for one release, behind the "Classic look" choice, then goes away.

## 2. The video style

The style is made for video: flat, calm, high contrast. It is not the editor's look.

**Visual reference (added 2026-12-22, spec 52a, decision R6):** the home page's example (`components/landing/demo-player.tsx`), which the user likes as is: the diagram drawn from data, the lit connection in the accent, the packet moving along it, the halo on the two components of the step, and the explanation card anchored next to the component the request reaches, with an arrow (`HopCard`, placed by `placeHopCard`). Videos take this look and these texts (the teacher-style `scenarios.*` explanations of 52a) rather than patching the current export.

- **Backdrop:** the theme's base color, a very soft vignette and a faint dot grid. No glows behind text.
- **Components as cards:**
  - a rounded card (radius 14 units) in the palette's fill, with a 2-unit border in the palette stroke and a soft shadow;
  - the icon (36 units) on the left, then the name (Geist 600, 20 units) and the technology (Geist Mono, 14 units, muted);
  - databases, queues and the user keep their recognizable silhouette (cylinder, pipe, round avatar), drawn cleanly.
- **Zones:** a large rounded rectangle with a 5% tint and a small title chip at its top-left. Network zones keep their dashed border.
- **Connections:**
  - rounded orthogonal lines, 2.5 units wide, in a neutral ink at 45%;
  - the active connection in the accent at full width;
  - real arrowheads (filled triangles, 9 units).
- **Connection labels:** a pill with the protocol in Geist Mono at the 38a place, shown only for the active connection and the ones already travelled. The caption carries the full sentence.
- **Packets:**
  - a 10-unit accent dot with a 6-frame fading trail and a soft glow;
  - a response packet is hollow, and travels back with "← response" in the caption.
- **Overlays:** the 47c set (title card, chapter chips, lower-third caption, role callouts, lesson panel, end card), redrawn natively with the same content and layout, sharp at every size.
- **Themes:** light, dark, and "Sketch" (Excalifont, hand-drawn strokes with the 36 roughness seed). Each theme picks the icon variant, as on the canvas (48).
- **Brand:** the Ghost AI mark at the bottom-right at 40% opacity. On Pro plans (later), it can be hidden.

## 3. Motion

Every element animates on its own. Easing is `easeOutExpo` for entries and `easeInOutCubic` for camera moves. Nothing bounces.

- **Build-up:**
  - a component appears by fading in, rising 12 units, and scaling from 96% to 100% over 420 ms;
  - its icon pops 80 ms later;
  - a zone draws its border first (300 ms), then its tint.
- **Line draw-on:** a connection draws from source to target (stroke dash offset) over 35% of its travel time, then the packet runs along it.
- **Focus:**
  - the components in the current step are at 100%, those already reached at 70% opacity, the rest at 25%;
  - the change cross-fades over 250 ms.
- **Camera:**
  - in 16:9, the camera frames the whole diagram, and zooms (up to 1.6×) on the active part when the diagram is too small to read at full view: the active part's text under 14 units;
  - in 1:1, 4:5 and 9:16, the camera always follows the active part (see 4);
  - camera moves last 600–900 ms with eased velocity, and never move during the first 200 ms of a step.
- **Text:**
  - captions slide up 10 units and fade in over 300 ms;
  - the message in the caption types in at 45 characters a second, capped at 600 ms;
  - numbers in lesson metrics count up.
- **Transitions:**
  - the title card dissolves into the diagram with a slight zoom out (104% → 100%);
  - chapter interludes blur the diagram (6 units) behind their card;
  - the end card slides the diagram to the right.

## 4. Formats and presets

The export dialog gets a **Format** step before the existing options. Each format has its own layout, not a crop:

| Preset | Ratio | Sizes offered | Layout |
| --- | --- | --- | --- |
| YouTube / presentation | 16:9 | 1280×720, 1920×1080, 2560×1440, 3840×2160 | the 47c layout: caption lower-third, chips top-right |
| LinkedIn / X feed | 1:1 | 1080×1080, 2160×2160 | caption under the diagram, chips above it |
| Instagram feed | 4:5 | 1080×1350, 2160×2700 | as 1:1, more room for the caption |
| Reels, TikTok, Shorts | 9:16 | 1080×1920, 2160×3840 | the camera follows the active part, caption in the lower third above the platforms' UI safe area, title at the top |

- **Safe areas:** each preset keeps text out of the zones the platforms cover. For 9:16, that means 14% at the top and 20% at the bottom, plus 12% on the right for the action buttons.
- **The lesson panel:** in 16:9 it stays on the right. In the other formats it becomes a bottom sheet, with the diagram above it.
- **Speed:** 0.5×, 1×, 1.5× and 2×. The title and end cards are not sped up (47c).
- **Duration:** a hint shows the length, and warns when the preset's platform would cut it: for example, X caps most accounts at 2 min 20 s. The limits live in one table in code, checked against the platforms' current help pages at implementation time. A warning, not a block. The 180 s MP4 cap stays.
- **GIF:** 16:9 at 960×540 and 1:1 at 720×720 only. The dialog says why there is no 4K GIF: the file would be hundreds of megabytes.

## 5. 4K and encoding

- **Codec:** H.264 (`avc1`) through WebCodecs, as today, with the level picked for the size: 4.2 up to 1080p60, 5.1 for 1440p, 5.2 for 2160p. Bitrate:
  - 1080p: 12 Mb/s;
  - 1440p: 20 Mb/s;
  - 2160p: 40 Mb/s, at 60 fps.
- **Support check:** before export, `VideoEncoder.isConfigSupported` is called for the chosen size. When it fails, the dialog offers the largest supported size with a one-line reason ("Your browser can't encode 4K here; 1440p is the best it can do"). Hardware encoding is preferred, with software as the fallback.
- **Time:**
  - a 2-minute 4K60 video is 7,200 frames; at about 25 ms of drawing and 15 ms of encoding per frame, that is about 5 minutes;
  - the dialog shows an estimate before starting, and real progress with the time left;
  - export runs in the worker, so the app stays usable, and it can be cancelled.
- **Memory:** frames are encoded as they are drawn, never kept. The muxer writes to a growing buffer: a 2-minute 4K video at 40 Mb/s is about 600 MB, so above 2 minutes in 4K the dialog warns about memory.
- **Server rendering:** out of scope. It would guarantee 4K on any machine, but costs money and infrastructure. The user decides later.

## 6. Preview

- The dialog shows a live preview of the chosen format, drawn by the same renderer at preview size and played in real time, with play / pause and a scrubber.
- What the preview shows is what the file will contain.
- The preview plays at the chosen speed, and starts on the first step, not on the title.

## 7. What stays the same

- The content: stories, lessons and request paths, chapters, captions, people and timing (47b, 47c).
- The "Export video" entry points (menu, palette, caption card, lesson panel).
- File names.
- Nothing is uploaded: export is local.

## Out of scope

- Voice-over (AI voice) and music: later, as their own spec. They are the next biggest step toward ByteByteGo quality.
- Hand-drawn custom illustrations per template.
- Server-side rendering.
- Editing the timeline: trimming steps, reordering.

## Check when done

- `canvas:check`:
  - the scene model built from each template (every node, connection and zone, label places from 38a);
  - the same `t` gives the same draw list (determinism);
  - layout per format: no text outside the safe area, nothing cut, caption and lesson sheet within the frame, for every template in EN and FR;
  - camera: the active part is always inside the frame in 9:16;
  - the encoder config per size (level, bitrate) and the fallback choice when a size is unsupported.
- Headless Chrome, frames from the MP4 reviewed at full size:
  - each format (16:9, 1:1, 4:5, 9:16), EN and FR, light, dark and Sketch: the URL shortener story (title, a step in each chapter, the interlude, the end) and the URL shortener lesson (title, a middle step, the end);
  - a 4K 16:9 export: text edges sharp at 100% zoom, no serif fallback;
  - a 1080p60 export: smooth camera and packets (no repeated frames);
  - export time and peak memory measured for a 2-minute story at 1080p60 and 2160p60;
  - cancel mid-export, and the fallback when 4K is refused.
- Side-by-side review with the user on three frames before the 47c pipeline is removed.
