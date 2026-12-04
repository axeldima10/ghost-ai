/**
 * Turns a project name into a URL slug: lowercase ASCII letters and digits
 * separated by single hyphens. Returns "" when the name has no usable characters.
 */
export function toProjectSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}
