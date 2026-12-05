/** First letters of the first two words of a name, e.g. "Ada Lovelace" → "AL". */
export function getInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")
  return initials || "?"
}
