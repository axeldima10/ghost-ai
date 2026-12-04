import "server-only"

import { auth, currentUser } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { cache } from "react"

import { signInUrl } from "@/lib/auth-routes"
import { findAccessibleProject } from "@/lib/projects"
import type { ProjectSummary } from "@/types/project"

/** The signed-in Clerk user, as far as project access is concerned. */
export interface CurrentIdentity {
  userId: string
  /** Verified primary email address; collaborators are matched by it. */
  primaryEmail: string | null
}

/**
 * The signed-in user's identity, or null when signed out. Cached per request,
 * so a page that checks access and lists projects looks the user up once.
 */
export const getCurrentIdentity = cache(
  async (): Promise<CurrentIdentity | null> => {
    const { userId } = await auth()
    if (!userId) return null

    const user = await currentUser()
    const primary = user?.primaryEmailAddress
    const primaryEmail =
      primary?.verification?.status === "verified" ? primary.emailAddress : null
    return { userId, primaryEmail }
  },
)

/** The signed-in user's identity; redirects signed-out requests to sign-in. */
export async function requireIdentity(): Promise<CurrentIdentity> {
  const identity = await getCurrentIdentity()
  if (!identity) redirect(signInUrl)
  return identity
}

/** Emails to match collaborator records against. */
export function collaboratorEmails({ primaryEmail }: CurrentIdentity): string[] {
  return primaryEmail ? [primaryEmail] : []
}

/** How the signed-in user can access a project. */
export type ProjectRole = "owner" | "collaborator"

export interface ProjectAccess {
  project: ProjectSummary
  role: ProjectRole
}

/**
 * The project and the user's role if `identity` owns it or is a collaborator
 * on it. Returns null both for projects that do not exist and for projects
 * the user cannot open, so callers cannot tell the two apart.
 */
export async function getProjectAccess(
  projectId: string,
  identity: CurrentIdentity,
): Promise<ProjectAccess | null> {
  const project = await findAccessibleProject(
    projectId,
    identity.userId,
    collaboratorEmails(identity),
  )
  if (!project) return null
  return {
    project: { id: project.id, name: project.name },
    role: project.ownerId === identity.userId ? "owner" : "collaborator",
  }
}
