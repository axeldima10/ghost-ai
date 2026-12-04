import "server-only"

import { auth, currentUser } from "@clerk/nextjs/server"
import { cache } from "react"

import {
  findAccessibleProject,
  listOwnedProjects,
  listSharedProjects,
} from "@/lib/projects"
import type { EditorProjects, ProjectSummary } from "@/types/project"

interface EditorUser {
  userId: string
  /** Verified email addresses; collaborators are matched by email. */
  emails: string[]
}

/**
 * The signed-in user; redirects signed-out requests to sign-in. Cached per
 * request, so a page that needs both helpers below looks the user up once.
 */
const getEditorUser = cache(async (): Promise<EditorUser> => {
  const { userId } = await auth.protect()
  const user = await currentUser()
  const emails =
    user?.emailAddresses
      .filter((address) => address.verification?.status === "verified")
      .map((address) => address.emailAddress) ?? []
  return { userId, emails }
})

function toSummary({ id, name }: ProjectSummary): ProjectSummary {
  return { id, name }
}

/** Owned and shared projects for the editor sidebar, fetched server-side. */
export async function getEditorProjects(): Promise<EditorProjects> {
  const { userId, emails } = await getEditorUser()
  const [owned, shared] = await Promise.all([
    listOwnedProjects(userId),
    listSharedProjects(userId, emails),
  ])
  return {
    ownedProjects: owned.map(toSummary),
    sharedProjects: shared.map(toSummary),
  }
}

/** A project the signed-in user owns or collaborates on, else null. */
export async function getEditorProject(
  projectId: string
): Promise<ProjectSummary | null> {
  const { userId, emails } = await getEditorUser()
  const project = await findAccessibleProject(projectId, userId, emails)
  return project && toSummary(project)
}
