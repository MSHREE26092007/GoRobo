"use client"

import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { createContext, useCallback, useContext, useState, type ReactNode } from "react"
import type { Product } from "@/lib/products"

const Component3DViewer = dynamic(() => import("./Component3DViewer"), { ssr: false })

/** Opens the 3D view of a part. `among` are the parts that the next and previous buttons go through. */
type Open = (product: Product, among?: Product[]) => void

const ViewerContext = createContext<Open | null>(null)

/** One 3D window for the whole site, loaded when somebody first opens it. */
export function Viewer3DProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ product: Product; among: Product[] } | null>(null)
  // It belongs to the page it was opened on, so it closes when the visitor goes to the cart or back.
  const pathname = usePathname()
  const [page, setPage] = useState(pathname)
  if (page !== pathname) {
    setPage(pathname)
    setShown(null)
  }
  const open = useCallback<Open>((product, among = []) => setShown({ product, among }), [])
  return (
    <ViewerContext.Provider value={open}>
      {children}
      {shown && <Component3DViewer {...shown} onShow={(product) => setShown({ ...shown, product })} onClose={() => setShown(null)} />}
    </ViewerContext.Provider>
  )
}

export function useViewer3D() {
  const open = useContext(ViewerContext)
  if (!open) throw new Error("useViewer3D must be used within Viewer3DProvider")
  return open
}
