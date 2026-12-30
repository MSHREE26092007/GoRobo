import { requireCustomer } from "@/lib/require-customer"
import { Suspense } from "react"
import type { Metadata } from "next"
import { ReceivedPhotosUploader } from "@/components/ReceivedPhotosUploader"

export const metadata: Metadata = {
  title: "Verify parcel delivery | Go RoBo",
  description:
    "Enter your delivery code and submit a parcel photo to confirm receipt.",
}

export default async function ReceivedPhotosPage({ searchParams }: { searchParams: Promise<{ code?: string; orderId?: string }> }) {
  const params = await searchParams
  const code = params.code || params.orderId
  const query = typeof code === "string" ? "?code=" + encodeURIComponent(code) : ""
  await requireCustomer("/received-photos" + query)
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[oklch(0.11_0.02_155)]">
          <div className="size-8 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin" />
        </div>
      }
    >
      <ReceivedPhotosUploader />
    </Suspense>
  )
}
