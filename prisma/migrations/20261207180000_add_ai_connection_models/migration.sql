-- Spec 45a: saved OpenAI-compatible model IDs and a default effort.
-- AlterTable
ALTER TABLE "AiConnection" ADD COLUMN     "effort" TEXT,
ADD COLUMN     "models" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Existing OpenAI-compatible connections keep their model as the first saved ID.
UPDATE "AiConnection" SET "models" = ARRAY["modelId"] WHERE "provider" = 'openai-compatible';
