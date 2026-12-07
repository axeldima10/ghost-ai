// Checks that every messages file has exactly the keys of messages/en.json
// (the source of truth) and the same {placeholders}. Exits 1 on any problem.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const dir = join(process.cwd(), "messages")
const SOURCE = "en.json"

function flatten(value, prefix = "", out = new Map()) {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const entries = Object.entries(value)
    // Keep empty groups as keys, so a missing group is still reported.
    if (entries.length === 0 && prefix) out.set(prefix, "{}")
    for (const [key, child] of entries) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out)
    }
  } else {
    out.set(prefix, String(value))
  }
  return out
}

const placeholders = (text) =>
  [...text.matchAll(/\{\s*([A-Za-z0-9_]+)/g)].map((match) => match[1]).sort().join(",")

const read = (file) => flatten(JSON.parse(readFileSync(join(dir, file), "utf8")))
const source = read(SOURCE)
let problems = 0

for (const file of readdirSync(dir).filter((name) => name.endsWith(".json") && name !== SOURCE)) {
  const target = read(file)
  for (const key of source.keys()) {
    if (!target.has(key)) {
      console.error(`${file}: missing key "${key}"`)
      problems++
    } else if (placeholders(source.get(key)) !== placeholders(target.get(key))) {
      console.error(`${file}: "${key}" has different placeholders than ${SOURCE}`)
      problems++
    }
  }
  for (const key of target.keys()) {
    if (!source.has(key)) {
      console.error(`${file}: extra key "${key}" (not in ${SOURCE})`)
      problems++
    }
  }
}

if (problems > 0) {
  console.error(`\ni18n check failed: ${problems} problem(s).`)
  process.exit(1)
}
console.log(`i18n check passed: ${source.size} keys in every messages file.`)
