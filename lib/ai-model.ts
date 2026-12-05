import { google } from "@ai-sdk/google";

// The one place the AI model is chosen. Trigger.dev tasks import from here.
// Development uses Gemini's free tier. The Google provider reads
// GOOGLE_GENERATIVE_AI_API_KEY (set it in .env.local and in the Trigger.dev
// dashboard's environment variables).
//
// To switch to Claude later: import { anthropic } from "@ai-sdk/anthropic",
// set AI_MODEL_ID to a Claude model (e.g. "claude-opus-5-5") and use
// anthropic(AI_MODEL_ID); the provider reads ANTHROPIC_API_KEY.
export const AI_MODEL_ID = "gemini-flash-latest";

export const aiModel = google(AI_MODEL_ID);
