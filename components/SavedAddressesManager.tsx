"use client"

import React, { useState } from "react"
import {
  MapPin,
  Plus,
  Trash2,
  Check,
  Building,
  Home,
  Briefcase,
  Wrench,
  ExternalLink,
  Edit2,
  CheckCircle2,
  Navigation,
  Loader2,
  AlertCircle,
} from "lucide-react"
import { useAuth, type Address } from "./auth-context"
import {
  type GeoCoordinates,
  requestBrowserLocation,
  reverseGeocodeCoords,
} from "@/lib/geolocation"
import { LocationAccuracyMap } from "@/components/location/LocationAccuracyMap"

const TAG_ICONS = {
  "Lab / College": Building,
  "Home": Home,
  "Work": Briefcase,
  "Workshop": Wrench,
}

interface SavedAddressesManagerProps {
  onSelectAddress?: (address: Address) => void
  selectedAddressId?: string
  compact?: boolean
}

export function SavedAddressesManager({
  onSelectAddress,
  selectedAddressId,
  compact = false,
}: SavedAddressesManagerProps) {
  const { user, isAuthenticated, openAuthModal, saveAddress, deleteAddress, setDefaultAddress } = useAuth()

  const [isAdding, setIsAdding] = useState(false)
  const [tag, setTag] = useState<Address["tag"]>("Lab / College")
  const [recipientName, setRecipientName] = useState(user?.name || "")
  const [phone, setPhone] = useState(user?.phone || "")
  const [addressLine, setAddressLine] = useState("")
  const [city, setCity] = useState("")
  const [state, setState] = useState("")
  const [pincode, setPincode] = useState("")
  const [landmark, setLandmark] = useState("")
  const [mapsUrl, setMapsUrl] = useState("")
  const [isDefault, setIsDefault] = useState(false)
  const [saving, setSaving] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [gpsCoords, setGpsCoords] = useState<GeoCoordinates | null>(null)
  const [locationSuccessMsg, setLocationSuccessMsg] = useState("")
  const [locationError, setLocationError] = useState("")

  const applyCoordinates = async (coords: GeoCoordinates) => {
    setGpsCoords(coords)
    const geo = await reverseGeocodeCoords(coords)
    if (geo.addressLine) setAddressLine(geo.addressLine)
    setCity(geo.city || "")
    setState(geo.state || "")
    setPincode(geo.pincode || "")
    if (geo.mapsUrl) setMapsUrl(geo.mapsUrl)
    const accuracyTag =
      typeof coords.accuracy === "number" && coords.accuracy > 0
        ? ` (±${Math.round(coords.accuracy)}m accuracy)`
        : ""
    if (!geo.city && !geo.pincode) {
      setLocationSuccessMsg(
        `GPS Coordinates Locked: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}${accuracyTag}. Please enter your street, city, state, and pincode.`
      )
    } else {
      setLocationSuccessMsg(
        `GPS Coordinates Locked: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}${accuracyTag}`
      )
    }
  }

  const handleUseCurrentLocation = async () => {
    setIsLocating(true)
    setLocationError("")
    setLocationSuccessMsg("")
    try {
      const coords = await requestBrowserLocation()
      await applyCoordinates(coords)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not retrieve GPS location."
      setLocationError(msg)
    } finally {
      setIsLocating(false)
    }
  }

  const addresses = user?.addresses || []

  if (!isAuthenticated) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center">
        <MapPin className="mx-auto size-8 text-muted-foreground/60 mb-2" />
        <h4 className="text-sm font-bold text-foreground">Saved Addresses</h4>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
          Sign in with your mobile number to view and save your college lab, workshop, or home addresses.
        </p>
        <button
          onClick={openAuthModal}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 transition-all cursor-pointer"
        >
          <span>Sign In with Phone OTP</span>
        </button>
      </div>
    )
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addressLine.trim() || !recipientName.trim()) return

    setSaving(true)
    await saveAddress({
      tag,
      recipientName: recipientName.trim(),
      phone: phone.trim() || user?.phone || "",
      addressLine: addressLine.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      landmark: landmark.trim(),
      mapsUrl: mapsUrl.trim(),
      isDefault,
    })
    setSaving(false)
    setIsAdding(false)
    setAddressLine("")
    setLandmark("")
    setMapsUrl("")
  }

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 text-primary" />
          <h4 className="text-sm font-bold text-foreground font-mono">
            Saved Delivery Addresses ({addresses.length})
          </h4>
        </div>

        {!isAdding && (
          <button
            onClick={() => {
              setRecipientName(user?.name || "")
              setPhone(user?.phone || "")
              setIsAdding(true)
            }}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Add Address</span>
          </button>
        )}
      </div>

      {/* Add Address Form */}
      {isAdding && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-primary/30 bg-card p-4 sm:p-5 space-y-3 shadow-md animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between pb-2 border-b border-border/60">
            <span className="text-xs font-bold text-foreground font-mono">New Delivery Address</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isLocating}
                onClick={handleUseCurrentLocation}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isLocating ? (
                  <>
                    <Loader2 className="size-3 animate-spin" />
                    <span>Locating...</span>
                  </>
                ) : (
                  <>
                    <Navigation className="size-3" />
                    <span>Auto-Fill GPS Location</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>

          {locationSuccessMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>{locationSuccessMsg}</span>
            </div>
          )}

          {gpsCoords && (
            <LocationAccuracyMap
              coords={gpsCoords}
              addressLabel={addressLine}
              compact
              onSelectCoordinates={applyCoordinates}
            />
          )}

          {locationError && (
            <div className="flex items-center gap-2 rounded-xl bg-destructive/10 border border-destructive/30 px-3 py-1.5 text-xs text-destructive">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{locationError}</span>
            </div>
          )}

          {/* Tag Selector */}
          <div>
            <label className="block text-[11px] font-mono font-medium text-muted-foreground mb-1">
              Address Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(["Lab / College", "Workshop", "Home", "Work"] as const).map((t) => {
                const Icon = TAG_ICONS[t]
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                      tag === t
                        ? "bg-primary text-primary-foreground font-bold shadow-xs"
                        : "border border-border bg-secondary/40 text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    <Icon className="size-3" />
                    <span>{t}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">Recipient Name</label>
              <input
                type="text"
                required
                placeholder="Rohan V / IIT Madras"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">Mobile Number</label>
              <input
                type="tel"
                required
                placeholder="98401 23456"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono text-muted-foreground mb-1">
              Building, Street / Department Address
            </label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Centre for Innovation (CFI), Mechanical Engg Block, IIT Madras Campus"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground focus:border-primary focus:outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">State</label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">Pincode</label>
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">Landmark (Optional)</label>
              <input
                type="text"
                placeholder="Near Gajendra Circle / Admin Block"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-muted-foreground mb-1">Google Maps Link (Optional)</label>
              <input
                type="url"
                placeholder="https://maps.google.com/?q=..."
                value={mapsUrl}
                onChange={(e) => setMapsUrl(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="rounded border-border"
              />
              <span>Set as default delivery address</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 transition-all cursor-pointer disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Address"}
            </button>
          </div>
        </form>
      )}

      {/* Addresses List */}
      {addresses.length === 0 && !isAdding ? (
        <div className="rounded-xl border border-dashed border-border/80 p-6 text-center text-xs text-muted-foreground">
          No saved addresses yet. Click &quot;Add Address&quot; to save your college lab or workshop.
        </div>
      ) : (
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
          {addresses.map((addr) => {
            const Icon = TAG_ICONS[addr.tag] || MapPin
            const isSelected = selectedAddressId === addr.id

            return (
              <div
                key={addr.id}
                onClick={() => onSelectAddress?.(addr)}
                className={`relative rounded-2xl border p-4 transition-all text-left ${
                  onSelectAddress ? "cursor-pointer" : ""
                } ${
                  isSelected
                    ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary"
                    : "border-border bg-card hover:border-border/80"
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-[10px] font-mono font-bold text-foreground">
                      <Icon className="size-3 text-primary" />
                      <span>{addr.tag}</span>
                    </span>
                    {addr.isDefault && (
                      <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        DEFAULT
                      </span>
                    )}
                  </div>

                  {!onSelectAddress && (
                    <div className="flex items-center gap-1">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDefaultAddress(addr.id)
                          }}
                          className="text-[10px] font-mono text-muted-foreground hover:text-foreground cursor-pointer px-1.5 py-0.5 rounded hover:bg-muted"
                          title="Set as Default"
                        >
                          Make Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteAddress(addr.id)
                        }}
                        className="text-muted-foreground hover:text-rose-500 cursor-pointer p-1 rounded hover:bg-rose-500/10 transition-colors"
                        title="Delete Address"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  )}

                  {onSelectAddress && isSelected && (
                    <div className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-3" />
                    </div>
                  )}
                </div>

                <div className="text-xs font-bold text-foreground">{addr.recipientName}</div>
                <div className="text-[11px] font-mono text-muted-foreground">{addr.phone}</div>
                <p className="mt-1 text-xs text-muted-foreground/90 line-clamp-2 leading-relaxed">
                  {addr.addressLine}, {addr.city}, {addr.state} - {addr.pincode}
                </p>

                {addr.landmark && (
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground/70">Landmark:</span> {addr.landmark}
                  </div>
                )}

                {addr.mapsUrl && (
                  <a
                    href={addr.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    <span>View on Google Maps</span>
                    <ExternalLink className="size-2.5" />
                  </a>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
