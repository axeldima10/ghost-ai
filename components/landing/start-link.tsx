"use client"

import type { ComponentProps } from "react"

import Link from "next/link"

import { saveLandingTemplate } from "@/lib/pending-start"

/**
 * A link out of the home page to sign-up or sign-in. It keeps the template
 * the visitor picked, or forgets an earlier pick when there is none, so only
 * the last choice opens after sign-up.
 *
 * Not prefetched: the auth pages carry the whole app's messages (over
 * 200 KB each), too much for visitors who only read.
 */
export function StartLink({
  templateId,
  ...props
}: ComponentProps<typeof Link> & { templateId?: string }) {
  return <Link prefetch={false} {...props} onClick={() => saveLandingTemplate(templateId ?? null)} />
}
