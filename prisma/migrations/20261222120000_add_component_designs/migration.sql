-- Spec 53: low-level designs (metadata only; the documents live in Vercel Blob).
-- CreateTable
CREATE TABLE "ComponentDesign" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "designType" TEXT NOT NULL,
    "basis" JSONB NOT NULL,
    "basisHash" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComponentDesign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesignFlowSet" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "flowCount" INTEGER NOT NULL,
    "filePath" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesignFlowSet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ComponentDesign_projectId_nodeId_createdAt_idx" ON "ComponentDesign"("projectId", "nodeId", "createdAt");

-- CreateIndex
CREATE INDEX "ComponentDesign_projectId_createdAt_idx" ON "ComponentDesign"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "DesignFlowSet_projectId_createdAt_idx" ON "DesignFlowSet"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "ComponentDesign" ADD CONSTRAINT "ComponentDesign_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignFlowSet" ADD CONSTRAINT "DesignFlowSet_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
