"use client"

import React from "react"
import { useDeliveryLocation } from "./DeliveryLocationContext"
import { MapPin, ChevronDown, Zap, Truck, Crosshair, Clock, Menu } from "lucide-react"
import { StickyCartButton } from "@/components/cart-button"
import { StoreSoundToggle } from "@/components/order-sound-control"
import { useCatalog } from "@/components/catalog-context"

export function BlinkitLocationHeader() {
  const { setMobileMenuOpen } = useCatalog()
  const {
    address,
    coords,
    deliveryName,
    deliveryTime,
    hubMatch,
    isChennai,
    isLocationChosen,
    isDetecting,
    openLocationModal,
    detectCurrentLocation,
  } = useDeliveryLocation()

  const shortArea = isLocationChosen && address.addressLine
    ? address.addressLine.split(",")[0].trim()
    : "Set your location"

  return (
    <header className="sticky top-0 z-40 w-full overflow-x-clip border-b border-emerald-500/20 bg-background/95 backdrop-blur-md transition-all">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-3 sm:px-6 gap-2">
        {/* Left: Mobile Menu Trigger + delivery type and address */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
            className="md:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-secondary/60 text-foreground transition-colors hover:bg-secondary active:scale-95 cursor-pointer"
          >
            <Menu className="size-4.5" aria-hidden="true" />
          </button>
          {/* Delivery type badge */}
          <button
            type="button"
            onClick={openLocationModal}
            className="group relative flex items-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 px-2.5 py-1.5 text-xs font-black tracking-tight text-white shadow-md shadow-emerald-500/20 transition-all hover:scale-105 hover:shadow-emerald-500/30 cursor-pointer shrink-0"
            title="Change delivery location"
          >
            {/* Shimmer sweep */}
            <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent group-hover:animate-[shimmer_1.4s_infinite]" />
            {isChennai ? (
              <Zap className="size-3.5 fill-amber-300 text-amber-300" />
            ) : (
              <Truck className="size-3.5 text-white" />
            )}
            <span className="font-mono text-[11px] sm:text-xs font-black tracking-wider uppercase">
              {deliveryName.replace(" Delivery", "")}
            </span>
          </button>

          {/* Delivery Address Pill */}
          <button
            type="button"
            onClick={openLocationModal}
            className="flex items-center gap-1.5 text-left rounded-lg px-2 py-1 transition-colors hover:bg-secondary/60 cursor-pointer min-w-0"
          >
            <div className="relative flex items-center justify-center shrink-0">
              <MapPin className="size-4 text-emerald-500 dark:text-emerald-400" />
              <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-emerald-500 animate-ping" />
            </div>

            <div className="flex flex-col min-w-0 leading-tight">
              <div className="flex items-center gap-1 text-xs font-bold text-foreground truncate">
                <span className="truncate">{shortArea}</span>
                <ChevronDown className="size-3 shrink-0 text-muted-foreground transition-transform group-hover:translate-y-0.5" />
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-mono truncate">
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                  {!isLocationChosen
                    ? "Chennai and all India"
                    : isChennai
                      ? `Nearest hub: ${hubMatch.nearestHub.name}`
                      : "Courier across India"}
                </span>
                {typeof coords.accuracy === "number" && coords.accuracy > 0 && (
                  <span className="hidden sm:inline rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                    ±{Math.round(coords.accuracy)}m
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>

        {/* Center / Right: GPS, delivery time & sticky cart */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Quick GPS Locator Pill */}
          <button
            type="button"
            onClick={() => detectCurrentLocation({ openModalOnSuccess: true })}
            disabled={isDetecting}
            className="hidden sm:flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-all cursor-pointer disabled:opacity-50"
            title="Find my location and check it on the map"
          >
            <Crosshair className={`size-3.5 ${isDetecting ? "animate-spin text-emerald-400" : "text-emerald-500"}`} />
            <span>{isDetecting ? "Locating..." : "Locate Me"}</span>
          </button>

          {/* Delivery time */}
          <div className="hidden lg:flex items-center gap-1.5 rounded-full border border-border/80 bg-secondary/50 px-2.5 py-1 text-[11px] font-mono text-muted-foreground">
            <Clock className="size-3 text-amber-500" />
            <span className="font-semibold text-foreground">
              {deliveryTime}
            </span>
          </div>

          <StoreSoundToggle />
          <StickyCartButton />
        </div>
      </div>
    </header>
  )
}

