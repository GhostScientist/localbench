/**
 * Compute SHA-256 hash of a string using Web Crypto API
 */
export async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(text)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  return hashHex
}

/**
 * Compute SHA-256 hash of an object (JSON serialized)
 */
export async function hashObject(obj: unknown): Promise<string> {
  const json = JSON.stringify(obj, Object.keys(obj as object).sort())
  return sha256(json)
}
