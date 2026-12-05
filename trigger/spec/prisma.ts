import type { PrismaClient } from "@/app/generated/prisma/client"
import { createPrismaClient } from "@/lib/prisma-client"

// Task code cannot import `lib/prisma.ts` (`server-only`), so tasks get their
// own client, created on first use and reused by later runs on the same worker.

let client: PrismaClient | undefined

export function getTaskPrisma(): PrismaClient {
  client ??= createPrismaClient()
  return client
}
