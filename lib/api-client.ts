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

/** A response with a success status but a body the client cannot read. */
export class UnexpectedResponseError extends Error {
  constructor() {
    super("Unexpected response from the server")
  }
}

/**
 * Why a request failed, so the UI can pick its own (translated) wording:
 * the HTTP status the API answered, `network` when no answer came back
 * (`fetch` rejects with a TypeError), `unexpected` for an unreadable success,
 * `unknown` otherwise. API `{ error }` texts are English and never shown.
 */
export type RequestFailure = number | "network" | "unexpected" | "unknown"

export function requestFailure(error: unknown): RequestFailure {
  if (error instanceof ApiError) return error.status
  if (error instanceof UnexpectedResponseError) return "unexpected"
  if (error instanceof TypeError) return "network"
  return "unknown"
}
