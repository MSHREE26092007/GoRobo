import { requireCustomer } from "@/lib/require-customer"
import DashboardOverviewPage from "./DashboardOverviewPage"

export default async function Page() {
  await requireCustomer("/dashboard")
  return <DashboardOverviewPage />
}
