import type { VerifiedUserSessionPayload } from "@/lib/security"

/** The same as the password sign-in: staff sign in again after 7 days. */
const STAFF_SESSION_MS = 7 * 24 * 60 * 60 * 1000

/**
 * True for someone who signed in with Google, with an email in STAFF_EMAILS.
 * Only Google counts, because Google has checked that the email is theirs. An email that a
 * customer typed in a profile or used to register proves nothing.
 * The list is read on each request, so a removed email loses access with the next deployment.
 */
export function isStaffSession(session: VerifiedUserSessionPayload | null): boolean {
  if (session?.provider !== "google" || !session.email) return false
  if (Date.now() - session.issuedAt > STAFF_SESSION_MS) return false
  const listed = (process.env.STAFF_EMAILS ?? "").toLowerCase().split(/[\s,;]+/).filter((entry) => /^[^@]+@[^@]+\.[^@]+$/.test(entry))
  return listed.includes(session.email.trim().toLowerCase())
}
