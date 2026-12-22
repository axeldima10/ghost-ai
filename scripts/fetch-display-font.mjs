// Downloads Clash Grotesk (the home page's heading typeface, spec 52a) from
// Fontshare into app/fonts/clash-grotesk/. Its license (ITF Free Font
// License) allows self-hosting for our own site but not redistributing the
// files, and this repository is public: the files are gitignored and fetched
// here before `dev` and `build` instead. Nothing is changed in them.
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { unzipSync } from "fflate"

const SOURCE = "https://api.fontshare.com/v2/fonts/download/clash-grotesk"
const DIR = join(process.cwd(), "app", "fonts", "clash-grotesk")
const FILES = {
  "ClashGrotesk_Complete/Fonts/WEB/fonts/ClashGrotesk-Semibold.woff2": "ClashGrotesk-Semibold.woff2",
  "ClashGrotesk_Complete/Fonts/WEB/fonts/ClashGrotesk-Bold.woff2": "ClashGrotesk-Bold.woff2",
  "ClashGrotesk_Complete/License/FFL.txt": "FFL.txt",
}

if (Object.values(FILES).every((name) => existsSync(join(DIR, name)))) process.exit(0)

const response = await fetch(SOURCE)
if (!response.ok) {
  console.error(`Could not download Clash Grotesk from Fontshare (HTTP ${response.status}).`)
  process.exit(1)
}
const archive = unzipSync(new Uint8Array(await response.arrayBuffer()))
mkdirSync(DIR, { recursive: true })
for (const [path, name] of Object.entries(FILES)) {
  if (!archive[path]) {
    console.error(`Fontshare's archive has no ${path}.`)
    process.exit(1)
  }
  writeFileSync(join(DIR, name), archive[path])
}
console.log("Clash Grotesk downloaded from Fontshare.")
