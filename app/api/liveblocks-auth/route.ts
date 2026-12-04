import { badRequest, forbidden, jsonError, unauthorized } from "@/lib/api-response"
import { getCursorColor } from "@/lib/cursor-colors"
import { ensureProjectRoom, getLiveblocks } from "@/lib/liveblocks"
import {
  getCurrentIdentity,
  getCurrentProfile,
  getProjectAccess,
} from "@/lib/project-access"
import { parseLiveblocksAuthInput } from "@/lib/project-input"

/**
 * Issues a Liveblocks session token for one project room. Body: `{ room }`,
 * where the room ID is the project ID. Owner or collaborator only (else 403);
 * the room is created on first use. The session carries the user's name,
 * avatar and cursor color.
 */
export async function POST(request: Request) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseLiveblocksAuthInput(request)
  if (!input.ok) return badRequest(input.error)

  const { room: projectId } = input.value
  const access = await getProjectAccess(projectId, identity)
  if (!access) return forbidden()

  const profile = await getCurrentProfile()
  if (!profile) return unauthorized()

  try {
    await ensureProjectRoom(projectId)

    const session = getLiveblocks().prepareSession(identity.userId, {
      userInfo: {
        name: profile.name,
        avatar: profile.imageUrl,
        color: getCursorColor(identity.userId),
      },
    })
    session.allow(projectId, session.FULL_ACCESS)

    const { status, body } = await session.authorize()
    return new Response(body, {
      status,
      headers: { "Content-Type": "application/json" },
    })
  } catch (error) {
    console.error("Liveblocks authorization failed", error)
    return jsonError(502, "Could not connect to the collaboration service")
  }
}
