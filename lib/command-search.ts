import { normalizeSearchText } from "@/lib/component-library"

/**
 * Fuzzy matching for the command palette (spec 43), accent- and
 * case-insensitive, over an item's label and keywords (which hold its name
 * in both languages, so "nouveau projet" finds "New project" in English).
 * Best: every word of the search starts a word of the item; then every word
 * appears inside it; then every word's letters appear in order inside one
 * word of the item ("rds" → "redis"). 0 = no match.
 */
export function commandScore(search: string, terms: readonly string[]): number {
  const words = normalizeSearchText(search).split(" ").filter(Boolean)
  if (words.length === 0) return 1
  const text = normalizeSearchText(terms.join(" "))
  if (!text) return 0
  const itemWords = text.split(" ")
  if (words.every((word) => itemWords.some((itemWord) => itemWord.startsWith(word)))) {
    // A match at the start of the label ranks first.
    return text.startsWith(words[0]) ? 1 : 0.9
  }
  if (words.every((word) => text.includes(word))) return 0.6
  if (words.every((word) => itemWords.some((itemWord) => isSubsequence(word, itemWord)))) {
    return 0.2
  }
  return 0
}

/** Whether the letters of `word` appear in order in `target`, starting with its first letter. */
function isSubsequence(word: string, target: string): boolean {
  if (word.length < 2 || target[0] !== word[0]) return false
  let index = 0
  for (const letter of word) {
    index = target.indexOf(letter, index)
    if (index === -1) return false
    index += 1
  }
  return true
}

/**
 * The groups with only their matching items, best first: items by score,
 * groups by their best item (ties keep the given order). Everything, in the
 * given order, for an empty search.
 */
export function rankCommandGroups<
  Item extends { label: string; keywords?: readonly string[] },
  Group extends { items: readonly Item[] },
>(groups: readonly Group[], search: string): Group[] {
  if (search.trim() === "") return [...groups]
  return groups
    .map((group, order) => {
      const scored = group.items
        .map((item, index) => ({
          item,
          index,
          score: commandScore(search, [item.label, ...(item.keywords ?? [])]),
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.index - b.index)
      return {
        group: { ...group, items: scored.map((entry) => entry.item) },
        best: scored[0]?.score ?? 0,
        order,
      }
    })
    .filter((entry) => entry.best > 0)
    .sort((a, b) => b.best - a.best || a.order - b.order)
    .map((entry) => entry.group)
}
