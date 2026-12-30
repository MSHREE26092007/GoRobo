"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { products as localProducts, type Product } from "@/lib/products"
import { fetchItemsWithSource } from "@/lib/gorobo-api"
import { loadStaticCatalog } from "@/lib/catalog-static"
import type { CatalogueSource } from "@/lib/store-facts"

type CatalogContextValue = {
  activeCategory: string | null
  setActiveCategory: (category: string | null) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  searchRequest: number | null
  submitSearch: (query: string) => void
  completeSearch: (request: number) => void
  /** Filters the product list and brings it into view. Null shows every product. */
  showCategory: (category: string | null) => void
  listRequest: number | null
  completeList: (request: number) => void
  isSidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  isMobileMenuOpen: boolean
  setMobileMenuOpen: (open: boolean) => void
  items: Product[]
  /** Where the current items came from — useful for debugging. */
  source: CatalogueSource
}

const CatalogContext = createContext<CatalogContextValue | null>(null)

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [searchRequest, setSearchRequest] = useState<number | null>(null)
  const searchSequence = useRef(0)
  const [listRequest, setListRequest] = useState<number | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [isMobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [items, setItems] = useState<Product[]>(localProducts)
  const [source, setSource] = useState<CatalogContextValue["source"]>("loading")

  // Restore the persisted collapsed state AFTER hydration so the server
  // HTML (expanded) always matches the first client render.
  useEffect(() => {
    try {
      if (localStorage.getItem("gorobo-sidebar") === "collapsed") {
        setIsSidebarOpen(false)
      }
    } catch {
      // ignore
    }
  }, [])

  // Catalog loading order:
  //   1. Live API / Supabase catalog — reflects live price & stock edits.
  //   2. Static CDN snapshot (/data/catalog/*) — offline / fast fallback.
  //   3. Bundled list — already rendered while loading; fallback on failure.
  useEffect(() => {
    let cancelled = false

    async function load() {
      // 1. Try live API (connected to Supabase / Postgres) — skip straight to static
      // snapshot if the server only returned its minimal bundled emergency catalog.
      const apiResult = await fetchItemsWithSource()
      if (!cancelled && apiResult?.items?.length && apiResult.source !== "bundled") {
        setItems(apiResult.items)
        setSource("api")
        return
      }

      // 2. Fall back to static catalog snapshot
      const staticProducts = await loadStaticCatalog()
      if (!cancelled && staticProducts?.length) {
        setItems(staticProducts)
        setSource("static")
        return
      }

      // 3. Fall back to bundled catalog
      if (!cancelled) {
        if (apiResult?.items?.length) {
          setItems(apiResult.items)
        }
        setSource("bundled")
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  const setSidebarOpen = useCallback((open: boolean) => {
    setIsSidebarOpen(open)
    try {
      localStorage.setItem("gorobo-sidebar", open ? "expanded" : "collapsed")
    } catch {
      // ignore
    }
  }, [])

  const submitSearch = useCallback((query: string) => {
    setSearchQuery(query.trim())
    setActiveCategory(null)
    setMobileMenuOpen(false)
    setListRequest(null)
    setSearchRequest(++searchSequence.current)
  }, [])

  const showCategory = useCallback((category: string | null) => {
    setSearchQuery("")
    setActiveCategory(category)
    setMobileMenuOpen(false)
    setSearchRequest(null)
    setListRequest(++searchSequence.current)
  }, [])

  const completeList = useCallback((request: number) => {
    setListRequest((current) => (current === request ? null : current))
  }, [])

  const completeSearch = useCallback((request: number) => {
    setSearchRequest((current) => (current === request ? null : current))
  }, [])

  return (
    <CatalogContext.Provider
      value={{
        activeCategory,
        setActiveCategory,
        searchQuery,
        setSearchQuery,
        searchRequest,
        submitSearch,
        completeSearch,
        showCategory,
        listRequest,
        completeList,
        isSidebarOpen,
        setSidebarOpen,
        isMobileMenuOpen,
        setMobileMenuOpen,
        items,
        source,
      }}
    >
      {children}
    </CatalogContext.Provider>
  )
}

export function useCatalog() {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error("useCatalog must be used within CatalogProvider")
  return ctx
}
