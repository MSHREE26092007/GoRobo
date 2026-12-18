"use client"

import { useRef, type FormEvent } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Search, X } from "lucide-react"
import { useCatalog } from "@/components/catalog-context"

export function MenuSearch({
  id,
  autoFocus = false,
}: {
  id: string
  autoFocus?: boolean
}) {
  const { searchQuery, setSearchQuery, submitSearch } = useCatalog()
  const inputRef = useRef<HTMLInputElement>(null)
  const pathname = usePathname()
  const router = useRouter()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitSearch(searchQuery)
    if (pathname !== "/") router.push("/", { scroll: false })
  }

  return (
    <form role="search" aria-label="Menu product search" onSubmit={handleSubmit}>
      <label htmlFor={id} className="mb-2 block text-xs font-semibold text-muted-foreground">
        Search components
      </label>
      <div className="flex min-w-0 items-center gap-1 rounded-xl border border-border bg-secondary/40 p-1 transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
        <input
          ref={inputRef}
          id={id}
          name="q"
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Arduino, sensors, motors..."
          aria-label="Search products from menu"
          autoComplete="off"
          autoFocus={autoFocus}
          enterKeyHint="search"
          className="h-10 min-w-0 flex-1 bg-transparent px-2 text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm [&::-webkit-search-cancel-button]:appearance-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Clear menu search"
            onClick={() => {
              setSearchQuery("")
              inputRef.current?.focus()
            }}
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="submit"
          aria-label="Search catalog"
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-emerald-600 text-white transition-colors hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Search className="size-4.5" aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}
