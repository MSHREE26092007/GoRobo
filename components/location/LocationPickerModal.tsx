"use client"

import React, { useState, useMemo } from "react"
import { useDeliveryLocation } from "./DeliveryLocationContext"
import { LocationAccuracyMap } from "./LocationAccuracyMap"
import { POPULAR_CHENNAI_AREAS, calculateDistanceKm, calculateDynamicMinutes } from "@/lib/geolocation"
import {
  MapPin,
  Crosshair,
  Search,
  X,
  Zap,
  Clock,
  Compass,
  CheckCircle2,
  Building,
  ShieldCheck,
  AlertCircle
} from "lucide-react"

export function LocationPickerModal() {
  const {
    address,
    coords,
    hubMatch,
    distanceKm,
    etaMins,
    isModalOpen,
    closeLocationModal,
    detectCurrentLocation,
    updateCoordinates,
    selectAreaPreset,
    isDetecting,
    error,
  } = useDeliveryLocation()

  const [searchQuery, setSearchQuery] = useState("")

  const filteredAreas = useMemo(() => {
    if (!searchQuery.trim()) return POPULAR_CHENNAI_AREAS
    const q = searchQuery.toLowerCase().trim()
    return POPULAR_CHENNAI_AREAS.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.area.toLowerCase().includes(q) ||
        a.pincode.includes(q) ||
        a.landmark.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
    )
  }, [searchQuery])

  if (!isModalOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative flex flex-col w-full max-w-lg max-h-[90vh] overflow-hidden rounded-3xl border border-emerald-500/30 bg-background shadow-2xl shadow-emerald-500/10 transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-5 py-4 bg-gradient-to-r from-emerald-500/10 via-background to-teal-500/10">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-500">
              <MapPin className="size-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Select Delivery Location</h3>
              <p className="text-xs text-muted-foreground">Dynamic delivery minutes calculated from nearest dark store</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeLocationModal}
            className="flex size-8 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search area, tech park, street or pincode (e.g. 600040, Anna Nagar)..."
              className="w-full rounded-2xl border border-border/80 bg-secondary/40 py-2.5 pl-10 pr-4 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>

          {/* Primary GPS Button: "Use Current Location" (Blinkit / Zepto style) */}
          <button
            type="button"
            onClick={() => detectCurrentLocation({ keepModalOpen: true })}
            disabled={isDetecting}
            className="group relative flex w-full items-center justify-between overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/15 p-4 text-left transition-all hover:border-emerald-500 hover:shadow-lg hover:shadow-emerald-500/10 cursor-pointer disabled:opacity-50"
          >
            <div className="flex items-center gap-3">
              <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
                <Crosshair className={`size-5 ${isDetecting ? "animate-spin" : "group-hover:scale-110"} transition-transform`} />
                {!isDetecting && (
                  <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-400 animate-ping" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                  <span>{isDetecting ? "Detecting high-precision GPS..." : "Use Current Location (GPS)"}</span>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    RECOMMENDED
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Detect live coordinates, inspect accuracy radius on map, and calculate exact ETA
                </p>
              </div>
            </div>
            <Zap className="size-4 text-amber-500 shrink-0" />
          </button>

          {/* Error Message banner if GPS blocked */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="size-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">{error}</span>
                <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                  Select your area or robotics hub from the list below:
                </p>
              </div>
            </div>
          )}

          {/* Live Map Preview & GPS Accuracy Radius */}
          <div className="space-y-2.5">
            <LocationAccuracyMap
              coords={coords}
              addressLabel={address.addressLine}
              nearestHubName={hubMatch.nearestHub.name}
              distanceKm={distanceKm}
              onSelectCoordinates={updateCoordinates}
            />
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{address.displayName}</p>
                <p className="text-[11px] font-mono text-muted-foreground">
                  {distanceKm < 40
                    ? `⚡ ${etaMins} mins from ${hubMatch.nearestHub.name}`
                    : "📦 1-Day Pan-India Air Dispatch"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeLocationModal}
                className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
              >
                Confirm Location
              </button>
            </div>
          </div>

          {/* Popular Areas Section */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Popular Chennai Hardware & Tech Hubs
              </span>
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                7 Dark Stores Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredAreas.map((preset) => {
                // Calculate real-time minutes for this area
                const dist = calculateDistanceKm(
                  preset.coords.latitude,
                  preset.coords.longitude,
                  13.0067,
                  80.2025 // Guindy central anchor
                )
                const mins = calculateDynamicMinutes(dist)
                const isSelected = address.pincode === preset.pincode || address.addressLine.includes(preset.name)

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectAreaPreset(preset.id)}
                    className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all hover:scale-[1.01] cursor-pointer ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/15 shadow-md shadow-emerald-500/10"
                        : "border-border/80 bg-secondary/30 hover:bg-secondary/60 hover:border-emerald-500/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="text-xs font-bold text-foreground leading-snug">
                          {preset.name}
                        </span>
                        {isSelected ? (
                          <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                        ) : (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                            ⚡ {mins} MINS
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1 line-clamp-1">
                        {preset.landmark}
                      </p>
                    </div>

                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-border/40 text-[10px] font-mono text-muted-foreground">
                      <span>PIN: {preset.pincode}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {dist.toFixed(1)} km
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-border/80 px-5 py-3 bg-secondary/30 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-500" />
            <span>Anti-static ESD sealed packaging on all hyperlocal orders</span>
          </div>
          <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
            Chennai Express ⚡
          </span>
        </div>
      </div>
    </div>
  )
}

