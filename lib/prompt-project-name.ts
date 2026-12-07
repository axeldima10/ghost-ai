/** Words kept from a prompt when naming the project it creates. */
const NAME_WORDS = 6
/** Longest generated name; the room ID slug is capped at 48 characters too. */
const NAME_MAX_LENGTH = 48

/**
 * A project name from the first words of a "Describe a system" prompt (at
 * most six words and 48 characters, trailing punctuation dropped, first
 * letter capitalized): "chat app with presence, rooms and history" → "Chat
 * app with presence, rooms and". Returns "" when the prompt has no words;
 * the user can rename the project later.
 */
export function nameFromPrompt(prompt: string): string {
  const words = prompt.trim().split(/\s+/).filter(Boolean).slice(0, NAME_WORDS)

  let name = ""
  for (const word of words) {
    const next = name ? `${name} ${word}` : word
    if (next.length > NAME_MAX_LENGTH) break
    name = next
  }
  // A single very long first word: cut it rather than return nothing.
  if (!name && words[0]) name = words[0].slice(0, NAME_MAX_LENGTH)

  name = name.replace(/[\s.,;:!?…\-–—(]+$/u, "")
  return name.charAt(0).toLocaleUpperCase() + name.slice(1)
}
