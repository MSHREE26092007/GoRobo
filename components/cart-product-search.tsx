"use client"

import { useMemo, useRef, useState } from "react"
import { Check, MessageCircle, Plus, SearchX } from "lucide-react"
import {
  Badge,
  Button,
  IconBadge,
  Image,
  Input,
  Text,
} from "@amazecontinuityprojects/amazeui"
import { formatINR, type Product } from "@/lib/products"
import { buildComponentRequestUrl } from "@/lib/contact"
import { useCart } from "@/components/cart-context"
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext"
import { useCatalog } from "@/components/catalog-context"

const MAX_RESULTS = 8

export function CartProductSearch() {
  const { items: catalogItems } = useCatalog()
  const { addItem, lines } = useCart()
  const triggerFlyToCart = useFlyToCartTrigger()
  const [query, setQuery] = useState("")
  const [justAdded, setJustAdded] = useState<string | null>(null)
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const inCart = useMemo(() => new Set(lines.map((l) => l.product.id)), [lines])

  const results = useMemo<Product[]>(() => {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    const scored: { product: Product; score: number }[] = []
    for (const product of catalogItems) {
      const name = product.name.toLowerCase()
      const category = product.category.toLowerCase()
      let score = -1
      if (name === q) score = 100
      else if (name.startsWith(q)) score = 80
      else if (name.includes(q)) score = 60
      else if (category.includes(q)) score = 30
      if (score >= 0) scored.push({ product, score })
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.product.inStock) - Number(a.product.inStock) ||
        a.product.price - b.product.price,
    )
    return scored.slice(0, MAX_RESULTS).map((s) => s.product)
  }, [query, catalogItems])

  const handleAdd = (product: Product, button: HTMLElement) => {
    triggerFlyToCart(button.parentElement, product.image, button)
    addItem(product)
    setJustAdded(product.id)
    if (addedTimer.current) clearTimeout(addedTimer.current)
    addedTimer.current = setTimeout(() => setJustAdded(null), 1200)
  }

  const trimmedQuery = query.trim()

  return (
    <div className="flex flex-col gap-3">
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search the full catalog to add items (min. 2 characters)..."
        aria-label="Search products to add to cart"
      />

      {trimmedQuery.length >= 2 && (
        <div className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-background">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <IconBadge color="pink" size="sm">
                  <SearchX className="size-3.5" aria-hidden="true" />
                </IconBadge>
                <span>No products match &ldquo;{trimmedQuery}&rdquo;</span>
              </div>
              <p className="max-w-sm text-xs text-muted-foreground">
                Don&apos;t see it listed? Message us on WhatsApp with your part name and we&apos;ll source or arrange it for you right away.
              </p>
              <a
                href={buildComponentRequestUrl(trimmedQuery)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-500/20 transition-colors hover:bg-emerald-500"
              >
                <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Request &ldquo;{trimmedQuery}&rdquo; on WhatsApp</span>
              </a>
            </div>
          ) : (
            <>
              {results.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40"
                >
                  <div className="size-11 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary/40 p-1">
                    <Image
                      src={product.image || "/placeholder.svg"}
                      alt={product.name}
                      className="size-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Text className="truncate text-xs font-semibold text-foreground" title={product.name}>
                      {product.name}
                    </Text>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <Badge variant="default" size="sm" className="max-w-[140px] truncate">
                        {product.category}
                      </Badge>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {formatINR(product.price)}
                      </span>
                    </div>
                  </div>
                  <Button
                    variant={inCart.has(product.id) ? "outline" : "primary"}
                    size="sm"
                    className="shrink-0 gap-1"
                    aria-label={`Add ${product.name} to cart`}
                    onClick={(e) => handleAdd(product, e.currentTarget)}
                  >
                    {inCart.has(product.id) && justAdded !== product.id ? (
                      <>
                        <Check className="size-3.5 text-emerald-500" aria-hidden="true" />
                        In cart
                      </>
                    ) : justAdded === product.id ? (
                      <>
                        <Check className="size-3.5" aria-hidden="true" />
                        Added
                      </>
                    ) : (
                      <>
                        <Plus className="size-3.5" aria-hidden="true" />
                        Add
                      </>
                    )}
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/30 px-3 py-2.5 text-xs">
                <span className="text-muted-foreground">
                  Can&apos;t find the exact part for &ldquo;{trimmedQuery}&rdquo;?
                </span>
                <a
                  href={buildComponentRequestUrl(trimmedQuery)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                >
                  <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  Request on WhatsApp
                </a>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
