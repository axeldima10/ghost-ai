-- Spec 46: build packs (metadata only; the zip lives in Vercel Blob).
-- CreateEnum
CREATE TYPE "BuildPackLayout" AS ENUM ('split', 'single');

-- CreateTable
CREATE TABLE "BuildPack" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "layout" "BuildPackLayout" NOT NULL,
    "answers" JSONB NOT NULL,
    "fileCount" INTEGER NOT NULL,
    "filePath" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuildPack_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BuildPack_projectId_createdAt_idx" ON "BuildPack"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "BuildPack" ADD CONSTRAINT "BuildPack_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
