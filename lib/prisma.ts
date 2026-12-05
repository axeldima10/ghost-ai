import "server-only";

import { PrismaClient } from "@/app/generated/prisma/client";
import { createPrismaClient } from "@/lib/prisma-client";

interface CachedPrisma {
  client: PrismaClient;
  /** The generated class the client was built from. */
  clientClass: typeof PrismaClient;
}

const globalForPrisma = globalThis as typeof globalThis & {
  prismaCache?: CachedPrisma;
};

// Reuse one client across hot reloads instead of opening a new pool each time,
// but only while the generated client is the same: after `prisma generate`
// (a new model, for example) the module is reloaded with a new class, and the
// old client would lack the new model's delegate.
const cached = globalForPrisma.prismaCache;
const isCurrent = cached?.clientClass === PrismaClient;

if (cached && !isCurrent) {
  void cached.client.$disconnect().catch(() => {});
}

export const prisma: PrismaClient =
  cached && isCurrent ? cached.client : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaCache = { client: prisma, clientClass: PrismaClient };
}
