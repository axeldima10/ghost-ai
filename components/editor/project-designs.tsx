"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { useReactFlow, useStoreApi } from "@xyflow/react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { useAiActivity } from "@/components/editor/ai-activity"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { useCanvasSelection } from "@/hooks/use-canvas-selection"
import { useLldRun, type LldRun, type LldRunRequest } from "@/hooks/use-lld-run"
import { useDesignFlows, useProjectDesignList } from "@/hooks/use-project-designs"
import { isComponentNode } from "@/lib/canvas-nodes"
import { designBasisOf, designFreshness, type DesignChange } from "@/lib/lld/basis"
import { designableComponents, lldCanvasOf, type LldCanvas, type LldComponent } from "@/lib/lld/canvas"
import { relinkFlow } from "@/lib/lld/flows"
import type { DesignFlow } from "@/lib/lld/schema"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"
import type { DesignList, DesignSummary } from "@/types/designs"

// Low-level designs in the workspace (spec 53): the project's design list,
// the live canvas as designs see it (components and connections, no
// positions), each component's status against it, the shared run, the
// design view and the "Design components…" dialog. The canvas badge, the
// properties panel, the design view, the Docs tab and the palette read it.

/** What the designs need from the live canvas: no positions, so drags never re-render. */
interface LiveDesignCanvas {
  nodes: Array<Pick<CanvasNode, "id" | "type" | "data">>
  edges: Array<Pick<CanvasEdge, "id" | "source" | "target" | "data">>
}

export type DesignState = "none" | "fresh" | "stale" | "designing"

export interface ComponentDesignStatus {
  state: DesignState
  summary: DesignSummary | null
  /** Why it is out of date (empty otherwise). */
  changes: DesignChange[]
}

/** What the canvas sync registers so the design view can point at the canvas. */
interface CanvasPointer {
  selectConnection: (edgeId: string) => void
  selectComponent: (nodeId: string) => void
}

export interface ProjectDesigns {
  projectId: string
  list: DesignList
  isLoading: boolean
  hasError: boolean
  reload: () => void
  /** The live canvas as designs see it; null until the canvas has loaded. */
  canvas: LldCanvas | null
  /** Live components that can be designed, in canvas order. */
  designable: LldComponent[]
  /** The project's flows, their steps matched to the live canvas; null while loading or on failure. */
  flows: DesignFlow[] | null
  flowsFailed: boolean
  /** Designs whose component is no longer on the canvas. */
  removed: DesignSummary[]
  statusOf: (nodeId: string) => ComponentDesignStatus
  counts: { designable: number; designed: number; stale: number }
  run: LldRun
  /** Starts a run, asking for an AI connection first when there is none. */
  design: (request: LldRunRequest) => void
  /** Starts a run now (the caller checked the connection); resolves null when it started, else why not. */
  startRun: (request: LldRunRequest) => Promise<string | null>
  /** Opens "Design components…", asking for an AI connection first. */
  openDialog: () => void
  openNodeId: string | null
  openDesign: (nodeId: string) => void
  closeDesign: () => void
  /** The single selected component, for the palette's "Design this component". */
  selectedComponentId: string | null
  isDialogOpen: boolean
  setDialogOpen: (open: boolean) => void
  pointAtConnection: (edgeId: string) => void
  pointAtComponent: (nodeId: string) => void
  /** Internal: the canvas sync pushes the live canvas and the selection. */
  setLiveCanvas: (canvas: LiveDesignCanvas) => void
  setSelectedComponentId: (nodeId: string | null) => void
  setCanvasPointer: (pointer: CanvasPointer | null) => void
}

const ProjectDesignsContext = createContext<ProjectDesigns | null>(null)

/** The workspace's designs; null outside a workspace (template previews, the home page). */
export function useProjectDesigns(): ProjectDesigns | null {
  return use(ProjectDesignsContext)
}

const NO_STATUS: ComponentDesignStatus = { state: "none", summary: null, changes: [] }

interface ProjectDesignsProviderProps {
  projectId: string
  children: ReactNode
}

export function ProjectDesignsProvider({ projectId, children }: ProjectDesignsProviderProps) {
  const { requireConnection } = useAiConnection()
  const run = useLldRun(projectId)
  // Our run ending reloads the list (`DesignFeedListener` reloads on others).
  const designList = useProjectDesignList(projectId, run.endedRunId ?? "")
  const { list } = designList
  const [live, setLive] = useState<LiveDesignCanvas | null>(null)
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null)
  const [openNodeId, setOpenNodeId] = useState<string | null>(null)
  const [isDialogOpen, setDialogOpen] = useState(false)
  const pointer = useRef<CanvasPointer | null>(null)
  // When the followed run started: a design saved after it is not "designing" any more.
  const [runStartedAt, setRunStartedAt] = useState(0)

  const canvas = useMemo(() => (live ? lldCanvasOf(live.nodes, live.edges) : null), [live])
  const flowsState = useDesignFlows(projectId, list.flows?.setId ?? null)
  const storedFlows = flowsState.status === "ready" ? flowsState.value.flows : null
  const flows = useMemo(
    () => (storedFlows && canvas ? storedFlows.map((flow) => relinkFlow(flow, canvas)) : storedFlows),
    [storedFlows, canvas],
  )
  const designable = useMemo(() => (canvas ? designableComponents(canvas) : []), [canvas])

  const statuses = useMemo(() => {
    const map = new Map<string, ComponentDesignStatus>()
    if (!live) return map
    for (const summary of list.components) {
      const freshness = designFreshness(summary, designBasisOf(live.nodes, live.edges, summary.nodeId))
      if (freshness.state === "removed") continue
      map.set(summary.nodeId, {
        state: freshness.state,
        summary,
        changes: freshness.state === "stale" ? freshness.changes : [],
      })
    }
    return map
  }, [list.components, live])

  const running = useMemo(() => new Set(run.runningNodeIds), [run.runningNodeIds])

  const statusOf = useCallback(
    (nodeId: string): ComponentDesignStatus => {
      const status = statuses.get(nodeId) ?? NO_STATUS
      if (running.has(nodeId)) {
        const savedSince = status.summary && Date.parse(status.summary.createdAt) >= runStartedAt
        if (!savedSince) return { ...status, state: "designing" }
      }
      return status
    },
    [statuses, running, runStartedAt],
  )

  const removed = useMemo(
    () => (canvas ? list.components.filter((summary) => !canvas.components.has(summary.nodeId)) : []),
    [canvas, list.components],
  )

  const counts = useMemo(() => {
    let designed = 0
    let stale = 0
    for (const component of designable) {
      const status = statuses.get(component.id)
      if (status) designed += 1
      if (status?.state === "stale") stale += 1
    }
    return { designable: designable.length, designed, stale }
  }, [designable, statuses])

  const { start } = run
  const startRun = useCallback(
    (request: LldRunRequest) => {
      setRunStartedAt(Date.now() - 2000)
      return start(request)
    },
    [start],
  )
  const design = useCallback(
    (request: LldRunRequest) => requireConnection(() => void startRun(request)),
    [requireConnection, startRun],
  )
  const openDialog = useCallback(() => requireConnection(() => setDialogOpen(true)), [requireConnection])

  const value = useMemo<ProjectDesigns>(
    () => ({
      projectId,
      list,
      isLoading: designList.isLoading,
      hasError: designList.hasError,
      reload: designList.reload,
      canvas,
      designable,
      flows,
      flowsFailed: flowsState.status === "error",
      removed,
      statusOf,
      counts,
      run,
      design,
      startRun,
      openDialog,
      openNodeId,
      openDesign: setOpenNodeId,
      closeDesign: () => setOpenNodeId(null),
      selectedComponentId,
      isDialogOpen,
      setDialogOpen,
      pointAtConnection: (edgeId) => pointer.current?.selectConnection(edgeId),
      pointAtComponent: (nodeId) => pointer.current?.selectComponent(nodeId),
      setLiveCanvas: setLive,
      setSelectedComponentId,
      setCanvasPointer: (next) => {
        pointer.current = next
      },
    }),
    [projectId, list, designList.isLoading, designList.hasError, designList.reload, canvas, designable, flows, flowsState.status, removed, statusOf, counts, run, design, startRun, openDialog, openNodeId, selectedComponentId, isDialogOpen],
  )

  return (
    <ProjectDesignsContext value={value}>
      {children}
    </ProjectDesignsContext>
  )
}

/**
 * "Designs ready — Open" once per finished run: the design itself after a
 * run of one component, else the AI sidebar's Docs tab (`onOpenDocs`).
 */
export function DesignReadyToast({ onOpenDocs }: { onOpenDocs: () => void }) {
  const t = useTranslations("designs.toasts")
  const designs = useProjectDesigns()
  const ready = designs?.run.ready ?? null
  const openDesign = designs?.openDesign
  const announced = useRef<string | null>(null)
  useEffect(() => {
    if (!ready || !openDesign || announced.current === ready.runId) return
    announced.current = ready.runId
    const only = ready.designed.length === 1 ? ready.designed[0] : null
    toast(ready.failed.length > 0 ? t("readyPartial", { failed: ready.failed.length }) : t("ready"), {
      action: { label: t("open"), onClick: () => (only ? openDesign(only) : onOpenDocs()) },
    })
  }, [ready, openDesign, onOpenDocs, t])
  return null
}

/**
 * Inside the room: reloads the list when the status feed says a design was
 * saved (`lldSaved`, written by whoever ran it), so every open client stays
 * current.
 */
export function DesignFeedListener() {
  const designs = useProjectDesigns()
  const { latest } = useAiActivity()
  const id = latest && latest.status.task === "lld" && latest.status.code === "lldSaved" ? latest.id : null
  const reload = designs?.reload
  const seen = useRef<string | null>(null)
  useEffect(() => {
    if (!id || seen.current === id) return
    seen.current = id
    reload?.()
  }, [id, reload])
  return null
}

function designKey(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): string {
  const parts: string[] = []
  for (const node of nodes) {
    if (!isComponentNode(node)) continue
    const { label, kind, tech, description } = node.data
    parts.push(`${node.id}\u0001${label}\u0001${kind ?? ""}\u0001${tech ?? ""}\u0001${description ?? ""}`)
  }
  parts.push("\u0002")
  for (const edge of edges) {
    const data = edge.data
    parts.push(`${edge.id}\u0001${edge.source}\u0001${edge.target}\u0001${data?.label ?? ""}\u0001${data?.protocol ?? ""}\u0001${data?.flow ?? ""}`)
  }
  return parts.join("\u0003")
}

/**
 * Inside the canvas (React Flow provider): pushes the live components and
 * connections to the designs when something a design depends on changes
 * (never on a drag), the single selected component, and how to point at the
 * canvas from the design view.
 */
export function DesignCanvasSync({ nodes, edges }: { nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[] }) {
  const designs = useProjectDesigns()
  const selection = useCanvasSelection()
  const store = useStoreApi()
  const reactFlow = useReactFlow()
  const key = designKey(nodes, edges)
  const latest = useRef({ nodes, edges })
  useEffect(() => {
    latest.current = { nodes, edges }
  })

  const setLiveCanvas = designs?.setLiveCanvas
  useEffect(() => {
    if (!setLiveCanvas) return
    const { nodes: current, edges: currentEdges } = latest.current
    setLiveCanvas({
      nodes: current.filter(isComponentNode).map((node) => ({ id: node.id, type: node.type, data: node.data })),
      edges: currentEdges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, data: edge.data })),
    })
  }, [key, setLiveCanvas])

  const single =
    selection.nodes.length === 1 && selection.edges.length === 0 && isComponentNode(selection.nodes[0])
      ? selection.nodes[0].id
      : null
  const setSelected = designs?.setSelectedComponentId
  useEffect(() => {
    setSelected?.(single)
  }, [single, setSelected])

  const setPointer = designs?.setCanvasPointer
  useEffect(() => {
    if (!setPointer) return
    setPointer({
      selectConnection: (edgeId) => {
        const edge = store.getState().edgeLookup.get(edgeId)
        if (!edge) return
        store.getState().resetSelectedElements()
        store.getState().addSelectedEdges([edgeId])
        void reactFlow.fitView({ nodes: [{ id: edge.source }, { id: edge.target }], duration: 300, padding: 0.4, maxZoom: 1.2 })
      },
      selectComponent: (nodeId) => {
        if (!store.getState().nodeLookup.has(nodeId)) return
        store.getState().resetSelectedElements()
        store.getState().addSelectedNodes([nodeId])
        void reactFlow.fitView({ nodes: [{ id: nodeId }], duration: 300, padding: 0.6, maxZoom: 1.2 })
      },
    })
    return () => setPointer(null)
  }, [setPointer, store, reactFlow])

  return null
}
