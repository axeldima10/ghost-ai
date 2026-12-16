import type { ReactElement } from "react"

import type { ComponentKind } from "@/types/canvas"

// Spec 48: compute and data. Classes: `ki-o` outline, `ki-t` tone,
// `ki-h` highlight, `ki-f` solid detail (`app/globals.css`).

/** Eight gear teeth around (cx, cy), from radius `from` to `to`. */
function gearTeeth(cx: number, cy: number, from: number, to: number): string {
  return Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const round = (value: number) => Math.round(value * 100) / 100
    return `M${round(cx + cos * from)} ${round(cy + sin * from)}L${round(cx + cos * to)} ${round(cy + sin * to)}`
  }).join("")
}

/** A storage cylinder: the body (tone) and its lighter top. */
function Cylinder() {
  return (
    <>
      <path className="ki-t" d="M8 11v26c0 2.8 7.2 5 16 5s16-2.2 16-5V11" />
      <ellipse className="ki-h" cx="24" cy="11" rx="16" ry="5" />
    </>
  )
}

export const COMPUTE_ICONS = {
  // Two stacked rack units with status lights.
  service: (
    <>
      <rect className="ki-t" x="6" y="7" width="36" height="15" rx="3" />
      <rect className="ki-t" x="6" y="26" width="36" height="15" rx="3" />
      <circle className="ki-f" cx="13" cy="14.5" r="2" />
      <circle className="ki-f" cx="13" cy="33.5" r="2" />
      <path className="ki-o" d="M20 14.5h15M20 33.5h15" />
    </>
  ),
  // A λ in a rounded tile (generic, not a vendor's mark).
  function: (
    <>
      <rect className="ki-t" x="5" y="5" width="38" height="38" rx="9" />
      <path className="ki-o" d="M16 13h4.5L32 36h3.5M25.5 23.5 17 36" />
    </>
  ),
  // A gear with a turning arrow.
  worker: (
    <>
      <path className="ki-o" d={gearTeeth(21, 21, 11, 15)} />
      <circle className="ki-t" cx="21" cy="21" r="11" />
      <circle className="ki-h" cx="21" cy="21" r="4.5" />
      <path className="ki-o" d="M43 30a14 14 0 0 1-13 13M43 30l-3.5 3M43 30l2.5 3.5" />
    </>
  ),
  // A calendar page with a clock.
  "cron-job": (
    <>
      <rect className="ki-t" x="4" y="8" width="30" height="30" rx="4" />
      <path className="ki-o" d="M4 16h30M11 4.5V11M27 4.5V11" />
      <rect className="ki-f" x="9" y="21" width="5" height="4" rx="1" />
      <rect className="ki-f" x="17" y="21" width="5" height="4" rx="1" />
      <rect className="ki-f" x="9" y="29" width="5" height="4" rx="1" />
      <circle className="ki-h" cx="34" cy="34" r="10" />
      <path className="ki-o" d="M34 29v5l3.5 2.5" />
    </>
  ),
  // A ribbed shipping container.
  container: (
    <>
      <rect className="ki-t" x="4" y="11" width="40" height="26" rx="2.5" />
      <path className="ki-o" d="M11.5 16v16M18 16v16M24.5 16v16M31 16v16M37.5 16v16" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>

export const DATA_ICONS = {
  // A cylinder of stacked discs.
  "sql-database": (
    <>
      <Cylinder />
      <path className="ki-o" d="M8 20c0 2.8 7.2 5 16 5s16-2.2 16-5M8 29c0 2.8 7.2 5 16 5s16-2.2 16-5" />
    </>
  ),
  // A cylinder marked { }.
  "nosql-database": (
    <>
      <Cylinder />
      <path
        className="ki-o"
        d="M20.5 20.5c-2.5 0-2.8 1.3-2.8 3v1.8c0 1.3-.8 2-2.2 2 1.4 0 2.2.7 2.2 2v1.8c0 1.7.3 3 2.8 3M27.5 20.5c2.5 0 2.8 1.3 2.8 3v1.8c0 1.3.8 2 2.2 2-1.4 0-2.2.7-2.2 2v1.8c0 1.7-.3 3-2.8 3"
      />
    </>
  ),
  // A cylinder with a lightning bolt.
  cache: (
    <>
      <Cylinder />
      <path className="ki-f" d="M26.5 18 17.5 30h6l-2 10 9-13h-6z" />
    </>
  ),
  // A cylinder with a magnifier over it.
  "search-index": (
    <>
      <Cylinder />
      <circle className="ki-h" cx="31" cy="31" r="7.5" />
      <path className="ki-o" d="m36.5 36.5 6 6" />
    </>
  ),
  // A bucket with a file sticking out.
  "object-storage": (
    <>
      <path className="ki-h" d="M17 4h10l4 4v10H17z" />
      <path className="ki-t" d="M8 14l3.5 27.5c.3 1.5 1.5 2.5 3 2.5h19c1.5 0 2.7-1 3-2.5L40 14" />
      <ellipse className="ki-h" cx="24" cy="14" rx="16" ry="4.5" />
      <path className="ki-o" d="M14 27h20" />
    </>
  ),
  // A cylinder with a bar chart.
  "data-warehouse": (
    <>
      <Cylinder />
      <rect className="ki-f" x="15.5" y="28" width="4.5" height="8" rx="1" />
      <rect className="ki-f" x="21.75" y="23" width="4.5" height="13" rx="1" />
      <rect className="ki-f" x="28" y="19" width="4.5" height="17" rx="1" />
    </>
  ),
  // A drive with a folder tab.
  "file-system": (
    <>
      <path className="ki-h" d="M8 16v-6a2 2 0 0 1 2-2h8l3 3h10v5" />
      <rect className="ki-t" x="4" y="16" width="40" height="22" rx="4" />
      <path className="ki-o" d="M10 31h16" />
      <circle className="ki-f" cx="37" cy="31" r="2.2" />
    </>
  ),
} satisfies Partial<Record<ComponentKind, ReactElement>>
