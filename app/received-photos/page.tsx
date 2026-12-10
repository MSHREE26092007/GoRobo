import { Suspense } from "react"
import type { Metadata } from "next"
import { ReceivedPhotosUploader } from "@/components/ReceivedPhotosUploader"

export const metadata: Metadata = {
  title: "Upload Received Components Photos | Go RoBo",
  description:
    "Upload confirmation photos of all robotics and electronics components received from your Go RoBo delivery.",
}

export default function ReceivedPhotosPage() {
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
