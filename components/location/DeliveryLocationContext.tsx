"use client"

import React, { createContext, useContext, useEffect, useRef, useState, useCallback, useMemo } from "react"
import {
  type GeoCoordinates,
  type GeocodedAddress,
  type HubDistanceMatch,
  type PopularAreaPreset,
  CHENNAI_HUBS,
  POPULAR_CHENNAI_AREAS,
  resolveNearestHub,
  requestBrowserLocation,
  reverseGeocodeCoords,
  getSavedAreaPresetId,
  getSavedLocation,
  getSavedAddress,
  saveAddress,
  saveAreaPresetId,
  saveLocationInMemory,
} from "@/lib/geolocation"
import { deliveryTimeText } from "@/lib/store-facts"

export interface DetectLocationOptions {
  keepModalOpen?: boolean
  openModalOnSuccess?: boolean
}

interface DeliveryLocationContextType {
  address: GeocodedAddress
  coords: GeoCoordinates
  hubMatch: HubDistanceMatch
  distanceKm: number
  /** "Buzz Delivery" inside Chennai, "Normal Delivery" elsewhere. */
  deliveryName: string
  /** The confirmed delivery time, or a line saying it is confirmed after ordering. */
  deliveryTime: string
  isChennai: boolean
  /** False while the address is only the shop's default, not one the visitor picked. */
  isLocationChosen: boolean
  isDetecting: boolean
  error: string | null
  isModalOpen: boolean
  openLocationModal: () => void
  closeLocationModal: () => void
  detectCurrentLocation: (options?: DetectLocationOptions) => Promise<void>
  updateCoordinates: (nextCoords: GeoCoordinates) => Promise<void>
  /** The visitor agrees with the place on screen, even when it is the one we suggested. */
  confirmLocation: () => void
  selectAreaPreset: (presetId: string) => void
  setManualAddress: (customText: string, pincode?: string) => void
}

const DEFAULT_PRESET = POPULAR_CHENNAI_AREAS[0] // Anna Nagar West

const DEFAULT_ADDRESS: GeocodedAddress = {
  addressLine: DEFAULT_PRESET.area,
  city: "Chennai",
  state: "Tamil Nadu",
  pincode: DEFAULT_PRESET.pincode,
  displayName: `${DEFAULT_PRESET.name}, ${DEFAULT_PRESET.landmark}`,
  mapsUrl: `https://www.google.com/maps?q=${DEFAULT_PRESET.coords.latitude},${DEFAULT_PRESET.coords.longitude}`,
  coordinates: DEFAULT_PRESET.coords,
}

const DeliveryLocationContext = createContext<DeliveryLocationContextType | undefined>(undefined)

export function DeliveryLocationProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<GeocodedAddress>(DEFAULT_ADDRESS)
  const [coords, setCoords] = useState<GeoCoordinates>(DEFAULT_PRESET.coords)
  const [isDetecting, setIsDetecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isLocationChosen, setIsLocationChosen] = useState(false)
  const selectionGenRef = useRef(0)

  const hubMatch = useMemo(() => resolveNearestHub(coords), [coords])
  const distanceKm = hubMatch.distanceKm
  const isChennai = hubMatch.isChennaiMetro
  const deliveryName = isChennai ? "Buzz Delivery" : "Normal Delivery"
  const deliveryTime = deliveryTimeText(isChennai ? "buzz" : "normal")

  // Restore saved session location/address or public Chennai delivery zone preset on client mount
  useEffect(() => {
    const mountGen = selectionGenRef.current
    try {
      const savedAddr = getSavedAddress()
      if (savedAddr && savedAddr.coordinates && mountGen === selectionGenRef.current) {
        setAddress(savedAddr)
        setCoords(savedAddr.coordinates)
        setIsLocationChosen(true)
        return
      }

      const savedCoords = getSavedLocation()
      if (savedCoords && mountGen === selectionGenRef.current) {
        setCoords(savedCoords)
        setIsLocationChosen(true)
        const match = resolveNearestHub(savedCoords)
        setAddress({
          addressLine: `Near ${match.nearestHub.name}`,
          city: match.isChennaiMetro ? "Chennai" : "India",
          state: "Tamil Nadu",
          pincode: match.nearestHub.pincode,
          displayName: `${match.nearestHub.name}, Chennai`,
          mapsUrl: `https://www.google.com/maps?q=${savedCoords.latitude},${savedCoords.longitude}`,
          coordinates: savedCoords,
        })
        return
      }

      const savedPresetId = getSavedAreaPresetId()
      if (savedPresetId && mountGen === selectionGenRef.current) {
        const preset = POPULAR_CHENNAI_AREAS.find((p) => p.id === savedPresetId)
        if (preset) {
          setCoords(preset.coords)
          setIsLocationChosen(true)
          setAddress({
            addressLine: preset.area,
            city: "Chennai",
            state: "Tamil Nadu",
            pincode: preset.pincode,
            displayName: `${preset.name}, ${preset.landmark}`,
            mapsUrl: `https://www.google.com/maps?q=${preset.coords.latitude},${preset.coords.longitude}`,
            coordinates: preset.coords,
          })
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // GPS Detection Handler (Blinkit / Zepto "Use Current Location")
  const detectCurrentLocation = useCallback(async (options?: DetectLocationOptions) => {
    const gen = ++selectionGenRef.current
    setIsDetecting(true)
    setError(null)

    try {
      const liveCoords = await requestBrowserLocation()
      if (gen !== selectionGenRef.current) {
        // The browser's late answer was noted as the current place: put back the one chosen meanwhile.
        const chosen = getSavedAddress()
        if (chosen) saveLocationInMemory(chosen.coordinates)
        return
      }
      setCoords(liveCoords)
      setIsLocationChosen(true)

      // Reverse geocode to human-friendly street / area name
      const resolved = await reverseGeocodeCoords(liveCoords)
      if (gen !== selectionGenRef.current) return
      setAddress(resolved)
      saveAddress(resolved)
      if (options?.openModalOnSuccess) {
        setIsModalOpen(true)
      } else if (!options?.keepModalOpen) {
        setIsModalOpen(false)
      }
    } catch (err: any) {
      if (gen !== selectionGenRef.current) return
      console.warn("[DeliveryLocation] GPS error:", err)
      setError(err?.message || "Location permission denied. Please pick your area below.")
    } finally {
      if (gen === selectionGenRef.current) {
        setIsDetecting(false)
      }
    }
  }, [])

  // Manual map pin adjustment handler (preserves modal open so the visitor sees the updated pin)
  const updateCoordinates = useCallback(async (nextCoords: GeoCoordinates) => {
    const gen = ++selectionGenRef.current
    const pinCoords: GeoCoordinates = {
      latitude: nextCoords.latitude,
      longitude: nextCoords.longitude,
      accuracy: nextCoords.accuracy ?? 10,
    }
    setIsDetecting(false)
    setCoords(pinCoords)
    setIsLocationChosen(true)
    setError(null)
    saveLocationInMemory(pinCoords)
    const resolved = await reverseGeocodeCoords(pinCoords)
    if (gen !== selectionGenRef.current) return
    setAddress(resolved)
    saveAddress(resolved)
  }, [])

  const confirmLocation = useCallback(() => {
    // The pin has moved but its address is not here yet: keep the pin, and let the lookup save it.
    if (address.coordinates !== coords) {
      void updateCoordinates(coords)
      setIsModalOpen(false)
      return
    }
    // A GPS answer still on its way must not replace the place being confirmed.
    selectionGenRef.current += 1
    setIsDetecting(false)
    setIsLocationChosen(true)
    saveAddress(address)
    // A named area is remembered between visits; an exact pin never is.
    const area = POPULAR_CHENNAI_AREAS.find((p) => p.coords === address.coordinates)
    if (area) saveAreaPresetId(area.id)
    setIsModalOpen(false)
  }, [address, coords, updateCoordinates])

  // Preset Area Selector (e.g. Guindy, T. Nagar, Anna Nagar, OMR, etc.)
  const selectAreaPreset = useCallback((presetId: string) => {
    selectionGenRef.current += 1
    setIsDetecting(false)
    const preset = POPULAR_CHENNAI_AREAS.find((p) => p.id === presetId) || POPULAR_CHENNAI_AREAS[0]
    const newAddress: GeocodedAddress = {
      addressLine: preset.area,
      city: "Chennai",
      state: "Tamil Nadu",
      pincode: preset.pincode,
      displayName: `${preset.name}, ${preset.landmark}`,
      mapsUrl: `https://www.google.com/maps?q=${preset.coords.latitude},${preset.coords.longitude}`,
      coordinates: preset.coords,
    }
    setCoords(preset.coords)
    setIsLocationChosen(true)
    setAddress(newAddress)
    saveAddress(newAddress)
    saveAreaPresetId(preset.id)
    setError(null)
    setIsModalOpen(false)
  }, [])

  // Custom address / manual entry
  const setManualAddress = useCallback((customText: string, pincode?: string) => {
    selectionGenRef.current += 1
    setIsDetecting(false)
    // If pincode matches any Chennai hub or default
    const matchedHub = CHENNAI_HUBS.find((h) => h.pincode === pincode) || CHENNAI_HUBS[0]
    const newCoords = { latitude: matchedHub.latitude, longitude: matchedHub.longitude }
    const newAddress: GeocodedAddress = {
      addressLine: customText || matchedHub.name,
      city: "Chennai",
      state: "Tamil Nadu",
      pincode: pincode || matchedHub.pincode,
      displayName: `${customText}, Chennai`,
      mapsUrl: `https://www.google.com/maps?q=${newCoords.latitude},${newCoords.longitude}`,
      coordinates: newCoords,
    }
    setCoords(newCoords)
    setIsLocationChosen(true)
    setAddress(newAddress)
    saveAddress(newAddress)
    setIsModalOpen(false)
  }, [])

  return (
    <DeliveryLocationContext.Provider
      value={{
        address,
        coords,
        hubMatch,
        distanceKm,
        deliveryName,
        deliveryTime,
        isChennai,
        isLocationChosen,
        isDetecting,
        error,
        isModalOpen,
        openLocationModal: () => setIsModalOpen(true),
        closeLocationModal: () => setIsModalOpen(false),
        detectCurrentLocation,
        updateCoordinates,
        confirmLocation,
        selectAreaPreset,
        setManualAddress,
      }}
    >
      {children}
    </DeliveryLocationContext.Provider>
  )
}

export function useDeliveryLocation() {
  const context = useContext(DeliveryLocationContext)
  if (!context) {
    throw new Error("useDeliveryLocation must be used within a DeliveryLocationProvider")
  }
  return context
}

