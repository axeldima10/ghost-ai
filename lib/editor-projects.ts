import "server-only"

import {
  collaboratorEmails,
  type CurrentIdentity,
} from "@/lib/project-access"
import { listOwnedProjects, listSharedProjects } from "@/lib/projects"
import type { EditorProjects, ProjectSummary } from "@/types/project"

function toSummary({ id, name }: ProjectSummary): ProjectSummary {
  return { id, name }
}

/** Owned and shared projects for the editor sidebar, fetched server-side. */
export async function getEditorProjects(
  identity: CurrentIdentity,
): Promise<EditorProjects> {
  const [owned, shared] = await Promise.all([
    listOwnedProjects(identity.userId),
    listSharedProjects(identity.userId, collaboratorEmails(identity)),
  ])
  return {
    ownedProjects: owned.map(toSummary),
    sharedProjects: shared.map(toSummary),
  }
}
