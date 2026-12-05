/** An HTTP error answered by the API (as opposed to a transport failure). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

/**
 * Sends a JSON request to the app's API. Throws `ApiError` with the API's
 * `{ error }` message on an HTTP error; transport failures throw as `fetch` does.
 */
export async function requestApi(
  url: string,
  init: { method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown }
): Promise<unknown> {
  const response = await fetch(url, {
    method: init.method,
    headers:
      init.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : `Request failed (${response.status})`
    throw new ApiError(message, response.status)
  }
  return data
}
