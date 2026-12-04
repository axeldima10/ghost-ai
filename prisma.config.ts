import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Same precedence as Next.js: values in .env.local win over .env, so the CLI
// migrates the database the app connects to.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
