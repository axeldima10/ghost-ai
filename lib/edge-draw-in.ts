/** A CSS time ("250ms", "0.25s") in milliseconds; null when it is not one. */
export function cssTimeToMs(value: string): number | null {
  const time = value.trim()
  const amount = Number.parseFloat(time)
  if (!Number.isFinite(amount)) return null
  if (time.endsWith("ms")) return amount
  if (time.endsWith("s")) return amount * 1000
  return null
}

/**
 * A new connection draws itself (spec 43): each visible stroke of the edge
 * animates its `stroke-dashoffset` from its full length to 0 over
 * `--duration-draw` (eased `--ease-out-expo`), with the Web Animations API,
 * so the edge's own dash pattern (async, dotted…) comes back as soon as it
 * ends. Nothing happens with reduced motion.
 */
export function drawEdgeIn(group: SVGGElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  const tokens = getComputedStyle(group)
  // Browsers may serialize the token in seconds ("0.25s").
  const duration = cssTimeToMs(tokens.getPropertyValue("--duration-draw")) ?? 250
  const easing = tokens.getPropertyValue("--ease-out-expo").trim() || "ease-out"
  const paths = group.querySelectorAll<SVGPathElement>(
    "path:not(.react-flow__edge-interaction)",
  )
  for (const path of paths) {
    const length = path.getTotalLength()
    if (!length) continue
    path.animate(
      [
        { strokeDasharray: `${length} ${length}`, strokeDashoffset: length },
        { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0 },
      ],
      { duration, easing },
    )
  }
}
