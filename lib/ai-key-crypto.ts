import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

// Encryption of users' AI provider keys at rest (spec 45). AES-256-GCM with a
// random 12-byte IV and a 16-byte auth tag, under `AI_KEYS_ENCRYPTION_KEY`
// (32 bytes, base64). Used by the API (save) and the Trigger.dev tasks
// (decrypt in memory for one run), so no `server-only`.
//
// Stored form: `v1:<iv>:<tag>:<ciphertext>` (base64 parts). The version
// prefix names the key that encrypted it, so a later rotation can add `v2`
// with a new key and keep reading `v1` until every row is re-encrypted.
// The key can't be hashed like a password: it is sent to the provider on
// every run.

const VERSION = "v1"
const ALGORITHM = "aes-256-gcm"
const IV_BYTES = 12
const TAG_BYTES = 16
const KEY_BYTES = 32

/** The encryption key is missing or malformed (a configuration error). */
export class AiKeyConfigError extends Error {
  constructor() {
    super("AI_KEYS_ENCRYPTION_KEY must be set to 32 bytes encoded in base64")
  }
}

/** A stored key could not be decrypted: tampered, truncated or another key. */
export class AiKeyDecryptError extends Error {
  constructor() {
    super("The stored AI key could not be decrypted")
  }
}

function encryptionKey(secret = process.env.AI_KEYS_ENCRYPTION_KEY): Buffer {
  const key = secret ? Buffer.from(secret, "base64") : Buffer.alloc(0)
  if (key.length !== KEY_BYTES) throw new AiKeyConfigError()
  return key
}

/** Encrypts an API key for storage. `secret` overrides the environment (checks). */
export function encryptAiKey(plaintext: string, secret?: string): string {
  const key = encryptionKey(secret)
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES })
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv, tag, ciphertext]
    .map((part) => (typeof part === "string" ? part : part.toString("base64")))
    .join(":")
}

/**
 * Decrypts a stored key. Throws `AiKeyDecryptError` when the value was
 * changed in any way (GCM checks the auth tag), never returning garbage.
 */
export function decryptAiKey(stored: string, secret?: string): string {
  const key = encryptionKey(secret)
  const parts = stored.split(":")
  if (parts.length !== 4 || parts[0] !== VERSION) throw new AiKeyDecryptError()
  const [iv, tag, ciphertext] = parts.slice(1).map((part) => Buffer.from(part, "base64"))
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES || ciphertext.length === 0) {
    throw new AiKeyDecryptError()
  }
  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES })
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
  } catch {
    throw new AiKeyDecryptError()
  }
}

/** The last 4 characters of a key, shown as "…abcd". */
export function aiKeyHint(plaintext: string): string {
  return plaintext.slice(-4)
}
