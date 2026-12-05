import "server-only"

import { prisma } from "@/lib/prisma"

/** Records a Trigger.dev run started by `userId` for `projectId`. */
export function createTaskRun(runId: string, projectId: string, userId: string) {
  return prisma.taskRun.create({
    data: { runId, projectId, userId },
    select: { runId: true },
  })
}

/** Whether `userId` started the run `runId`. */
export async function isTaskRunOwner(
  runId: string,
  userId: string,
): Promise<boolean> {
  const run = await prisma.taskRun.findUnique({
    where: { runId },
    select: { userId: true },
  })
  return run?.userId === userId
}
