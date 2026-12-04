/** Error body shared by every API route: `{ error: string }`. */
export interface ApiErrorBody {
  error: string
}

export function jsonError(status: number, error: string): Response {
  return Response.json({ error } satisfies ApiErrorBody, { status })
}

export const unauthorized = () => jsonError(401, "Unauthorized")
export const forbidden = () => jsonError(403, "Forbidden")
export const notFound = () => jsonError(404, "Not found")
export const badRequest = (error: string) => jsonError(400, error)
export const conflict = (error: string) => jsonError(409, error)

/** The response for a failed ownership check (see `checkProjectOwnership`). */
export function ownershipError(check: "forbidden" | "not_found"): Response {
  return check === "forbidden" ? forbidden() : notFound()
}
