import { logger, task } from "@trigger.dev/sdk";

// Smoke-test task to confirm the Trigger.dev setup. Replace with real tasks
// (AI design generation, spec generation) as those features land.
export const helloWorld = task({
  id: "hello-world",
  run: async (payload: { name: string }) => {
    logger.info("Running hello-world", { name: payload.name });
    return { message: `Hello ${payload.name}!` };
  },
});
