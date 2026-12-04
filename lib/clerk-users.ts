import "server-only"

import { clerkClient } from "@clerk/nextjs/server"

import type { CollaboratorRecord } from "@/lib/collaborators"
import type { Collaborator } from "@/types/collaborator"

/** Clerk's `emailAddress` filter accepts at most 100 addresses per request. */
const CLERK_EMAIL_BATCH = 100

interface ClerkProfile {
  name: string | null
  imageUrl: string
}

/** Clerk profiles keyed by lowercased email address. */
async function findClerkProfiles(
  emails: string[],
): Promise<Map<string, ClerkProfile>> {
  const profiles = new Map<string, ClerkProfile>()
  const client = await clerkClient()

  for (let start = 0; start < emails.length; start += CLERK_EMAIL_BATCH) {
    const batch = emails.slice(start, start + CLERK_EMAIL_BATCH)
    const { data: users } = await client.users.getUserList({
      emailAddress: batch,
      limit: batch.length,
    })
    for (const user of users) {
      const profile: ClerkProfile = {
        name: user.fullName ?? user.username ?? null,
        imageUrl: user.imageUrl,
      }
      for (const address of user.emailAddresses) {
        profiles.set(address.emailAddress.toLowerCase(), profile)
      }
    }
  }
  return profiles
}

/**
 * Adds Clerk display names and avatars to collaborator records. Emails with
 * no Clerk user, or a failed Clerk lookup, fall back to the email alone.
 */
export async function enrichCollaborators(
  records: CollaboratorRecord[],
): Promise<Collaborator[]> {
  let profiles = new Map<string, ClerkProfile>()
  if (records.length > 0) {
    try {
      profiles = await findClerkProfiles(records.map((record) => record.email))
    } catch (error) {
      console.error("Clerk collaborator lookup failed", error)
    }
  }

  return records.map(({ id, email }) => {
    const profile = profiles.get(email.toLowerCase())
    return {
      id,
      email,
      name: profile?.name ?? null,
      imageUrl: profile?.imageUrl ?? null,
    }
  })
}
