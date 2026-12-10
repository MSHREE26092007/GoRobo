"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  GitFork,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  PackageCheck,
  PackagePlus,
  Plus,
  Radio,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
  Truck,
  User,
  Zap,
} from "lucide-react"
import {
  Alert,
  BackButton,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  IconBadge,
  Image,
  Input,
  Label,
  Modal,
  PageHeader,
  Text,
  View,
} from "@amazecontinuityprojects/amazeui"
import { formatINR } from "@/lib/products"
import { buildCartInquiryUrl } from "@/lib/contact"
import { placeOrder } from "@/lib/gorobo-api"
import { useCart } from "@/components/cart-context"
import { useAuth, type Address } from "@/components/auth-context"
import { CartManagerBar } from "@/components/cart-manager-bar"
import { CartProductSearch } from "@/components/cart-product-search"
import { ThemeSwitcher } from "@/components/theme-switcher"
import { GoRoboLogo } from "@/components/gorobo-logo"
import { ResponsiveButton } from "@/components/responsive-button"
import { CONTACT_EMAIL, CONTACT_PHONE, WHATSAPP_CHANNEL_URL } from "@/lib/contact"
import { SHOW_BUZZ_EXTRA_CHARGES } from "@/lib/site"
import {
  formatResolvedAddress,
  requestBrowserLocation,
  resolveNearestHub,
  reverseGeocodeCoords,
  type GeoCoordinates,
} from "@/lib/geolocation"
import { useDeliveryLocation } from "@/components/location/DeliveryLocationContext"
import { LocationAccuracyMap } from "@/components/location/LocationAccuracyMap"
import { CustomerOrderTrackingView } from "@/components/location/CustomerOrderTrackingView"

const CUSTOMER_STORAGE_KEY = "gorobo-customer-details"

export default function CartPage() {
  const router = useRouter()
  const { lines, count, total, setQty, removeItem, clear } = useCart()
  const { user, isAuthenticated, openAuthModal, saveAddress } = useAuth()
  const {
    address: liveDeliveryAddress,
    etaFormatted,
    etaArrival,
    distanceKm: liveDistanceKm,
    hubMatch: liveHubMatch,
    openLocationModal,
  } = useDeliveryLocation()

  // Persisted customer details & address states
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [doorstepAddress, setDoorstepAddress] = useState("")
  const [mapsUrl, setMapsUrl] = useState("")
  const [deliveryMode, setDeliveryMode] = useState<"normal" | "buzz">("normal")
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null)
  const [saveThisAddress, setSaveThisAddress] = useState(true)

  // Validation & confirmation flow states
  const [validationError, setValidationError] = useState("")
  const [submissionError, setSubmissionError] = useState("")
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [targetWhatsappUrl, setTargetWhatsappUrl] = useState<string>("")

  // GPS Location state
  const [isLocating, setIsLocating] = useState(false)
  const [detectedCoords, setDetectedCoords] = useState<GeoCoordinates | null>(null)
  const [addressCity, setAddressCity] = useState("")
  const [addressState, setAddressState] = useState("")
  const [addressPincode, setAddressPincode] = useState("")
  const [showCheckoutMap, setShowCheckoutMap] = useState(false)
  const [locationStatus, setLocationStatus] = useState<{
    type: "success" | "info" | "error"
    text: string
  } | null>(null)

  const applyCheckoutCoords = async (coords: GeoCoordinates) => {
    setDetectedCoords(coords)
    setShowCheckoutMap(true)
    const geo = await reverseGeocodeCoords(coords)
    const match = resolveNearestHub(coords)
    const formatted = formatResolvedAddress(geo)
    const accuracyTag =
      typeof coords.accuracy === "number" && coords.accuracy > 0
        ? ` · GPS Accuracy ±${Math.round(coords.accuracy)}m`
        : ""

    setDoorstepAddress(formatted)
    setAddressCity(geo.city || "")
    setAddressState(geo.state || "")
    setAddressPincode(geo.pincode || "")
    setMapsUrl(geo.mapsUrl)
    setSelectedAddressId(null)

    if (match.isChennaiMetro) {
      setDeliveryMode("buzz")
      setLocationStatus({
        type: "success",
        text: `📍 Chennai Metro Detected: ~${match.distanceKm.toFixed(1)} km from ${match.nearestHub.name}${accuracyTag}. Selected ~${match.etaMins} min Buzz Delivery!`,
      })
    } else {
      setDeliveryMode("normal")
      setLocationStatus({
        type: "info",
        text: `📍 Located ~${match.distanceKm.toFixed(1)} km from Chennai Hub${accuracyTag}. Standard 1-Day Pan-India Air Courier selected.`,
      })
    }
  }

  const handleDetectCurrentLocation = async () => {
    setIsLocating(true)
    setValidationError("")
    setLocationStatus(null)
    try {
      const coords = await requestBrowserLocation()
      await applyCheckoutCoords(coords)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to access current GPS location."
      setLocationStatus({
        type: "error",
        text: msg,
      })
    } finally {
      setIsLocating(false)
    }
  }

  // Auto-fill from authenticated user and default saved address
  useEffect(() => {
    if (user) {
      if (!name && user.name) setName(user.name)
      if (!phone && user.phone) setPhone(user.phone)
      const defaultAddr = user.addresses?.find((a) => a.isDefault) || user.addresses?.[0]
      if (defaultAddr && !selectedAddressId) {
        setSelectedAddressId(defaultAddr.id)
        setName(defaultAddr.recipientName)
        setPhone(defaultAddr.phone)
        setDoorstepAddress(`${defaultAddr.addressLine}, ${defaultAddr.city} - ${defaultAddr.pincode}`)
        setAddressCity(defaultAddr.city || "")
        setAddressState(defaultAddr.state || "")
        setAddressPincode(defaultAddr.pincode || "")
        setMapsUrl(defaultAddr.mapsUrl || "")
      }
    }
  }, [user])

  const handleSelectSavedAddress = (addr: Address) => {
    setSelectedAddressId(addr.id)
    setName(addr.recipientName)
    setPhone(addr.phone)
    setDoorstepAddress(`${addr.addressLine}, ${addr.city} - ${addr.pincode}`)
    setAddressCity(addr.city || "")
    setAddressState(addr.state || "")
    setAddressPincode(addr.pincode || "")
    setMapsUrl(addr.mapsUrl || "")
  }

  // Scrub any legacy clear-text customer PII from browser localStorage
  useEffect(() => {
    try {
      localStorage.removeItem(CUSTOMER_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }, [])

  // Handle 3-second redirect countdown after confirmation
  useEffect(() => {
    if (countdown === null) return

    if (countdown === 0) {
      if (targetWhatsappUrl) {
        window.open(targetWhatsappUrl, "_blank", "noopener,noreferrer")
      }
      clear()
      return
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null))
    }, 1000)

    return () => clearTimeout(timer)
  }, [countdown, targetWhatsappUrl, clear])

  const [createdOrder, setCreatedOrder] = useState<{ id: string; tracking_number?: string; total?: number } | null>(null)

  const handleStartCheckout = () => {
    setValidationError("")
    setSubmissionError("")
    if (!name.trim()) {
      setValidationError("Please enter your name.")
      document.getElementById("cart-name")?.focus()
      document.getElementById("customer-details-card")?.scrollIntoView({ behavior: "smooth", block: "center" })
      return
    }
    const digits = phone.replace(/[\s\-()]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, "")
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setValidationError("Please enter a valid 10-digit Indian mobile number.")
      document.getElementById("cart-phone")?.focus()
      document.getElementById("customer-details-card")?.scrollIntoView({ behavior: "smooth", block: "center" })
      return
    }

    setConfirmModalOpen(true)
  }

  const handleFinalConfirmation = async () => {
    const digits = phone.replace(/[\s\-()]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, "")
    setIsSubmitting(true)
    setSubmissionError("")

    // Save address to user profile if requested, using real parsed/detected city, state & pincode
    if (saveThisAddress && doorstepAddress.trim() && !selectedAddressId && isAuthenticated) {
      const trimmedAddress = doorstepAddress.trim()
      const detectedPin = addressPincode.trim() || trimmedAddress.match(/\b([1-9]\d{5})\b/)?.[1] || ""
      const segments = trimmedAddress
        .replace(/\s*[-,]?\s*\b[1-9]\d{5}\b/g, "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
      const resolvedCity =
        addressCity.trim() || (segments.length >= 2 ? segments[segments.length - 1] : "")
      const resolvedState =
        addressState.trim() ||
        (detectedPin.startsWith("6") && resolvedCity.toLowerCase().includes("chennai") ? "Tamil Nadu" : "")

      if (resolvedCity.length >= 2 && resolvedState.length >= 2 && /^\d{6}$/.test(detectedPin)) {
        saveAddress({
          tag: "Lab / College",
          recipientName: name.trim(),
          phone: digits,
          addressLine: trimmedAddress,
          city: resolvedCity,
          state: resolvedState,
          pincode: detectedPin,
          mapsUrl: mapsUrl.trim() || undefined,
          isDefault: false,
        }).catch(console.warn)
      }
    }

    const cleanMapsUrl = mapsUrl.trim() ? mapsUrl.trim().slice(0, 500) : undefined
    const fullLocation = doorstepAddress.trim()
      ? `${doorstepAddress.trim()} ${cleanMapsUrl ? `(${cleanMapsUrl})` : ""}`.trim()
      : cleanMapsUrl || ""

    const whatsappUrl = buildCartInquiryUrl(lines, {
      deliveryMode,
      name: name.trim(),
      phone: digits,
      mapsUrl: fullLocation || undefined,
    })
    setTargetWhatsappUrl(whatsappUrl)

    try {
      const order = await placeOrder({
        name: name.trim(),
        phone: digits,
        items: lines.map((l) => ({
          itemId: l.product.id,
          name: l.product.name,
          price: l.product.price,
          quantity: l.qty,
        })),
        deliveryMode,
        mapsUrl: cleanMapsUrl,
        userId: user?.uid,
        userEmail: user?.email,
        doorstepAddress: doorstepAddress.trim() ? doorstepAddress.trim().slice(0, 500) : undefined,
      })
      if (order) {
        setCreatedOrder({
          id: order.id,
          tracking_number: order.tracking_number,
          total: order.total,
        })
      } else {
        setSubmissionError("Order creation encountered a temporary delay. You can connect directly via WhatsApp.")
      }
    } catch (err) {
      console.warn("Order recording failed, proceeding to WhatsApp inquiry:", err)
      setSubmissionError("Order processing was delayed. You can confirm directly via WhatsApp.")
    }

    setIsSubmitting(false)
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-2 pb-4 sm:px-6">
          <PageHeader
            icon={<GoRoboLogo className="h-7 w-auto" />}
            title=""
            meta={
              <div className="flex items-center gap-2">
                <Badge variant="info" size="sm">
                  {count} {count === 1 ? "item" : "items"} in cart
                </Badge>
                <span className="hidden text-sm text-muted-foreground sm:inline">
                  Checkout &amp; Inquiries
                </span>
              </div>
            }
            actions={
              <div className="flex items-center gap-2">
                <BackButton onClick={() => router.push("/")} />
                <ThemeSwitcher />
                <ResponsiveButton
                  icon={<Radio className="size-4 shrink-0" aria-hidden="true" />}
                  label="Channel"
                  aria-label="Join the Go RoBo channel"
                  onClick={() => window.open(WHATSAPP_CHANNEL_URL, "_blank", "noopener,noreferrer")}
                />
              </div>
            }
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Breadcrumb & Navigation */}
        <div className="mb-6 flex items-center justify-between">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Link href="/" className="transition-colors hover:text-foreground">
              Catalog
            </Link>
            <span>/</span>
            <span className="font-semibold text-foreground">Shopping Cart</span>
          </nav>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/")}
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Continue Shopping
          </Button>
        </div>

        {/* Multi-cart manager */}
        <div className="mb-6">
          <CartManagerBar />
        </div>

        {lines.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center shadow-xs">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-secondary/80 text-muted-foreground shadow-inner">
              <ShoppingBag className="size-8" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Your cart is empty</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Search below to add products straight from this page, or explore the full catalogue of robotics parts.
            </p>
            <div className="mx-auto mt-6 max-w-xl text-left">
              <CartProductSearch />
            </div>
            <div className="mt-6 flex justify-center gap-3">
              <Button onClick={() => router.push("/")} className="gap-2">
                <ShoppingCart className="size-4" aria-hidden="true" />
                Explore Catalog
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left Column: Items List, Delivery Options & Customer Info */}
            <div className="flex flex-col gap-6 lg:col-span-7">
              {/* 1. Items Card */}
              <Card className="overflow-hidden">
                <CardHeader
                  action={
                    <button
                      type="button"
                      onClick={clear}
                      className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Clear all
                    </button>
                  }
                >
                  <div className="flex items-center gap-2">
                    <IconBadge color="purple" size="sm">
                      <ShoppingBag className="size-4" aria-hidden="true" />
                    </IconBadge>
                    <div>
                      <CardTitle>Cart Items</CardTitle>
                      <CardDescription>
                        {lines.length} {lines.length === 1 ? "product" : "products"} ({count} total units)
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="divide-y divide-border pt-0">
                  {lines.map(({ product, qty }) => (
                    <div
                      key={product.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between first:pt-0"
                    >
                      {/* Left: Thumbnail & Name info (Properly constrained with min-w-0 and flex-1) */}
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary/40 p-1.5 sm:size-16 sm:p-2">
                          <Image
                            src={product.image || "/placeholder.svg"}
                            alt={product.name}
                            className="size-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="mb-0.5 inline-block rounded-md bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                            {product.category}
                          </span>
                          <h3 className="truncate text-sm font-semibold text-foreground" title={product.name}>
                            {product.name}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {formatINR(product.price)} each
                          </p>
                        </div>
                      </div>

                      {/* Right: Quantity Controls & Subtotal (shrink-0 to prevent compression or overflow) */}
                      <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end sm:gap-4">
                        <div className="flex items-center gap-1 rounded-xl border border-border bg-background p-1 shadow-xs">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${product.name}`}
                            onClick={() => setQty(product.id, qty - 1)}
                            className="flex size-7 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted active:scale-90 cursor-pointer"
                          >
                            {qty === 1 ? (
                              <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                            ) : (
                              <Minus className="size-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <span className="w-8 text-center font-mono text-sm font-bold tabular-nums text-foreground">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${product.name}`}
                            onClick={() => setQty(product.id, qty + 1)}
                            className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary/90 active:scale-90 cursor-pointer"
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="w-24 shrink-0 text-right">
                          <span className="font-mono text-sm font-bold text-foreground">
                            {formatINR(product.price * qty)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* 2. Find & Add Products Card */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <IconBadge color="emerald" size="sm">
                      <PackagePlus className="size-4" aria-hidden="true" />
                    </IconBadge>
                    <div>
                      <CardTitle>Add More Products</CardTitle>
                      <CardDescription>
                        Search the full catalog and add items without leaving this page
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <CartProductSearch />
                </CardContent>
              </Card>

              {/* 3. Delivery Options Card (Stacked UI, Title above Subtitle, AmazeUI) */}
              <Card>
                <CardHeader
                  action={
                    deliveryMode === "buzz" ? (
                      <Badge variant="warning" size="sm" className="gap-1">
                        <Zap className="size-3 fill-amber-500 text-amber-500" />
                        Chennai Only
                      </Badge>
                    ) : (
                      <Badge variant="default" size="sm">
                        Standard
                      </Badge>
                    )
                  }
                >
                  <div className="flex items-center gap-2">
                    <IconBadge color={deliveryMode === "buzz" ? "amber" : "emerald"} size="sm">
                      {deliveryMode === "buzz" ? (
                        <Zap className="size-4 fill-current" aria-hidden="true" />
                      ) : (
                        <Truck className="size-4" aria-hidden="true" />
                      )}
                    </IconBadge>
                    <div>
                      <CardTitle>Delivery Options</CardTitle>
                      <CardDescription>
                        Select your preferred fulfillment speed and timeline
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-3">
                  {/* Normal Delivery Option */}
                  <div
                    onClick={() => setDeliveryMode("normal")}
                    className={`group relative flex flex-col gap-1.5 rounded-xl border p-4 transition-all cursor-pointer ${
                      deliveryMode === "normal"
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30 shadow-xs dark:bg-primary/10"
                        : "border-border bg-card hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex size-4 items-center justify-center rounded-full border transition-colors ${
                            deliveryMode === "normal"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground"
                          }`}
                        >
                          {deliveryMode === "normal" && (
                            <div className="size-1.5 rounded-full bg-primary-foreground" />
                          )}
                        </div>
                        <Text className="text-sm font-bold text-foreground">
                          Normal Delivery
                        </Text>
                      </div>
                      <Badge variant="default" size="sm">
                        1&ndash;2 Days
                      </Badge>
                    </div>
                    <Text className="pl-6.5 text-xs text-muted-foreground">
                      Standard fulfillment timeline across Chennai &amp; India.
                    </Text>
                  </div>

                  {/* Buzz Delivery Option */}
                  <div
                    onClick={() => setDeliveryMode("buzz")}
                    className={`group relative flex flex-col gap-1.5 rounded-xl border p-4 transition-all cursor-pointer ${
                      deliveryMode === "buzz"
                        ? "border-amber-500 bg-amber-500/5 ring-1 ring-amber-500/30 shadow-xs dark:bg-amber-500/10"
                        : "border-border bg-card hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex size-4 items-center justify-center rounded-full border transition-colors ${
                            deliveryMode === "buzz"
                              ? "border-amber-500 bg-amber-500 text-white"
                              : "border-muted-foreground"
                          }`}
                        >
                          {deliveryMode === "buzz" && (
                            <div className="size-1.5 rounded-full bg-white" />
                          )}
                        </div>
                        <Text className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                          <Zap className="size-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                          Buzz Delivery ({etaFormatted})
                        </Text>
                      </div>
                      <Badge variant="warning" size="sm" className="font-mono font-bold">
                        ⚡ {etaFormatted}
                      </Badge>
                    </div>
                    <Text className="pl-6.5 text-xs text-muted-foreground">
                      Express priority dispatch from {liveHubMatch.nearestHub.name} (~{liveDistanceKm.toFixed(1)} km) &bull; Arrives by {etaArrival}.{SHOW_BUZZ_EXTRA_CHARGES ? " Extra delivery charges apply." : ""}
                    </Text>
                  </div>

                  {deliveryMode === "buzz" && (
                    <Alert variant="warning" className="text-xs">
                      <strong>⚡ Buzz Delivery — {etaFormatted} (Arriving by {etaArrival}):</strong> Dispatched from {liveHubMatch.nearestHub.name}. Delivering to {liveDeliveryAddress.addressLine ? liveDeliveryAddress.addressLine.split(",")[0] : "your location"} (~{liveDistanceKm.toFixed(1)} km).{SHOW_BUZZ_EXTRA_CHARGES ? " Extra delivery fees apply based on location and courier rates." : ""}
                    </Alert>
                  )}
                </CardContent>
              </Card>

              {/* 4. Customer & Location Details Card */}
              <div id="customer-details-card">
              <Card>
                <CardHeader
                  action={
                    isAuthenticated ? (
                      <Badge variant="success" size="sm">
                        Verified Member
                      </Badge>
                    ) : (
                      <Badge variant="default" size="sm">
                        Auto-Saved
                      </Badge>
                    )
                  }
                >
                  <div className="flex items-center gap-2">
                    <IconBadge color="blue" size="sm">
                      <User className="size-4" aria-hidden="true" />
                    </IconBadge>
                    <div>
                      <CardTitle>Customer &amp; Delivery Details</CardTitle>
                      <CardDescription>
                        Details are remembered across sessions for hassle-free 1-click reordering
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-4">
                  {/* If user is logged in and has saved addresses */}
                  {isAuthenticated && user?.addresses && user.addresses.length > 0 && (
                    <div className="flex flex-col gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-foreground flex items-center gap-1.5">
                          <MapPin className="size-3.5 text-primary" />
                          <span>Select Saved Delivery Address:</span>
                        </span>
                        {selectedAddressId && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAddressId(null)
                              setDoorstepAddress("")
                              setMapsUrl("")
                            }}
                            className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer underline"
                          >
                            Enter New Address
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                        {user.addresses.map((addr) => {
                          const isSelected = selectedAddressId === addr.id
                          return (
                            <div
                              key={addr.id}
                              onClick={() => handleSelectSavedAddress(addr)}
                              className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                                isSelected
                                  ? "border-primary bg-background shadow-xs ring-1 ring-primary"
                                  : "border-border/60 bg-card hover:bg-muted/50"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px] mb-1">
                                <span className="font-bold text-foreground">{addr.tag}</span>
                                {isSelected && (
                                  <span className="text-[10px] font-mono font-bold text-primary">
                                    SELECTED
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-semibold text-foreground truncate">
                                {addr.recipientName} &bull; {addr.phone}
                              </div>
                              <div className="text-[11px] text-muted-foreground truncate">
                                {addr.addressLine}, {addr.city} - {addr.pincode}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Sign In via SMS OTP banner if guest */}
                  {!isAuthenticated && (
                    <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <MapPin className="size-4 text-primary" />
                        <span className="text-muted-foreground">
                          Have saved lab or college addresses?
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={openAuthModal}
                        className="font-bold text-primary hover:underline cursor-pointer"
                      >
                        Sign in via Mobile OTP
                      </button>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="cart-name" className="text-xs font-semibold">
                        Your Name <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="cart-name"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value)
                          setSelectedAddressId(null)
                        }}
                        placeholder="e.g. Priya Kumar"
                        autoComplete="name"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="cart-phone" className="text-xs font-semibold">
                        Mobile Number <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="cart-phone"
                        type="tel"
                        inputMode="numeric"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value)
                          setSelectedAddressId(null)
                        }}
                        placeholder="+91 9XXXX XXXXX"
                        autoComplete="tel"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="cart-doorstep-address" className="text-xs font-semibold">
                        Doorstep Delivery Address (Campus / Lab / Street)
                      </Label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {liveDeliveryAddress.addressLine && (
                          <button
                            type="button"
                            onClick={() => {
                              const full = formatResolvedAddress(liveDeliveryAddress)
                              setDoorstepAddress(full)
                              setAddressCity(liveDeliveryAddress.city || "")
                              setAddressState(liveDeliveryAddress.state || "")
                              setAddressPincode(liveDeliveryAddress.pincode || "")
                              setMapsUrl(liveDeliveryAddress.mapsUrl || "")
                              setDetectedCoords(liveDeliveryAddress.coordinates)
                              setShowCheckoutMap(true)
                              setSelectedAddressId(null)
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-600 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1 rounded-lg border border-emerald-500/30 transition-all cursor-pointer"
                            title="Auto-fill with currently active location from header"
                          >
                            <Zap className="size-3 fill-amber-500 text-amber-500" />
                            <span>Use {liveDeliveryAddress.addressLine.split(",")[0]}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isLocating}
                          onClick={handleDetectCurrentLocation}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 rounded-lg border border-emerald-500/30 transition-all cursor-pointer disabled:opacity-50"
                        >
                          {isLocating ? (
                            <>
                              <Loader2 className="size-3 animate-spin" />
                              <span>Locating GPS...</span>
                            </>
                          ) : (
                            <>
                              <Navigation className="size-3" />
                              <span>Live GPS</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCheckoutMap((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground bg-secondary/70 hover:bg-secondary px-2 py-1 rounded-lg border border-border transition-all cursor-pointer"
                        >
                          <MapPin className="size-3 text-emerald-500" />
                          <span>{showCheckoutMap ? "Hide Map" : "Accuracy Map"}</span>
                        </button>
                      </div>
                    </div>
                    <Input
                      id="cart-doorstep-address"
                      value={doorstepAddress}
                      onChange={(e) => {
                        const val = e.target.value
                        setDoorstepAddress(val)
                        setSelectedAddressId(null)
                        const pin = val.match(/\b([1-9]\d{5})\b/)?.[1]
                        if (pin) setAddressPincode(pin)
                      }}
                      placeholder="e.g. Centre for Innovation, Mech Engg Dept, IIT Madras, Chennai - 600036"
                    />

                    {locationStatus && (
                      <div
                        className={`text-[11px] px-3 py-1.5 rounded-lg border flex items-center gap-2 mt-1 ${
                          locationStatus.type === "success"
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-medium"
                            : locationStatus.type === "info"
                            ? "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300 font-medium"
                            : "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300"
                        }`}
                      >
                        <span>{locationStatus.text}</span>
                      </div>
                    )}

                    {showCheckoutMap && (() => {
                      const activeCoords = detectedCoords || liveDeliveryAddress.coordinates
                      const activeMatch = resolveNearestHub(activeCoords)
                      return (
                        <div className="mt-2">
                          <LocationAccuracyMap
                            coords={activeCoords}
                            addressLabel={doorstepAddress || liveDeliveryAddress.addressLine}
                            nearestHubName={activeMatch.nearestHub.name}
                            distanceKm={activeMatch.distanceKm}
                            compact
                            onSelectCoordinates={applyCheckoutCoords}
                          />
                        </div>
                      )
                    })()}
                  </div>

                  {isAuthenticated && !selectedAddressId && doorstepAddress.trim().length > 5 && (
                    <div className="space-y-2 pt-0.5">
                      <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveThisAddress}
                          onChange={(e) => setSaveThisAddress(e.target.checked)}
                          className="rounded border-border"
                        />
                        <span>Save this address to my Go RoBo profile for future 1-click orders</span>
                      </label>
                      {saveThisAddress && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <Input
                            value={addressCity}
                            onChange={(e) => setAddressCity(e.target.value)}
                            placeholder="City (e.g. Chennai)"
                            aria-label="City for saved address"
                          />
                          <Input
                            value={addressState}
                            onChange={(e) => setAddressState(e.target.value)}
                            placeholder="State (e.g. Tamil Nadu)"
                            aria-label="State for saved address"
                          />
                          <Input
                            value={addressPincode}
                            onChange={(e) => setAddressPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            placeholder="6-digit Pincode"
                            inputMode="numeric"
                            aria-label="Pincode for saved address"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="cart-maps" className="flex items-center gap-1.5 text-xs font-semibold">
                        <MapPin className="size-3.5 text-emerald-500" aria-hidden="true" />
                        Google Maps Location Link <span className="text-muted-foreground text-[10px] font-normal">(Optional)</span>
                      </Label>
                    </div>
                    <Input
                      id="cart-maps"
                      type="url"
                      value={mapsUrl}
                      onChange={(e) => setMapsUrl(e.target.value)}
                      placeholder="e.g. https://maps.app.goo.gl/... or pin location"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Paste a Google Maps share link or pin location to ensure direct doorstep delivery.
                    </p>
                  </div>

                  {validationError && (
                    <Alert variant="error" className="text-xs">
                      {validationError}
                    </Alert>
                  )}
                </CardContent>
              </Card>
              </div>
            </div>

            {/* Right Column: Sticky Order Summary */}
            <div className="lg:col-span-5">
              <Card className="sticky top-6 shadow-md">
                <CardHeader>
                  <CardTitle>Order Summary</CardTitle>
                  <CardDescription>
                    Review items, estimated costs &amp; discounts
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-col gap-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      Subtotal ({count} {count === 1 ? "item" : "items"})
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {formatINR(total)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                    <span className="flex items-center gap-1">
                      <Sparkles className="size-3.5" />
                      Promo Discount (2%)
                    </span>
                    <span className="text-xs font-semibold">Applied on final quote</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Delivery Speed</span>
                    <span className="font-medium text-foreground">
                      {deliveryMode === "buzz" ? "⚡ Buzz Delivery (Chennai Only)" : "Normal Delivery"}
                    </span>
                  </div>

                  <div className="my-1 h-px bg-border" role="separator" />

                  <div className="flex items-baseline justify-between">
                    <span className="text-base font-bold text-foreground">Estimated Total</span>
                    <div className="text-right">
                      <span className="font-mono text-xl font-bold text-foreground">
                        {formatINR(total)}
                      </span>
                      <p className="text-[10px] text-muted-foreground">excl. shipping</p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-secondary/50 p-3 text-[11px] text-muted-foreground leading-relaxed">
                    The flat 2% promo discount will be applied when your final official quotation is generated.
                  </div>

                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-1.5">
                    <span className="text-amber-600 dark:text-amber-400 font-bold shrink-0">⚠️</span>
                    <span><strong>Pricing Notice:</strong> Final prices for <strong>microcontrollers, motors, and sensors</strong> might vary slightly based on real-time semiconductor market rates at dispatch.</span>
                  </div>
                </CardContent>

                <CardFooter className="flex-col gap-3 pt-0">
                  {validationError && (
                    <div className="w-full rounded-xl border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive text-center font-medium animate-pulse">
                      ⚠️ {validationError}
                    </div>
                  )}
                  <Button
                    className="w-full gap-2 py-6 text-base font-semibold shadow-md"
                    onClick={handleStartCheckout}
                  >
                    <PackageCheck className="size-5" aria-hidden="true" />
                    Confirm Order ({count})
                  </Button>

                  <div className="flex flex-col items-center gap-1 text-center text-xs text-muted-foreground">
                    <p className="flex items-center gap-1 font-medium">
                      <MessageCircle className="size-3.5 text-emerald-500" />
                      Direct confirmation with Go RoBo specialists
                    </p>
                    <p>Inquiries serviced across Chennai &amp; India</p>
                  </div>
                </CardFooter>
              </Card>
            </div>
          </div>
        )}

        {/* Footer info */}
        <View className="mt-16 flex flex-col items-center gap-2 border-t border-border py-6 text-center">
          <Text className="text-sm font-medium text-foreground">Go RoBo &mdash; Robotics &amp; DIY Electronics</Text>
          <Text className="text-xs text-muted-foreground">
            {CONTACT_PHONE} &middot; {CONTACT_EMAIL}
          </Text>
        </View>
      </main>

      {/* 2-Step Confirmation Modal */}
      <Modal
        isOpen={confirmModalOpen}
        onClose={() => {
          if (!createdOrder) {
            setConfirmModalOpen(false)
          } else {
            clear()
            setConfirmModalOpen(false)
            router.push("/")
          }
        }}
        title={!createdOrder ? "Confirm Your Order" : "Order Dispatch Telemetry"}
        maxWidth={createdOrder ? "max-w-4xl" : "max-w-lg"}
      >
        {!createdOrder ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-secondary/30 p-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Order Recap
              </h3>
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Items:</span>
                  <span className="font-semibold text-foreground">
                    {count} units ({lines.length} lines)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Delivery Speed:</span>
                  <span className="font-semibold text-foreground">
                    {deliveryMode === "buzz" ? "⚡ Buzz Delivery (Chennai Only)" : "Normal Delivery"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Customer:</span>
                  <span className="font-semibold text-foreground">{name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Phone:</span>
                  <span className="font-mono font-semibold text-foreground">{phone}</span>
                </div>
                {mapsUrl && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Location Pin:</span>
                    <span className="truncate max-w-[200px] text-xs text-primary underline">
                      {mapsUrl}
                    </span>
                  </div>
                )}
                <div className="mt-2 border-t border-border pt-2 flex justify-between font-bold">
                  <span>Subtotal:</span>
                  <span className="font-mono text-base">{formatINR(total)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-primary/10 p-3 text-xs leading-relaxed text-foreground border border-primary/20">
              <strong>Order Flow:</strong> Placing your order records it in the live database, generates your official tracking code, and provides direct WhatsApp and invoice access.
            </div>

            {submissionError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive text-center font-medium space-y-2">
                <p>⚠️ {submissionError}</p>
                {targetWhatsappUrl && (
                  <a
                    href={targetWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-[#20ba59] transition"
                  >
                    <span>Confirm Order on WhatsApp</span>
                    <ArrowRight className="size-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => setConfirmModalOpen(false)}
                disabled={isSubmitting}
              >
                Go Back &amp; Edit
              </Button>
              <Button
                variant="primary"
                className="gap-2"
                onClick={handleFinalConfirmation}
                disabled={isSubmitting}
              >
                <PackageCheck className="size-4" aria-hidden="true" />
                {isSubmitting ? "Placing Order..." : "Confirm & Place Order"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-2">
            <CustomerOrderTrackingView
              order={{
                id: createdOrder.id,
                tracking_number: createdOrder.tracking_number,
                customer_name: name,
                phone: phone,
                delivery_mode: deliveryMode,
                total: createdOrder.total || total,
                items: lines.map((l) => ({
                  name: l.product.name,
                  quantity: l.qty,
                  price: l.product.price,
                  total_price: l.product.price * l.qty,
                })),
                doorstep_address: doorstepAddress,
                created_at: new Date().toISOString(),
                delivery_estimate: etaFormatted,
              }}
              onClose={() => {
                clear()
                setConfirmModalOpen(false)
                router.push("/")
              }}
            />
          </div>
        )}
      </Modal>
    </div>
  )
}
