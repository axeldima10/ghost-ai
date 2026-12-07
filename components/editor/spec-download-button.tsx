"use client"

import type { ComponentProps } from "react"

import { Download } from "lucide-react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"

interface SpecDownloadButtonProps
  extends Pick<ComponentProps<typeof Button>, "variant" | "size" | "className"> {
  /** The spec's download endpoint (`specDownloadUrl`). */
  href: string
  fileName: string
  /** Visible label; omit for an icon-only button. */
  label?: string
}

/**
 * Link to the download endpoint styled as a button. The endpoint answers with
 * `Content-Disposition: attachment`, so the browser saves the file itself.
 */
export function SpecDownloadButton({
  href,
  fileName,
  label,
  variant = "ghost",
  size,
  className,
}: SpecDownloadButtonProps) {
  const t = useTranslations("specs")
  return (
    <Button
      variant={variant}
      size={size ?? (label ? "default" : "icon-sm")}
      className={className}
      nativeButton={false}
      render={<a href={href} download={fileName} />}
      aria-label={label ? undefined : t("downloadNamed", { fileName })}
    >
      <Download />
      {label}
    </Button>
  )
}
