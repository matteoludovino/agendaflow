/** When the privacy policy and terms last changed. */
export const LEGAL_UPDATED_AT = "30 de novembro de 2026"

/**
 * Where people send privacy requests. Set CONTACT_EMAIL in the deployment: it stays out of the
 * repository, which is public.
 */
export function contactEmail(): string | null {
  return process.env.CONTACT_EMAIL?.trim() || null
}
