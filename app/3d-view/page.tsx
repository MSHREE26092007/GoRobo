import type { Metadata } from "next"
import { ComponentExplorer } from "@/components/component-explorer"

export const metadata: Metadata = {
  title: "3D View: look at every part up close | Go RoBo",
  description: "Pick any part from the Go RoBo catalogue and turn, tilt and zoom it on a 3D stand.",
}

export default function ThreeDViewPage() {
  return <ComponentExplorer />
}
