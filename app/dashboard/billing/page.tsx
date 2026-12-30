import { requireCustomer } from "@/lib/require-customer"
import BillingPage from "./BillingPage"

export default async function Page() {
  await requireCustomer("/dashboard/billing")
  return <BillingPage />
}
