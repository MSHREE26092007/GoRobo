import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { AdminClientDashboard } from "./AdminClientDashboard"
import { verifyAdminToken } from "@/lib/security"
import { getAuthenticatedSession } from "@/lib/auth-server"

export const dynamic = "force-dynamic"

export default async function AdminPage() {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get("gorobo_admin_session")?.value

  const isCookieAuthed = verifyAdminToken(sessionCookie)
  const supabaseSession = isCookieAuthed ? null : await getAuthenticatedSession()
  const isSupabaseAdmin = Boolean(supabaseSession?.authenticated && supabaseSession.role === "admin")

  // Never trust URL query secrets (?key=...) and never leak /admin HTML publicly.
  if (!isCookieAuthed && !isSupabaseAdmin) {
    redirect(supabaseSession?.provider === "google" ? "/admin/login?problem=not-staff" : "/admin/login")
  }

  return <AdminClientDashboard initialAuthed={true} />
}
