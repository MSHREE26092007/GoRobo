"use client"

import { useMemo, useState } from "react"
import { useCatalog } from "@/components/catalog-context"
import { groupCategories, groupOf, type CategoryGroup, type CategoryHeading } from "@/lib/category-groups"
import { catalogueSize } from "@/lib/store-facts"

/** The categories as both menus show them: headings that open and close. */
export function useCategoryMenu() {
  const { items, source, activeCategory } = useCatalog()
  // Counts of the stand-in list are not the shop's, so they are not shown.
  const hasRealCounts = catalogueSize(items, source) !== null
  const isLoading = source === "loading"

  const groups = useMemo(() => {
    const all = groupCategories(items)
    // While products load every heading keeps its place, so none moves under a finger.
    return isLoading ? all : all.filter((group) => group.categories.length > 0)
  }, [items, isLoading])

  const [openHeadings, setOpenHeadings] = useState<readonly CategoryHeading[]>([])
  const open = (title: CategoryHeading) =>
    setOpenHeadings((titles) => (titles.includes(title) ? titles : [...titles, title]))
  const toggle = (title: CategoryHeading) =>
    setOpenHeadings((titles) => (titles.includes(title) ? titles.filter((t) => t !== title) : [...titles, title]))

  // A category picked anywhere on the site is visible in the menu too.
  const [lastCategory, setLastCategory] = useState<string | null>(null)
  if (activeCategory !== lastCategory) {
    setLastCategory(activeCategory)
    if (activeCategory) open(groupOf(activeCategory))
  }

  return {
    groups,
    isLoading,
    hasRealCounts,
    total: groups.reduce((sum, group) => sum + group.categories.length, 0),
    isOpen: (title: CategoryHeading) => openHeadings.includes(title),
    holdsActive: (group: CategoryGroup) => group.categories.some((c) => c.name === activeCategory),
    open,
    toggle,
  }
}
