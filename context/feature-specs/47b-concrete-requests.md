# 47b: Concrete requests, component roles and an export that builds

Follows 47 (play mode and animated export) and 47a (lesson mode). Asked on 2026-12-08 after a review of 47a by the user.

## Why

The request path walks the graph from each entry point. On a template it mixes several requests in one walk: for example, the URL shortener's "Browser → Load balancer" carries both "create a link" and "open a link". Its texts are the connection labels ("opens and creates links"), which describe the connection rather than a request.

The animated export still draws the 47 look: the whole diagram is dimmed and the current pair is lit. It offers only 1× and 2×.

Connection labels sit on the arrows and cross them while the path plays.

## 1. Scenarios: one concrete request, start to finish

Each starter template has 1 or 2 hand-written scenarios (`lib/lessons/scenarios.ts`). A scenario follows one real request, with real values, there and back:

- Its name tells a story: "Bob opens a short link".
- Hops (4–16). Each hop travels one template connection, either forward or back (the response). Each hop has:
  - a message: the request or answer as it is on the wire, with values ("GET sho.rt/x7Kp2Qa", "302 Location: https://shop.example/summer-sale");
  - one short sentence that says what happens and why.
- Every component of the template that a scenario reaches has a role in this architecture: one sentence on what it does here. For example, the load balancer: "Spreads the clicks over the redirect servers and stops sending to a server that fails its health check."

Texts:

- `scenarios.<messageKey>.<scenarioId>.name`
- `scenarios.<messageKey>.<scenarioId>.hops.<n>.message`
- `scenarios.<messageKey>.<scenarioId>.hops.<n>.explain`
- `scenarios.<messageKey>.roles.<componentLocalId>`

All of them are in EN and FR and are read raw, since messages hold braces. They are static content, like lessons: never stored, never generated.

Matching uses the lesson matching (import prefix, 47a). A scenario is offered when every connection it travels is still on the canvas.

The request path lists the scenarios first. Computed flows follow, only for entry points that do not belong to an imported template that has scenarios. A canvas without templates keeps the computed flows of 47 unchanged.

## 2. The component's role, above the component

When the request reaches a component for the first time, a small card appears in the canvas above it. On the entry, it shows at step 1. The card holds:

- "Starting point" or "New";
- the name, then the kind;
- the role in this architecture.

Computed flows have no hand-written role, so their card shows the kind's role and the component's own description. The card stays for the hop and keeps its size whatever the zoom. The caption no longer repeats it.

## 3. Captions that say what travels

A scenario hop's caption shows:

- "3 / 9" and "Load balancer → Redirect API" ("←" style for a response: "Redirect API → Load balancer · response");
- the message, in mono;
- the sentence.

For computed flows, the caption keeps the 47a texts.

Autoplay leaves time to read: a scenario hop rests 2 s more after the packet arrives (`readMs`). The video uses the same timing.

## 4. Labels out of the way

While a request path plays, connection labels are hidden: the caption carries what travels. Lesson mode keeps them.

## 5. The export builds like play mode

- Only what the request has reached is drawn. A component fades in when first reached, with a short accent halo. Its zones appear with it: the outline and the label, never the zone's other members.
- Connections already travelled stay as a thin line in the edge color, with an arrowhead. The current one is in the accent, with its packet.
- The role card is drawn above a newly reached component. The caption band shows the hop's caption as in play mode.
- The last frame shows everything the request reached.
- Speeds are 0.5×, 1× and 2×. Longest file: MP4 120 s, GIF 30 s. Longer requests are cut, as before.
- Scenarios can be exported like flows. The flow picker lists them by name.

## Out of scope

- AI-written scenarios for any canvas (47c, with AI lessons).
- Exporting a lesson as a video.

## Check when done

- `canvas:check`:
  - every scenario's hops exist in its template and chain (each hop after the first starts at a component the request already reached);
  - every text is in EN and FR;
  - every reached component has a role;
  - scenarios are offered on an import and dropped when a hop's connection is deleted;
  - path mode lists scenarios before computed flows;
  - video timing with `readMs` and 0.5×.
- In the browser (EN and FR):
  - a scenario plays with its messages, its role cards above the components and no connection labels;
  - the export at 0.5× builds step by step (frames checked: an unreached component is absent at step 1 and present at the end).
