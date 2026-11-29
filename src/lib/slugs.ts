/**
 * Professionals' public pages live at the root (/ana-silva), next to the app's own pages. A slug
 * equal to one of these would give a page nobody can open, so they're reserved.
 */
export const RESERVED_SLUGS = new Set([
  "agendamento",
  "api",
  "dashboard",
  "forgot-password",
  "login",
  "onboarding",
  "privacy",
  "privacidade",
  "register",
  "terms",
  "termos",
  "upgrade",
  "verify-email",
])

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug) || slug.startsWith("_next")
}
