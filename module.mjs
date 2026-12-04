// @ts-check
import { appRoot } from "@prisma/composer";
import ghostAiService from "./service.mjs";
import clerkNextjsService from "./.agents/skills/clerk-nextjs-patterns/templates/nextjs-basic-auth/service.mjs";
import clerkNextjs2Service from "./.claude/skills/clerk-nextjs-patterns/templates/nextjs-basic-auth/service.mjs";

export default appRoot("ghost-ai", ({ provision }) => {
  provision(ghostAiService, { id: "ghostai" });
  provision(clerkNextjsService, { id: "clerknextjs" });
  provision(clerkNextjs2Service, { id: "clerknextjs2" });
});
