import { auth } from "@clerk/nextjs/server"

export default async function EditorPage() {
  await auth.protect()

  // The canvas will go here.
  return null
}
