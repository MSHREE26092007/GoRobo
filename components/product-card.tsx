"use client"

import { useState, useRef, memo } from "react"
import { Eye, Minus, Plus, ShoppingCart, Trash2, Cpu, Radio, Battery, Box, Cog, Zap } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardTitle,
  Image,
} from "@amazecontinuityprojects/amazeui"
import { ResponsiveButton } from "@/components/responsive-button"
import { useCart } from "@/components/cart-context"
import { useViewer3D } from "@/components/viewer-3d-context"
import { isFreePhoto } from "@/lib/free-photos"
import { isDrawing, pictureAlt } from "@/lib/product-picture"
import { formatINR, type Product } from "@/lib/products"
import { TiltProductCard } from "@/components/motion/TiltProductCard"
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext"
import { useHoveredProduct } from "@/components/motion/HoveredProductContext"
import { useExpressMode } from "@/components/motion/ExpressModeContext"

type ProductCardProps = {
  product: Product
  view?: "grid" | "list"
  onView?: (product: Product) => void
  matchReason?: string
}

function ProductCardComponent({ product, view = "grid", onView, matchReason }: ProductCardProps) {
  const { items, addItem, setQty, removeItem } = useCart()
  const triggerFlyToCart = useFlyToCartTrigger()
  const openViewer = useViewer3D()
  const { setHoveredProduct } = useHoveredProduct()
  const { isExpressPreview } = useExpressMode()
  const [imgError, setImgError] = useState(false)
  const imgContainerRef = useRef<HTMLDivElement | null>(null)
  const cardOuterRef = useRef<HTMLDivElement | null>(null)

  const hasPhoto = !imgError && !!product.image && !product.image.includes("_placeholder") && !isDrawing(product.image)

  const cartItem = items.find((i) => i.productId === product.id)
  const quantity = cartItem?.qty ?? 0
  const isVariablePrice = /microcontroller|board|arduino|esp32|raspberry|motor|servo|actuator|driver|sensor/i.test(
    product.category + " " + product.name
  )

  const getCategoryFallback = () => {
    const s = (product.name + " " + product.category).toLowerCase()
    if (s.includes("mcu") || s.includes("arduino") || s.includes("esp32") || s.includes("board")) {
      return { icon: Cpu, label: "Dev Board", color: "text-blue-500 bg-blue-500/10" }
    }
    if (s.includes("sensor") || s.includes("radar") || s.includes("sonar") || s.includes("detector")) {
      return { icon: Radio, label: "Sensor", color: "text-cyan-500 bg-cyan-500/10" }
    }
    if (s.includes("motor") || s.includes("servo") || s.includes("stepper") || s.includes("driver")) {
      return { icon: Cog, label: "Motor", color: "text-purple-500 bg-purple-500/10" }
    }
    if (s.includes("battery") || s.includes("power") || s.includes("charger") || s.includes("bms")) {
      return { icon: Battery, label: "Power", color: "text-emerald-500 bg-emerald-500/10" }
    }
    return { icon: Box, label: "Robo Part", color: "text-muted-foreground bg-secondary/80" }
  }

  const fallback = getCategoryFallback()
  const FallbackIcon = fallback.icon

  const updateHoveredState = () => {
    if (!cardOuterRef.current) return
    const rect = cardOuterRef.current.getBoundingClientRect()
    setHoveredProduct({
      id: product.id,
      name: product.name,
      category: product.category,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
      },
    })
  }

  const handleMouseEnter = () => {
    updateHoveredState()
  }

  const handleMouseLeave = () => {
    setHoveredProduct(null)
  }

  const handleAddToCart = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation()
    const btnEl = e.currentTarget as HTMLElement
    const sourceEl = imgContainerRef.current || btnEl
    triggerFlyToCart(sourceEl, product.image, btnEl)
    addItem(product)
  }

  const handleIncreaseQty = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation()
    const btnEl = e.currentTarget as HTMLElement
    const sourceEl = imgContainerRef.current || btnEl
    triggerFlyToCart(sourceEl, product.image, btnEl)
    addItem(product, 1)
  }

  if (view === "list") {
    return (
      <div
        ref={cardOuterRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <motion.div
          layout="position"
          layoutId={`product-card-${product.id}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
        >
          <Card
            className={`group flex flex-row items-stretch gap-0 overflow-hidden !p-0 border transition-all duration-300 hover:shadow-xl ${
              isExpressPreview && product.inStock
                ? "border-amber-500/60 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/35"
                : "border-border/80 hover:border-primary/40"
            }`}
          >
            <motion.div
              ref={imgContainerRef}
              layoutId={`product-image-${product.id}`}
              className={`aspect-square w-28 shrink-0 border-r border-border p-2 sm:w-36 flex items-center justify-center overflow-hidden relative ${hasPhoto ? "bg-white" : "bg-secondary/30 shadow-[inset_0_0_24px_rgba(0,0,0,0.14)]"}`}
            >
              {!imgError && product.image && !product.image.includes("_placeholder") ? (
                <Image
                  src={product.image}
                  alt={pictureAlt(product)}
                  loading="lazy"
                  onError={() => setImgError(true)}
                  className="size-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className={`size-full flex flex-col items-center justify-center p-2 rounded-lg ${fallback.color}`}>
                  <FallbackIcon className="size-6 mb-1 opacity-80" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-center line-clamp-1">{fallback.label}</span>
                </div>
              )}
              {isFreePhoto(product.image) && !imgError && (
                <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-1.5 z-20 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground">Example photo</span>
              )}
            </motion.div>

            <div className="flex flex-1 flex-col gap-1.5 p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="default" size="sm">
                  {product.category}
                </Badge>
                {matchReason && (
                  <Badge variant="purple" size="sm" className="text-[11px]">
                    ✨ {matchReason}
                  </Badge>
                )}
              </div>
              <CardTitle className="text-pretty text-sm font-medium leading-relaxed">
                {product.name}
              </CardTitle>

              {/* 3D Morphing Stock & Express Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <AnimatePresence mode="wait">
                  {product.inStock && isExpressPreview ? (
                    <motion.span
                      key="badge-express-list"
                      initial={{ rotateX: 90, opacity: 0 }}
                      animate={{ rotateX: 0, opacity: 1 }}
                      exit={{ rotateX: -90, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 350, damping: 22 }}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-500/60 px-2 py-0.5 text-[11px] font-black text-amber-600 dark:text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]"
                    >
                      <Zap className="size-3 fill-amber-500 text-amber-500" />
                      ⚡ Buzz in Chennai
                    </motion.span>
                  ) : (
                    <motion.div
                      key="badge-standard-list"
                      initial={{ rotateX: -90, opacity: 0 }}
                      animate={{ rotateX: 0, opacity: 1 }}
                      exit={{ rotateX: 90, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 350, damping: 22 }}
                    >
                      <Badge variant={product.inStock ? "success" : "danger"} size="sm">
                        {product.inStock ? "Available" : "Unavailable"}
                      </Badge>
                    </motion.div>
                  )}
                </AnimatePresence>

                {product.inStock && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    ⚡ Buzz in Chennai
                  </span>
                )}
              </div>

              <div className="mt-auto flex items-end justify-between gap-3 pt-2">
                <div>
                  <p className="font-mono text-lg font-semibold text-card-foreground">
                    {formatINR(product.price)}
                  </p>
                  {isVariablePrice && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium block">
                      *Price may vary
                    </span>
                  )}
                </div>
                <div className="relative z-20 flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onView?.(product)}
                    aria-label={`Quick view ${product.name}`}
                  >
                    <Eye className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 whitespace-nowrap px-2.5 text-xs"
                    onClick={() => openViewer(product)}
                    aria-label={`View in 3D: ${product.name}`}
                  >
                    <Box className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">View in 3D</span>
                    <span className="sm:hidden">3D</span>
                  </Button>
                  <AnimatePresence mode="wait" initial={false}>
                    {quantity === 0 ? (
                      <motion.div
                        key="list-add"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                      >
                        <ResponsiveButton
                          icon={<ShoppingCart className="size-4 shrink-0" aria-hidden="true" />}
                          label={product.inStock ? "Add to Cart" : "Unavailable"}
                          disabled={!product.inStock}
                          onClick={handleAddToCart}
                          collapseBelow="sm"
                          className="w-full h-8 sm:w-auto active:scale-95 transition-transform"
                          variant="primary"
                        />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="list-qty"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="flex h-8 min-w-[110px] sm:min-w-[124px] items-center justify-between rounded-xl border border-primary/40 bg-primary/10 px-1 py-0.5 text-primary shadow-xs dark:bg-primary/15 dark:border-primary/45"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (quantity === 1) removeItem(product.id)
                            else setQty(product.id, quantity - 1)
                          }}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="flex size-6 items-center justify-center rounded-lg bg-background text-foreground shadow-xs transition-colors hover:bg-muted active:scale-90 cursor-pointer"
                        >
                          {quantity === 1 ? (
                            <Trash2 className="size-3 text-destructive" aria-hidden="true" />
                          ) : (
                            <Minus className="size-3" aria-hidden="true" />
                          )}
                        </button>

                        <span className="flex items-center gap-1 font-mono text-xs sm:text-sm font-bold text-foreground">
                          <span className="hidden sm:inline text-xs font-normal text-muted-foreground">Qty:</span>
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={quantity}
                              initial={{ y: -6, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={{ y: 6, opacity: 0 }}
                              transition={{ type: "spring", stiffness: 360, damping: 20 }}
                              className="inline-block tabular-nums"
                            >
                              {quantity}
                            </motion.span>
                          </AnimatePresence>
                        </span>

                        <button
                          type="button"
                          onClick={handleIncreaseQty}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="flex size-6 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 active:scale-90 cursor-pointer"
                        >
                          <Plus className="size-3" aria-hidden="true" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    )
  }

  // Grid View with subtle Tilt Physics, Floating Hardware Pedestal & Smooth Cart Transition
  return (
    <div
      ref={cardOuterRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="h-full"
    >
      <TiltProductCard
        layoutId={`product-card-${product.id}`}
        className="h-full"
      >
        <Card
          className={`group flex h-full flex-col overflow-hidden !p-0 border transition-all duration-300 ${
            isExpressPreview && product.inStock
              ? "border-amber-500/70 shadow-[0_0_24px_rgba(245,158,11,0.25)] ring-1 ring-amber-500/40"
              : "border-border/80 hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/10"
          }`}
        >
          {/* Floating Hardware Pedestal with Inner Radial Vignette */}
          <div className="relative z-20">
            <button
              type="button"
              onClick={() => onView?.(product)}
              aria-label={`Quick view ${product.name}`}
              className={`relative w-full aspect-square overflow-hidden border-b border-border p-3 flex items-center justify-center cursor-pointer ${hasPhoto ? "bg-white" : "bg-secondary/35 shadow-[inset_0_0_24px_rgba(0,0,0,0.14)]"}`}
            >
              <motion.div
                ref={imgContainerRef}
                layoutId={`product-image-${product.id}`}
                className={`size-full flex items-center justify-center transition-transform duration-300 ease-out group-hover:scale-[1.06] ${hasPhoto ? "" : "group-hover:drop-shadow-[0_14px_22px_var(--theme-accent,rgba(16,185,129,0.35))]"}`}
              >
                {!imgError && product.image && !product.image.includes("_placeholder") ? (
                  <Image
                    src={product.image}
                    alt={pictureAlt(product)}
                    loading="lazy"
                    onError={() => setImgError(true)}
                    className="size-full object-contain transition-transform duration-300"
                  />
                ) : (
                  <div className={`size-full flex flex-col items-center justify-center p-3 rounded-xl ${fallback.color}`}>
                    <FallbackIcon className="size-10 mb-2 opacity-80" />
                    <span className="text-xs font-black uppercase tracking-wider text-center line-clamp-1">{fallback.label}</span>
                    <span className="text-[10px] font-mono opacity-60 mt-0.5">No photo yet</span>
                  </div>
                )}
              </motion.div>

              {isFreePhoto(product.image) && !imgError && (
                <span aria-hidden="true" className="pointer-events-none absolute left-1.5 top-1.5 z-20 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground">Example photo</span>
              )}
              <span className="pointer-events-none absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-background/80 text-foreground opacity-0 shadow-sm backdrop-blur transition-opacity group-hover:opacity-100 z-20">
                <Eye className="size-4" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => openViewer(product)}
              aria-label={`View in 3D: ${product.name}`}
              className="absolute bottom-2 right-2 z-20 flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
            >
              <Box className="size-3.5 text-primary" aria-hidden="true" />
              View in 3D
            </button>
          </div>

          <CardContent className="relative z-20 flex flex-1 flex-col p-4">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <Badge variant="default" size="sm">
                {product.category}
              </Badge>
              {matchReason && (
                <Badge variant="purple" size="sm" className="text-[10px]">
                  ✨ {matchReason}
                </Badge>
              )}
            </div>

            <CardTitle className="text-pretty text-sm font-medium leading-relaxed text-card-foreground">
              {product.name}
            </CardTitle>

            <div className="mt-auto flex items-end justify-between gap-2 pt-4">
              <div>
                <p className="font-mono text-lg font-semibold text-card-foreground">
                  {formatINR(product.price)}
                </p>
                {isVariablePrice && (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium block">
                    *Price may vary
                  </span>
                )}
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <AnimatePresence mode="wait">
                    {product.inStock && isExpressPreview ? (
                      <motion.span
                        key="badge-express-grid"
                        initial={{ rotateX: 90, opacity: 0 }}
                        animate={{ rotateX: 0, opacity: 1 }}
                        exit={{ rotateX: -90, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 350, damping: 22 }}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-500/60 px-2 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.5)]"
                      >
                        <Zap className="size-2.5 fill-amber-500 text-amber-500" />
                        ⚡ Buzz in Chennai
                      </motion.span>
                    ) : (
                      <motion.div
                        key="badge-standard-grid"
                        initial={{ rotateX: -90, opacity: 0 }}
                        animate={{ rotateX: 0, opacity: 1 }}
                        exit={{ rotateX: 90, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 350, damping: 22 }}
                      >
                        <Badge variant={product.inStock ? "success" : "danger"} size="sm">
                          {product.inStock ? "Available" : "Unavailable"}
                        </Badge>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {product.inStock && !isExpressPreview && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      ⚡ Buzz
                    </span>
                  )}
                </span>
              </div>
            </div>
          </CardContent>

          <CardFooter className="relative z-30 p-4 pt-0">
            <AnimatePresence mode="wait" initial={false}>
              {quantity === 0 ? (
                <motion.div
                  key="grid-add"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="w-full"
                >
                  <ResponsiveButton
                    icon={<ShoppingCart className="size-4 shrink-0" aria-hidden="true" />}
                    label={product.inStock ? "Add to Cart" : "Unavailable"}
                    disabled={!product.inStock}
                    onClick={handleAddToCart}
                    collapseBelow="sm"
                    className="w-full h-9 active:scale-95 transition-transform"
                    variant="primary"
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="grid-qty"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="flex h-9 w-full items-center justify-between rounded-xl border border-primary/40 bg-primary/10 px-1 py-1 text-primary shadow-xs dark:bg-primary/15 dark:border-primary/45"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (quantity === 1) {
                        removeItem(product.id)
                      } else {
                        setQty(product.id, quantity - 1)
                      }
                    }}
                    aria-label={`Decrease quantity of ${product.name}`}
                    className="flex size-7 items-center justify-center rounded-lg bg-background text-foreground shadow-xs transition-colors hover:bg-muted active:scale-90 cursor-pointer"
                  >
                    {quantity === 1 ? (
                      <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                    ) : (
                      <Minus className="size-3.5" aria-hidden="true" />
                    )}
                  </button>

                  <span className="flex items-center gap-1 font-mono text-sm font-bold text-foreground">
                    <span className="text-xs font-normal text-muted-foreground">Qty:</span>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={quantity}
                        initial={{ y: -6, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 6, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 360, damping: 20 }}
                        className="inline-block tabular-nums"
                      >
                        {quantity}
                      </motion.span>
                    </AnimatePresence>
                  </span>

                  <button
                    type="button"
                    onClick={handleIncreaseQty}
                    aria-label={`Increase quantity of ${product.name}`}
                    className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 active:scale-90 cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </CardFooter>
        </Card>
      </TiltProductCard>
    </div>
  )
}

export const ProductCard = memo(ProductCardComponent)
