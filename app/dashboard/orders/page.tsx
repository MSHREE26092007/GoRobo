import { requireCustomer } from "@/lib/require-customer"
import OrdersHistoryPage from "./OrdersHistoryPage"

export default async function Page() {
  await requireCustomer("/dashboard/orders")
  return <OrdersHistoryPage />
}
