import { Suspense } from "react"
import type { Metadata } from "next"
import { ProjectSimulatorStudio } from "@/components/simulator/ProjectSimulatorStudio"

export const metadata: Metadata = {
  title: "Project Simulator Studio — Build, Simulate & Buy | Go RoBo",
  description:
    "Interactive robotics project simulator and hardware builder using real Go RoBo catalog components. Test live physics, pinouts, code, and buy your full kit instantly.",
}

export default function SimulatorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="size-8 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin" />
        </div>
      }
    >
      <ProjectSimulatorStudio />
    </Suspense>
  )
}
