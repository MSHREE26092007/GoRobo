"use client"

import { useEffect, useState, useRef } from "react"
import { Hash, IndianRupee, MessageCircle, Minus, PackageCheck, Plus, ShoppingCart, Tag, Trash2, Box, ZoomIn, Cpu, Eye, Sparkles, Film, RotateCcw, ShieldCheck, Activity, Layers } from "lucide-react"
import { motion, AnimatePresence, useSpring } from "framer-motion"
import { VideoMotionModal } from "@/components/media/VideoMotionModal"
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Image,
  InfoRow,
  Input,
  Label,
  Modal,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  Textarea,
} from "@amazecontinuityprojects/amazeui"
import { formatINR, type Product } from "@/lib/products"
import {
  getHardwareMotionProfile,
  getSceneProductPoster,
} from "@/lib/hardware-motion"
import { buildInquiryUrl } from "@/lib/contact"
import { useCart } from "@/components/cart-context"
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext"

type ProductDialogProps = {
  product: Product | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ProductDialog({ product, open, onOpenChange }: ProductDialogProps) {
  const { items, addItem, setQty: setCartItemQty, removeItem } = useCart()
  const triggerFlyToCart = useFlyToCartTrigger()
  const [name, setName] = useState("")
  const [qty, setQty] = useState("1")
  const [note, setNote] = useState("")
  const [agree, setAgree] = useState(false)
  const [dialogImgErr, setDialogImgErr] = useState(false)
  const [isInspecting, setIsInspecting] = useState(false)
  const [loupePos, setLoupePos] = useState({ x: 50, y: 50, clientX: 0, clientY: 0 })
  const [videoModalOpen, setVideoModalOpen] = useState(false)
  const [isAutoSpinning, setIsAutoSpinning] = useState(false)

  const previewContainerRef = useRef<HTMLDivElement | null>(null)

  // Spring physics for 3D inspection tilt
  const springX = useSpring(0, { stiffness: 280, damping: 20 })
  const springY = useSpring(0, { stiffness: 280, damping: 20 })

  const cartItem = product ? items.find((i) => i.productId === product.id) : null
  const cartQuantity = cartItem?.qty ?? 0

  useEffect(() => {
    if (open) {
      setName("")
      setQty("1")
      setNote("")
      setAgree(false)
      setDialogImgErr(false)
      setIsInspecting(false)
      springX.set(0)
      springY.set(0)
    }
  }, [open, product?.id, springX, springY])

  if (!open || !product) return null

  const motionProfile = getHardwareMotionProfile(product.category, product.name)
  const resolvedProductPoster =
    !dialogImgErr && product.image
      ? product.image
      : getSceneProductPoster(product.category, product.name)

  const handlePreviewMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!previewContainerRef.current) return
    const rect = previewContainerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const nx = (x / rect.width) - 0.5
    const ny = (y / rect.height) - 0.5

    springX.set(nx * 14) // tilt up to 14deg
    springY.set(-ny * 14)

    setLoupePos({
      x: (x / rect.width) * 100,
      y: (y / rect.height) * 100,
      clientX: x,
      clientY: y,
    })
  }

  const handlePreviewMouseLeave = () => {
    setIsInspecting(false)
    springX.set(0)
    springY.set(0)
  }

  const handleAddToCart = (e?: React.MouseEvent<HTMLElement>) => {
    const btnEl = e?.currentTarget as HTMLElement | undefined
    if (product) {
      triggerFlyToCart(previewContainerRef.current || btnEl || null, product.image, btnEl || previewContainerRef.current)
      addItem(product, 1)
    }
  }

  const submit = () => {
    const url = buildInquiryUrl(product, {
      name: name.trim() || undefined,
      qty: Number(qty) || 1,
      note: note.trim() || undefined,
    })
    window.open(url, "_blank", "noopener,noreferrer")
    onOpenChange(false)
  }

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      maxWidth="max-w-3xl"
      noPadding
      className="overflow-hidden"
    >
      <motion.div
        layoutId={`product-card-${product.id}`}
        className="relative max-h-[90vh] overflow-y-auto p-6"
      >
        {/* Animated SVG Circuit Border Drawing around Modal */}
        <svg
          className="pointer-events-none absolute inset-0 size-full stroke-primary/50 fill-none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <motion.rect
            x="2"
            y="2"
            width="calc(100% - 4px)"
            height="calc(100% - 4px)"
            rx="16"
            strokeWidth="1.5"
            strokeDasharray="24 12"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.85, ease: "easeInOut" }}
          />
        </svg>

        <div className="mb-4 flex items-start justify-between gap-4 relative z-10">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Badge variant="purple" size="sm" className="font-mono text-[11px]">
                <Cpu className="size-3 mr-1 inline" /> SKU: GR-{product.id.padStart(4, "0")}
              </Badge>
              <Badge variant="default" size="sm">
                {product.category}
              </Badge>
            </div>
            <h2 className="text-pretty text-lg font-bold text-foreground sm:text-xl">
              {product.name}
            </h2>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 relative z-10">
          {/* Left: 3D Hardware Pedestal & Interactive Inspection Loupe */}
          <div className="flex flex-col gap-2">
            <motion.div
              ref={previewContainerRef}
              layoutId={`product-image-${product.id}`}
              onMouseMove={handlePreviewMouseMove}
              onMouseEnter={() => setIsInspecting(true)}
              onMouseLeave={handlePreviewMouseLeave}
              style={{
                perspective: 800,
                transformStyle: "preserve-3d",
              }}
              className="group relative aspect-square overflow-hidden rounded-2xl border-2 border-primary/30 bg-secondary/35 p-4 flex items-center justify-center shadow-[inset_0_0_28px_rgba(0,0,0,0.18)] cursor-crosshair select-none"
            >
              <motion.div
                style={{
                  rotateX: springY,
                  rotateY: springX,
                  transformStyle: "preserve-3d",
                }}
                className="size-full flex items-center justify-center will-change-transform"
              >
                {!dialogImgErr && product.image && !product.image.includes("_placeholder") ? (
                  <Image
                    src={product.image}
                    alt={product.name}
                    onError={() => setDialogImgErr(true)}
                    className="size-full object-contain drop-shadow-xl transition-transform duration-200"
                    style={{
                      transform: isInspecting ? "scale(1.16)" : "scale(1)",
                      transformOrigin: `${loupePos.x}% ${loupePos.y}%`,
                    }}
                  />
                ) : (
                  <div className="size-full flex flex-col items-center justify-center p-4 rounded-xl bg-primary/10 text-primary">
                    <Box className="size-16 mb-2 opacity-80" />
                    <span className="text-sm font-bold uppercase tracking-wider text-center line-clamp-1">{product.category}</span>
                    <span className="text-xs font-mono opacity-70 mt-1">GoRoBo Genuine</span>
                  </div>
                )}
              </motion.div>

              {/* Dynamic Pinout Inspection Loupe Overlay */}
              <AnimatePresence>
                {isInspecting && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    style={{
                      left: loupePos.clientX,
                      top: loupePos.clientY,
                    }}
                    className="pointer-events-none absolute size-24 -ml-12 -mt-12 rounded-full border-2 border-emerald-400 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.5)] backdrop-blur-xs flex items-center justify-center"
                  >
                    <div className="size-full rounded-full border border-white/40 flex items-center justify-center relative">
                      <div className="h-full w-px bg-emerald-400/50" />
                      <div className="w-full h-px bg-emerald-400/50 absolute" />
                      <span className="absolute -bottom-5 text-[9px] font-mono font-bold bg-background/90 text-emerald-500 px-1 rounded shadow-xs">
                        {loupePos.x > 50 ? "PIN 1-4 · I/O" : "STAGE · VCC"}
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Inspection prompt badge */}
              <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-background/85 px-2.5 py-1 text-[11px] font-mono text-muted-foreground shadow-sm backdrop-blur-sm">
                <ZoomIn className="size-3 text-emerald-500" />
                <span>Move cursor to 3D Inspect Pinouts</span>
              </div>
            </motion.div>
          </div>

          {/* Right: Details & WhatsApp Inquiry Tabs */}
          <div className="flex flex-col">
            <Tabs defaultValue="details">
              <TabsList className="w-full">
                <TabsTrigger value="details" className="flex-1">
                  Details
                </TabsTrigger>
                <TabsTrigger value="motion3d" className="flex-1">
                  3D &amp; Motion
                </TabsTrigger>
                <TabsTrigger value="inquiry" className="flex-1">
                  Inquiry
                </TabsTrigger>
              </TabsList>

              <TabsContent value="details" className="mt-4 flex flex-col gap-3">
                {product.description && (
                  <Text className="text-sm leading-relaxed text-muted-foreground">
                    {product.description}
                  </Text>
                )}
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-bold text-card-foreground">
                    {formatINR(product.price)}
                  </span>
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">⚡ Delivered across all Chennai in minutes</span>
                </div>
                <span className="inline-flex">
                  <Badge variant={product.inStock ? "success" : "danger"} size="md">
                    {product.inStock ? "In Stock · Ready for Dispatch" : "Out of Stock"}
                  </Badge>
                </span>
                {product.inStock && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <span className="text-sm">⚡</span>
                    <span><strong>Delivered in Minutes:</strong> Instant hyperlocal express dispatch across Chennai. Express delivery pan-India.</span>
                  </div>
                )}

                <div className="my-1 h-px bg-border" role="separator" />

                <InfoRow icon={<Tag className="size-4" aria-hidden="true" />}>
                  Category: {product.category}
                </InfoRow>
                <InfoRow icon={<IndianRupee className="size-4" aria-hidden="true" />}>
                  {formatINR(product.price)}
                </InfoRow>
                <InfoRow icon={<PackageCheck className="size-4" aria-hidden="true" />}>
                  {product.inStock ? "Ready to ship" : "Currently unavailable"}
                </InfoRow>
                <InfoRow icon={<Hash className="size-4" aria-hidden="true" />}>
                  SKU: GR-{product.id.padStart(4, "0")}
                </InfoRow>

                <Alert variant="info" className="mt-1 text-xs">
                  Bulk pricing, custom BOM procurement, and institutional quotations available on request.
                </Alert>
                {/microcontroller|board|arduino|esp32|raspberry|motor|servo|actuator|driver|sensor/i.test(
                  product.category + " " + product.name
                ) && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    <span className="text-amber-600 dark:text-amber-400 font-bold shrink-0">⚠️</span>
                    <span>*Notice: Prices for microcontrollers, motors, and sensors might vary based on semiconductor batch cycles and market rates.</span>
                  </div>
                )}

                <div className="mt-2 pt-3 border-t border-border">
                  <AnimatePresence mode="wait" initial={false}>
                    {cartQuantity === 0 ? (
                      <motion.div
                        key="dialog-add"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                      >
                        <Button
                          className="w-full h-10 gap-2 shadow-lg hover:shadow-primary/20 active:scale-95 transition-transform"
                          variant="primary"
                          disabled={!product.inStock}
                          onClick={(e) => handleAddToCart(e)}
                        >
                          <ShoppingCart className="size-4" aria-hidden="true" />
                          {product.inStock ? "Add to Cart" : "Out of Stock"}
                        </Button>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="dialog-qty"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="flex h-10 w-full items-center justify-between rounded-xl border border-primary/40 bg-primary/10 px-2 py-1 text-primary shadow-xs dark:bg-primary/15 dark:border-primary/45"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (cartQuantity === 1) removeItem(product.id)
                            else setCartItemQty(product.id, cartQuantity - 1)
                          }}
                          aria-label="Decrease quantity"
                          className="flex size-8 items-center justify-center rounded-lg bg-background text-foreground shadow-xs transition-colors hover:bg-muted active:scale-90 cursor-pointer"
                        >
                          {cartQuantity === 1 ? (
                            <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                          ) : (
                            <Minus className="size-4" aria-hidden="true" />
                          )}
                        </button>
                        <span className="flex items-center gap-1 font-mono text-sm font-bold text-foreground">
                          <span className="text-xs font-normal text-muted-foreground">In Cart:</span>
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={cartQuantity}
                              initial={{ y: -6, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              exit={{ y: 6, opacity: 0 }}
                              transition={{ type: "spring", stiffness: 360, damping: 20 }}
                              className="inline-block tabular-nums"
                            >
                              {cartQuantity}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleAddToCart(e)}
                          aria-label="Increase quantity"
                          className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 active:scale-90 cursor-pointer"
                        >
                          <Plus className="size-4" aria-hidden="true" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </TabsContent>

              <TabsContent value="motion3d" className="mt-4 flex flex-col gap-3">
                <div className="rounded-2xl border border-emerald-500/30 bg-black/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-emerald-400 flex items-center gap-1.5">
                      <Cpu className="size-3.5" /> 3D Spatial CAD &amp; Hardware Telemetry
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAutoSpinning(!isAutoSpinning)}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                        isAutoSpinning
                          ? "bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {isAutoSpinning ? "Auto-Spin ON" : "Auto-Spin OFF"}
                    </button>
                  </div>

                  {/* Category-calibrated Electrical & Bus Telemetry */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <div className="p-2 rounded-xl bg-zinc-900/80 border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px]">Operating Rail</span>
                      <span className="font-bold text-emerald-400">{motionProfile.operatingRail}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-900/80 border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px]">Thermal Profile</span>
                      <span className="font-bold text-amber-400">{motionProfile.thermalProfile}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-900/80 border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px]">Bus Telemetry</span>
                      <span className="font-bold text-sky-400">{motionProfile.busInterface}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-900/80 border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px]">Packaging &amp; Guard</span>
                      <span className="font-bold text-emerald-300">{motionProfile.protectionClass}</span>
                    </div>
                  </div>

                  {/* Product Motion Studio Trigger */}
                  <div className="pt-2 border-t border-zinc-800 flex flex-col gap-2">
                    <span className="text-xs text-zinc-300 leading-snug">
                      Launch the interactive 3D motion preview tailored to {product.name}, its electrical specs, and live dispatch status.
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoModalOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 py-2.5 px-4 text-xs font-bold transition-all shadow-md cursor-pointer hover:scale-[1.02]"
                    >
                      <Film className="size-3.5" />
                      <span>Watch Product Motion &amp; Spec Video</span>
                    </button>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="inquiry" className="mt-4 flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="inq-name">
                    Your Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="inq-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Priya Kumar"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="inq-qty">Quantity</Label>
                  <Input
                    id="inq-qty"
                    type="number"
                    min={1}
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="inq-note">Note (optional)</Label>
                  <Textarea
                    id="inq-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Any specific requirement or project BOM..."
                    rows={3}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox checked={agree} onCheckedChange={(v) => setAgree(Boolean(v))} />
                  Send this inquiry directly to Go RoBo engineering team via WhatsApp
                </label>
              </TabsContent>
            </Tabs>
          </div>
        </div>

        <div className="mt-6 flex justify-end relative z-10">
          <Button className="w-full gap-1.5 sm:w-auto" disabled={!agree || !name.trim()} onClick={submit}>
            <MessageCircle className="size-4" aria-hidden="true" />
            Send inquiry on WhatsApp
          </Button>
        </div>

        {/* 3D Motion & Product Video Studio Modal */}
        {videoModalOpen && (
          <VideoMotionModal
            isOpen={videoModalOpen}
            onClose={() => setVideoModalOpen(false)}
            title={`${product.name} — 3D Product & Spec Showcase`}
            subtitle={`${product.category} · SKU: GR-${product.id.padStart(4, "0")}`}
            posterSrc={resolvedProductPoster}
            motionScene="product"
            productMedia={{
              id: product.id,
              name: product.name,
              category: product.category,
              priceFormatted: formatINR(product.price),
              image: resolvedProductPoster,
              inStock: product.inStock,
              description: product.description,
            }}
            description={product.description || "Production-grade electronic component verified for high-speed Chennai dispatch, collegiate robotics prototypes, and custom maker builds."}
            tags={[product.category, ...motionProfile.calloutTags]}
          />
        )}
      </motion.div>
    </Modal>
  )
}
