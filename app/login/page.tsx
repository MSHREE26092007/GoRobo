import { redirect } from "next/navigation"
import { getAuthenticatedSession } from "@/lib/auth-server"
import { customerDestination } from "@/lib/customer-routes"
import { getSupabaseProviders } from "@/lib/supabase-login"
import { LoginPanel } from "./LoginPanel"

export const metadata = { title: "Sign in | Go RoBo", robots: { index: false } }

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string; auth_error?: string }>
}) {
  const params = await searchParams
  const next = customerDestination(typeof params.next === "string" ? params.next : null)
  const session = await getAuthenticatedSession()
  if (session.authenticated && session.userId) redirect(next)

  const emailEnabled = process.env.SUPABASE_EMAIL_SIGN_IN_ENABLED === "true" &&
    (await getSupabaseProviders()).email
  return <LoginPanel next={next} error={params.auth_error} emailEnabled={emailEnabled} />
}
