import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/app/generated/prisma/client";

// No `server-only`: Trigger.dev tasks build their own client with this
// (`trigger/spec/prisma.ts`). App code uses the shared one in `lib/prisma.ts`.

const ACCELERATE_PROTOCOL = "prisma+postgres://";

/** A Prisma client for `DATABASE_URL` (Accelerate URL or direct Postgres). */
export function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error("DATABASE_URL is not set.");
  }

  if (url.startsWith(ACCELERATE_PROTOCOL)) {
    return new PrismaClient({ accelerateUrl: url });
  }

  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
