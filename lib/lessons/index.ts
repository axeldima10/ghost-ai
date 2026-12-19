/** Lessons (spec 47a): the format, the template lessons and matching. */
export * from "@/lib/lessons/types"
export { TEMPLATE_LESSONS } from "@/lib/lessons/templates"
export {
  ADDITIONS_STEP_ID,
  findLessons,
  hasLesson,
  learnedAt,
  lessonFrameAt,
  metricAt,
  type LessonEdge,
  type LessonFrame,
  type LessonNode,
  type ResolvedLesson,
  type ResolvedLessonStep,
} from "@/lib/lessons/match"
export { hopMessage, lessonTechnologies, type HopMessage, type TechnologyNode } from "@/lib/lessons/technologies"
export { TEMPLATE_SCENARIOS } from "@/lib/lessons/scenarios"
export { findScenarioFlows, playableFlows } from "@/lib/lessons/flows"
