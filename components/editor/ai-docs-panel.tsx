"use client"

import { AiBuildPacksSection } from "@/components/editor/ai-build-packs-section"
import { AiDesignsSection } from "@/components/editor/ai-designs-section"
import { AiSpecsSection } from "@/components/editor/ai-specs-section"
import { ConnectAiCard } from "@/components/editor/connect-ai-card"
import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { BuildPackRun } from "@/hooks/use-build-pack-run"
import type { SpecRun } from "@/hooks/use-spec-run"
import type { BuildPackAnswers } from "@/lib/build-pack-input"

interface AiDocsPanelProps {
  projectId: string
  specRun: SpecRun
  buildPackRun: BuildPackRun
  loadBuildPackAnswers: () => Promise<BuildPackAnswers>
  isQuestionnaireOpen: boolean
  onQuestionnaireOpenChange: (open: boolean) => void
  previewSpecId?: string | null
  previewPackId?: string | null
}

/**
 * The AI sidebar's Docs tab (spec 46; Specs before): "Technical specs"
 * (unchanged), "Build packs" and "Low-level design" (spec 53), one
 * scrolling column. Without an AI
 * connection, "Connect your AI" replaces both generate actions (spec 45);
 * the lists stay readable.
 */
export function AiDocsPanel({
  projectId,
  specRun,
  buildPackRun,
  loadBuildPackAnswers,
  isQuestionnaireOpen,
  onQuestionnaireOpenChange,
  previewSpecId = null,
  previewPackId = null,
}: AiDocsPanelProps) {
  const { isDisconnected } = useAiConnection()
  return (
    <ScrollArea className="min-h-0 flex-1">
      {isDisconnected && !specRun.isRunning && !buildPackRun.isRunning && <ConnectAiCard />}
      <div className="flex flex-col gap-6 p-3">
        <AiSpecsSection projectId={projectId} specRun={specRun} previewSpecId={previewSpecId} />
        <AiBuildPacksSection
          projectId={projectId}
          buildPackRun={buildPackRun}
          loadAnswers={loadBuildPackAnswers}
          isQuestionnaireOpen={isQuestionnaireOpen}
          onQuestionnaireOpenChange={onQuestionnaireOpenChange}
          previewPackId={previewPackId}
        />
        <AiDesignsSection />
      </div>
    </ScrollArea>
  )
}
