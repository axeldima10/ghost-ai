# 47c: Story videos (one story per template, lessons as video, a new design)

Follows 47b. Asked on 2026-12-08: the user found the 47/47b video design plain, and wants three changes:

- the two scenarios of a template played by one person, in one video;
- lessons exported as video too;
- a design that matches the approved mockups: title card, chapter chips, lower-third caption, role callouts, lesson panel, end card.

## 1. What can be exported

The "Export animation" dialog picks one content from a single list:

- **Story:** one per imported template that has scenarios. All its scenarios become chapters of one video, in order. Example: "URL shortener · 2 chapters".
- **Lesson:** one per lesson found on the canvas (47a).
- **Request path:** one per computed flow (47), for the user's own diagrams.

The dialog opens on what is being played: the story of the played scenario, the played lesson, or the played flow. Otherwise it opens on the first story, else the first lesson, else the first flow. Lesson mode gets an "Export video" button in its panel header.

## 2. One person, chapters in story order

In each template, both scenarios now follow the same person. Writing comes first, then reading:

| Template | Chapter 1 | Chapter 2 |
|---|---|---|
| URL shortener | Bob shortens a link | Bob opens his link |
| Chat | Tom comes online | Tom writes to his group |
| News feed | Nina posts a photo | Nina opens her feed |
| Video | Kim uploads a video | Kim watches it on her phone |
| Rate limiter | Acme's app makes a call | Acme's buggy script calls too fast |

Templates with one scenario keep it. In the chat scenario, Léa now receives the message and Max is offline.

## 3. The video design

The frame is 1280 × 720 (scaled for 1080p and the GIF). Light or dark follows the chosen theme.

- **Backdrop:** two soft radial glows in the accent, over the base color, with a faint dot grid.
- **Diagram:** the real canvas rendering, with transparent layers (no flat rectangles). The diagram builds as in play mode:
  - fresh elements fade and scale in with an accent halo;
  - travelled connections stay as thin lines with arrowheads, and the current one glows in the accent with its packet;
  - connection labels are not drawn: the caption carries the request.
- **Overlays:** rendered from HTML with the app's own fonts and colors, so they look like the app:
  - **Title card (3 s):** a kicker chip ("Architecture explained · 2 min", "Lesson · 9 steps" or "Request path · 8 steps"), the name in large type with an accent gradient, the template's description, and a glass card. The card lists the chapters ("Program": 01, 02 with step counts) for a story, and the 3 "What you'll learn" bullets for a lesson.
  - **Story and request path steps:**
    - top-left: logo and project name;
    - top-right: chapter chips (done ✓, current, to come);
    - a lower-third glass caption: a step box ("3" over "of 8"), the route ("· response" on the way back), the message in mono and the sentence;
    - role callouts above newly reached components, with a pointer;
    - a progress bar along the bottom, one segment per step, the current one filling.
  - **Between chapters (1.8 s):** a centered card "Chapter 2 of 2 · Bob opens his link" over the diagram, which stays as it was. What was reached in chapter 1 stays shown.
  - **Lesson steps:**
    - top-left: logo with "Lesson · name", and the metric tiles below it (the changed ones get an accent border and show the old value struck through);
    - a right panel: "Step 6 / 9", the tag chip, the title, the explanation, the key idea box, the watch-out box and the step's card (mono);
    - a segmented progress bar at the panel's foot;
    - the step's route lit, with a packet looping along it.
  - **End card (4 s):** the built diagram faded on the right; on the left, a "Recap" chip, "What you've seen", the 3 learn bullets (template content) or the step count (request path), and "Made with Ghost AI".
- **Motion:** overlays that change fade in and rise 8 px over 300 ms. The title fades into the first step.

## 4. Timing

- A story or request-path step lasts as long as in play mode, including `readMs`.
- A lesson step lasts its reading time: 230 ms a word, from 4 s to 10 s.
- Speeds are 0.5×, 1× and 2×; the title and end cards are not sped up.
- Longest file: MP4 180 s, GIF 60 s. Past that, steps are cut, and the end card says how many.
- The "Show the caption" option applies to stories and request paths only.

## Out of scope

AI-written stories for any canvas (later, with AI lessons).

## Check when done

- `canvas:check`:
  - the timeline (title, steps, interludes, end, speed, cut);
  - a story built from the scenario flows (chapters in order, the shown set only grows across chapters, interludes between chapters);
  - a lesson story (lesson frames, reading time bounds, packets on the route);
  - one person per two-scenario template (texts name them).
- Headless Chrome, EN and FR, light and dark, frames from the MP4 reviewed:
  - the URL shortener story, with its title, a step in each chapter, the interlude and the end;
  - the URL shortener lesson, with its title, a middle step and the end.
