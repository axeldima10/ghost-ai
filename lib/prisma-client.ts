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

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: withExplicitSslMode(url) }),
  });
}

/** SSL modes `pg` 8 treats as aliases for `verify-full`. */
const VERIFY_FULL_ALIASES = new Set(["prefer", "require", "verify-ca"]);

/**
 * `pg` 8 verifies the certificate and host name for `sslmode=prefer`,
 * `require` and `verify-ca` (as `verify-full`) and warns that `pg` 9 will
 * weaken them to libpq's meaning. Asking for `verify-full` keeps today's
 * checks, now and after that upgrade, and silences the warning. A URL that
 * opts into libpq semantics (`uselibpqcompat=true`) is left alone.
 */
export function withExplicitSslMode(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString;
  }
  const mode = url.searchParams.get("sslmode");
  if (!mode || !VERIFY_FULL_ALIASES.has(mode)) return connectionString;
  if (url.searchParams.get("uselibpqcompat") === "true") return connectionString;
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}
