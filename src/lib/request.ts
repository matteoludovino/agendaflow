import { headers } from "next/headers"

/**
 * The visitor's IP address, as the platform reports it. On Vercel, the first entry of
 * X-Forwarded-For is set by the edge and can't be spoofed by the client. "unknown" outside a
 * request (scripts, tests).
 */
export async function clientIp(): Promise<string> {
  try {
    const all = await headers()
    return (
      all.get("x-forwarded-for")?.split(",")[0]?.trim() || all.get("x-real-ip")?.trim() || "unknown"
    )
  } catch {
    return "unknown"
  }
}
