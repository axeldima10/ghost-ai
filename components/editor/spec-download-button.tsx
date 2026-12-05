import { Download } from "lucide-react"
import type { ComponentProps } from "react"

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
  return (
    <Button
      variant={variant}
      size={size ?? (label ? "default" : "icon-sm")}
      className={className}
      nativeButton={false}
      render={<a href={href} download={fileName} />}
      aria-label={label ? undefined : `Download ${fileName}`}
    >
      <Download />
      {label}
    </Button>
  )
}
