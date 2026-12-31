import type { PrismaClient } from "@/app/generated/prisma/client"
import { mergeFlowSets } from "@/lib/lld/flows"
import {
  isDesignType,
  parseDesignBasis,
  parseStoredDesign,
  parseStoredFlowSet,
  type ComponentDesignDoc,
  type DesignBasis,
  type DesignFlow,
  type DesignFlowSet,
  type DesignType,
} from "@/lib/lld/schema"
import { deleteLldBlobs, readLldJson, uploadDesignJson, uploadFlowSetJson } from "@/lib/lld/storage"

// Low-level design records (spec 53): Prisma metadata plus Blob documents.
// Shared by the `generate-lld` task (its own Prisma client), the routes (the
// app's client), the build pack task and the spec task. No `server-only`.

/** The latest design of a component, as listed (no blob URL for clients). */
export interface DesignRecord {
  id: string
  nodeId: string
  designType: DesignType
  basis: DesignBasis | null
  basisHash: string
  filePath: string
  createdAt: Date
}

/** The latest design record of each component of a project, newest first. */
export async function latestDesignRecords(prisma: PrismaClient, projectId: string): Promise<DesignRecord[]> {
  const rows = await prisma.componentDesign.findMany({
    where: { projectId },
    orderBy: [{ nodeId: "asc" }, { createdAt: "desc" }],
    distinct: ["nodeId"],
    select: { id: true, nodeId: true, designType: true, basis: true, basisHash: true, filePath: true, createdAt: true },
  })
  return rows
    .flatMap((row) =>
      isDesignType(row.designType)
        ? [{ ...row, designType: row.designType, basis: parseDesignBasis(row.basis) }]
        : [],
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
}

/** A design record of the project by ID (any version), or null. */
export function findDesignRecord(prisma: PrismaClient, projectId: string, designId: string) {
  return prisma.componentDesign.findFirst({
    where: { id: designId, projectId },
    select: { id: true, nodeId: true, designType: true, filePath: true, createdAt: true },
  })
}

/** A stored design document, validated, or null when missing or invalid. */
export async function readDesignDoc(filePath: string): Promise<ComponentDesignDoc | null> {
  return parseStoredDesign(await readLldJson(filePath))
}

/** The latest documents of every designed component, with their records; invalid ones are skipped. */
export async function readLatestDesigns(
  prisma: PrismaClient,
  projectId: string,
): Promise<Array<{ record: DesignRecord; doc: ComponentDesignDoc }>> {
  const records = await latestDesignRecords(prisma, projectId)
  const docs = await Promise.all(records.map((record) => readDesignDoc(record.filePath).catch(() => null)))
  return records.flatMap((record, index) => {
    const doc = docs[index]
    return doc ? [{ record, doc }] : []
  })
}

/** The project's latest flow set record, or null. */
export function latestFlowSetRecord(prisma: PrismaClient, projectId: string) {
  return prisma.designFlowSet.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, flowCount: true, filePath: true, createdAt: true },
  })
}

/** The project's latest flows, validated, or null. */
export async function readLatestFlowSet(prisma: PrismaClient, projectId: string): Promise<DesignFlowSet | null> {
  const record = await latestFlowSetRecord(prisma, projectId)
  if (!record) return null
  return parseStoredFlowSet(await readLldJson(record.filePath))
}

async function removeIfUnrecorded(
  check: () => Promise<boolean>,
  filePath: string,
  warn: (message: string, details: Record<string, unknown>) => void,
): Promise<void> {
  try {
    if (await check()) return
  } catch (error) {
    warn("Checking for the design record failed; keeping its blob", { error: errorMessage(error) })
    return
  }
  await deleteLldBlobs([filePath]).catch((error: unknown) =>
    warn("Removing an unrecorded design blob failed", { error: errorMessage(error) }),
  )
}

export type Warn = (message: string, details: Record<string, unknown>) => void

/**
 * Stores one design: the document in Blob, then one `ComponentDesign`
 * record. If the record cannot be written, the blob is removed once a lookup
 * confirms no record exists (the spec rule, spec 28). Returns the design ID.
 */
export async function saveDesignRecord(
  prisma: PrismaClient,
  input: { projectId: string; userId: string; doc: ComponentDesignDoc; basis: DesignBasis; basisHash: string },
  warn: Warn,
): Promise<string> {
  const designId = crypto.randomUUID()
  const filePath = await uploadDesignJson(input.projectId, input.doc.nodeId, designId, input.doc)
  try {
    await prisma.componentDesign.create({
      data: {
        id: designId,
        projectId: input.projectId,
        nodeId: input.doc.nodeId,
        designType: input.doc.designType,
        basis: input.basis,
        basisHash: input.basisHash,
        filePath,
        createdBy: input.userId,
      },
      select: { id: true },
    })
  } catch (error) {
    await removeIfUnrecorded(
      async () => (await prisma.componentDesign.findUnique({ where: { id: designId }, select: { id: true } })) !== null,
      filePath,
      warn,
    )
    throw error
  }
  return designId
}

/**
 * Saves a run's flows: reads the latest set again just before saving and
 * merges by key (`mergeFlowSets`), so two runs at once rarely lose each
 * other's work. Returns the saved set's flow count.
 */
export async function saveFlowSetRecord(
  prisma: PrismaClient,
  input: { projectId: string; flows: DesignFlow[]; removedKeys: Set<string> },
  warn: Warn,
): Promise<number> {
  const latest = await readLatestFlowSet(prisma, input.projectId)
  const merged = mergeFlowSets(latest, input.flows, input.removedKeys)
  const setId = crypto.randomUUID()
  const filePath = await uploadFlowSetJson(input.projectId, setId, merged)
  try {
    await prisma.designFlowSet.create({
      data: { id: setId, projectId: input.projectId, flowCount: merged.flows.length, filePath },
      select: { id: true },
    })
  } catch (error) {
    await removeIfUnrecorded(
      async () => (await prisma.designFlowSet.findUnique({ where: { id: setId }, select: { id: true } })) !== null,
      filePath,
      warn,
    )
    throw error
  }
  return merged.flows.length
}

/** Deletes every design of a component (records and blobs). Returns how many went. */
export async function deleteComponentDesigns(prisma: PrismaClient, projectId: string, nodeId: string): Promise<number> {
  const rows = await prisma.componentDesign.findMany({ where: { projectId, nodeId }, select: { id: true, filePath: true } })
  if (rows.length === 0) return 0
  await prisma.componentDesign.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } })
  // Records first: a blob left behind is an orphan, never a broken design.
  await deleteLldBlobs(rows.map((row) => row.filePath)).catch(() => {})
  return rows.length
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
