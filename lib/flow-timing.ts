/**
 * Timing of a flow step (spec 47), shared by play mode and the animated
 * export: at 1×, the packet travels for 0.9 s and rests 0.5 s on arrival
 * (1.4 s a step); a two-way connection sends it back before the rest. Kept
 * free of other imports so the export's worker stays small.
 */

export const STEP_TRAVEL_MS = 900
export const STEP_PAUSE_MS = 500

export interface StepMotion {
  /** The travel goes against the drawn path (it runs target → source). */
  reversed: boolean
  /** The packet goes back after it arrives. */
  twoWay: boolean
  /** Extra rest after the packet arrives, to read the step (spec 47b scenarios). */
  readMs?: number
}

/** When, within a step (1× milliseconds), the packet has arrived for good. */
export function stepTravelMs(step: Pick<StepMotion, "twoWay">): number {
  return step.twoWay ? STEP_TRAVEL_MS * 2 : STEP_TRAVEL_MS
}

/**
 * A step's whole duration at 1×: 1.4 s, or 2.3 s when the packet goes back,
 * plus its reading time when it has one.
 */
export function stepDurationMs(step: Pick<StepMotion, "twoWay" | "readMs">): number {
  return stepTravelMs(step) + STEP_PAUSE_MS + (step.readMs ?? 0)
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

/**
 * Where the packet is along the drawn path (0 = its start, 1 = its end) at
 * a time in the step (1× milliseconds).
 */
export function packetProgress(step: StepMotion, ms: number): number {
  let along = easeInOut(clamp01(ms / STEP_TRAVEL_MS))
  if (step.twoWay && ms > STEP_TRAVEL_MS) {
    along = 1 - easeInOut(clamp01((ms - STEP_TRAVEL_MS) / STEP_TRAVEL_MS))
  }
  return step.reversed ? 1 - along : along
}

/** A replication's second packet trails the first by this share of the trip. */
export const REPLICATION_LAG = 0.18
