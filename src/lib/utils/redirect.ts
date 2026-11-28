/** Only follow a `?redirect=` value that stays on this site. */
export function safeRedirect(value: string | null, fallback = "/trees"): string {
  // "//host" and "/\host" are read by browsers as another origin.
  if (!value || !value.startsWith("/") || value[1] === "/" || value[1] === "\\") return fallback;
  return value;
}
