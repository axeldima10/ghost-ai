"use client"

import { HomeEmptyState } from "@/components/home/home-empty-state"
import { HomeGreeting } from "@/components/home/home-greeting"
import { PromptBox } from "@/components/home/prompt-box"
import { QuickStarts } from "@/components/home/quick-starts"
import { RecentProjects } from "@/components/home/recent-projects"
import { Backdrop } from "@/components/shell/backdrop"
import { useLandingTemplate } from "@/hooks/use-landing-template"
import type { EditorProjects } from "@/types/project"

interface EditorHomeProps extends EditorProjects {
  /** The signed-in user's first name for the greeting, if Clerk has one. */
  firstName: string | null
}

/**
 * The projects home (/editor): greeting, "Describe a system" prompt, quick
 * starts, then recent projects (or a first-time empty state).
 */
export function EditorHome({
  ownedProjects,
  sharedProjects,
  firstName,
}: EditorHomeProps) {
  useLandingTemplate()
  const hasProjects = ownedProjects.length + sharedProjects.length > 0

  return (
    <div className="scrollbar-thin relative isolate h-full overflow-y-auto">
      <Backdrop />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-10 pb-16 sm:px-6 sm:pt-16">
        <div className="enter mx-auto flex w-full max-w-2xl flex-col items-center gap-6">
          <HomeGreeting firstName={firstName} />
          <PromptBox />
        </div>
        <QuickStarts staggerFrom={1} />
        {hasProjects ? (
          <RecentProjects
            ownedProjects={ownedProjects}
            sharedProjects={sharedProjects}
            staggerFrom={5}
          />
        ) : (
          <HomeEmptyState />
        )}
      </div>
    </div>
  )
}
