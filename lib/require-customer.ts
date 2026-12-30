import { redirect } from "next/navigation"
import { getAuthenticatedSession } from "./auth-server"
import { customerDestination } from "./customer-routes"

export async function requireCustomer(path: string) {
  const session = await getAuthenticatedSession()
  if (!session.authenticated || !session.userId) {
    redirect("/login?next=" + encodeURIComponent(customerDestination(path)))
  }
  return session
}
