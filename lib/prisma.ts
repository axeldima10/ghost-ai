import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/app/generated/prisma/client";

const ACCELERATE_PROTOCOL = "prisma+postgres://";

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error("DATABASE_URL is not set.");
  }

  if (url.startsWith(ACCELERATE_PROTOCOL)) {
    return new PrismaClient({ accelerateUrl: url });
  }

  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Reuse one client across hot reloads instead of opening a new pool each time.
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
