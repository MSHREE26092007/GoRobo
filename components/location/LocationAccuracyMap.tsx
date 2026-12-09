"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
} from "lucide-react"
import {
  CHENNAI_HUBS,
  type GeoCoordinates,
  classifyAccuracy,
  getMetersPerPixel,
  getRecommendedZoomForAccuracy,
  latLngToWorldPixel,
  worldPixelToLatLng,
} from "@/lib/geolocation"

export interface LocationAccuracyMapProps {
  coords: GeoCoordinates
  addressLabel?: string
  nearestHubName?: string
  distanceKm?: number
  compact?: boolean
  className?: string
  onSelectCoordinates?: (coords: GeoCoordinates) => Promise<void> | void
}

const TILE_SIZE = 256
const MIN_ZOOM = 10
const MAX_ZOOM = 18

export function LocationAccuracyMap({
  coords,
  addressLabel,
  nearestHubName,
  distanceKm,
  compact = false,
  className = "",
  onSelectCoordinates,
}: LocationAccuracyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 420, height: compact ? 180 : 224 })
  const [zoom, setZoom] = useState(() => getRecommendedZoomForAccuracy(coords.accuracy))
  const [viewCenter, setViewCenter] = useState<{ latitude: number; longitude: number }>({
    latitude: coords.latitude,
    longitude: coords.longitude,
  })
  const [isApplyingPin, setIsApplyingPin] = useState(false)
  const [tileErrors, setTileErrors] = useState<number>(0)

  const dragStateRef = useRef<{
    active: boolean
    startX: number
    startY: number
    originLat: number
    originLng: number
  } | null>(null)

  // Re-center and auto-zoom whenever detected/selected coordinates change
  useEffect(() => {
    setViewCenter({ latitude: coords.latitude, longitude: coords.longitude })
    setZoom(getRecommendedZoomForAccuracy(coords.accuracy))
    setTileErrors(0)
  }, [coords.latitude, coords.longitude, coords.accuracy])

  // Track exact pixel dimensions of map viewport
  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === "undefined") return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const accuracyInfo = useMemo(() => classifyAccuracy(coords.accuracy), [coords.accuracy])

  const centerWorld = useMemo(
    () => latLngToWorldPixel(viewCenter.latitude, viewCenter.longitude, zoom),
    [viewCenter.latitude, viewCenter.longitude, zoom]
  )

  const pinWorld = useMemo(
    () => latLngToWorldPixel(coords.latitude, coords.longitude, zoom),
    [coords.latitude, coords.longitude, zoom]
  )

  const pinScreen = {
    x: size.width / 2 + (pinWorld.x - centerWorld.x),
    y: size.height / 2 + (pinWorld.y - centerWorld.y),
  }

  const metersPerPixel = useMemo(
    () => getMetersPerPixel(coords.latitude, zoom),
    [coords.latitude, zoom]
  )

  const accuracyRadiusPx = useMemo(() => {
    if (typeof coords.accuracy !== "number" || coords.accuracy <= 0) return 0
    return Math.max(12, coords.accuracy / metersPerPixel)
  }, [coords.accuracy, metersPerPixel])

  const hasPanned =
    Math.hypot(pinScreen.x - size.width / 2, pinScreen.y - size.height / 2) > 10

  // Compute visible OSM 256x256 tile grid around viewCenter
  const tiles = useMemo(() => {
    const halfW = size.width / 2
    const halfH = size.height / 2
    const minTileX = Math.floor((centerWorld.x - halfW) / TILE_SIZE)
    const maxTileX = Math.floor((centerWorld.x + halfW) / TILE_SIZE)
    const minTileY = Math.floor((centerWorld.y - halfH) / TILE_SIZE)
    const maxTileY = Math.floor((centerWorld.y + halfH) / TILE_SIZE)
    const maxIndex = Math.pow(2, zoom)

    const items: Array<{ key: string; url: string; left: number; top: number }> = []
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) continue
        const wrappedX = ((tx % maxIndex) + maxIndex) % maxIndex
        items.push({
          key: `${zoom}-${wrappedX}-${ty}-${tx}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          left: Math.round(halfW + tx * TILE_SIZE - centerWorld.x),
          top: Math.round(halfH + ty * TILE_SIZE - centerWorld.y),
        })
      }
    }
    return items
  }, [centerWorld.x, centerWorld.y, size.height, size.width, zoom])

  // Project nearby Chennai hubs onto viewport so customer sees hub proximity when zoomed
  const visibleHubs = useMemo(() => {
    return CHENNAI_HUBS.map((hub) => {
      const hw = latLngToWorldPixel(hub.latitude, hub.longitude, zoom)
      const sx = size.width / 2 + (hw.x - centerWorld.x)
      const sy = size.height / 2 + (hw.y - centerWorld.y)
      return { hub, x: sx, y: sy }
    }).filter(({ x, y }) => x >= -24 && x <= size.width + 24 && y >= -24 && y <= size.height + 24)
  }, [centerWorld.x, centerWorld.y, size.height, size.width, zoom])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("button, a")) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originLat: viewCenter.latitude,
      originLng: viewCenter.longitude,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || !drag.active) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    const originWorld = latLngToWorldPixel(drag.originLat, drag.originLng, zoom)
    const nextLatLng = worldPixelToLatLng(originWorld.x - dx, originWorld.y - dy, zoom)
    setViewCenter(nextLatLng)
  }

  const handlePointerUp = () => {
    dragStateRef.current = null
  }

  const handlePinCenterSpot = async () => {
    if (!onSelectCoordinates || isApplyingPin) return
    setIsApplyingPin(true)
    try {
      await onSelectCoordinates({
        latitude: viewCenter.latitude,
        longitude: viewCenter.longitude,
        accuracy: 10,
      })
    } finally {
      setIsApplyingPin(false)
    }
  }

  const tierStyles =
    accuracyInfo.level === "high"
      ? {
          badge:
            "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
          circle: "border-emerald-500/85 bg-emerald-500/20",
          pinBg: "bg-emerald-500 shadow-emerald-500/40",
        }
      : accuracyInfo.level === "medium"
      ? {
          badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
          circle: "border-sky-500/85 bg-sky-500/20",
          pinBg: "bg-sky-500 shadow-sky-500/40",
        }
      : accuracyInfo.level === "low"
      ? {
          badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
          circle: "border-amber-500/85 bg-amber-500/20",
          pinBg: "bg-amber-500 shadow-amber-500/40",
        }
      : {
          badge: "bg-secondary text-foreground border-border",
          circle: "border-emerald-500/60 bg-emerald-500/15",
          pinBg: "bg-emerald-500 shadow-emerald-500/35",
        }

  const externalMapsUrl = `https://www.google.com/maps?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`
  const scaleMetersLabel = `${Math.round(metersPerPixel * 64)}m`

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-emerald-500/25 bg-card shadow-sm ${className}`}
      data-testid="location-accuracy-map"
    >
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/40 px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {accuracyInfo.level === "low" ? (
            <AlertTriangle className="size-3.5 text-amber-500 shrink-0" aria-hidden="true" />
          ) : accuracyInfo.level === "preset" ? (
            <MapPin className="size-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
          )}
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono font-bold ${tierStyles.badge}`}
          >
            {accuracyInfo.label}
          </span>
          {nearestHubName && typeof distanceKm === "number" && (
            <span className="hidden sm:inline truncate text-[11px] font-mono text-muted-foreground">
              &bull; {distanceKm.toFixed(1)} km from {nearestHubName}
            </span>
          )}
        </div>

        <a
          href={externalMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
        >
          <span>Open Map</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>

      {/* Interactive Slippy Map Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="region"
        aria-label="Current location accuracy map"
        className={`relative w-full select-none overflow-hidden bg-slate-900 touch-none cursor-grab active:cursor-grabbing ${
          compact ? "h-44 sm:h-48" : "h-52 sm:h-60"
        }`}
      >
        {/* Subtle Coordinate Grid Fallback Backdrop (visible immediately before tiles paint) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(16,185,129,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.22) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />

        {/* OpenStreetMap Slippy Tiles */}
        <div className="absolute inset-0 pointer-events-none">
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              width={TILE_SIZE}
              height={TILE_SIZE}
              draggable={false}
              loading="eager"
              onError={() => setTileErrors((n) => n + 1)}
              className="absolute max-w-none select-none dark:brightness-[0.86] dark:contrast-[1.06]"
              style={{
                left: `${tile.left}px`,
                top: `${tile.top}px`,
                width: `${TILE_SIZE}px`,
                height: `${TILE_SIZE}px`,
              }}
            />
          ))}
        </div>

        {/* Nearby Dark Store Hubs (visible when inside viewport) */}
        {visibleHubs.map(({ hub, x, y }) => (
          <div
            key={hub.id}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
            style={{ left: `${x}px`, top: `${y}px` }}
          >
            <div className="rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-mono font-bold text-amber-300 border border-amber-400/50 shadow">
              ⚡ {hub.name.split(" ")[0]}
            </div>
            <span className="mt-0.5 size-2.5 rounded-full bg-amber-400 border border-slate-950 shadow" />
          </div>
        ))}

        {/* True-Scale Metric Accuracy Radius Circle */}
        {accuracyRadiusPx > 0 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed transition-all duration-300 ${tierStyles.circle}`}
            style={{
              left: `${pinScreen.x}px`,
              top: `${pinScreen.y}px`,
              width: `${accuracyRadiusPx * 2}px`,
              height: `${accuracyRadiusPx * 2}px`,
            }}
          >
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-mono font-bold text-white border border-white/15 shadow">
              ±{Math.round(coords.accuracy || 0)} m radius
            </span>
          </div>
        )}

        {/* Current Location Pin */}
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
          style={{ left: `${pinScreen.x}px`, top: `${pinScreen.y}px` }}
        >
          <span
            className={`relative flex size-7 items-center justify-center rounded-full text-white shadow-lg ring-2 ring-white ${tierStyles.pinBg}`}
          >
            <MapPin className="size-3.5" aria-hidden="true" />
            <span className="absolute -inset-1 rounded-full animate-ping bg-current opacity-25" />
          </span>
        </div>

        {/* Center Crosshair + "Set Pin Here" action when panned away */}
        {hasPanned && onSelectCoordinates && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Crosshair className="size-6 text-rose-500 drop-shadow" aria-hidden="true" />
          </div>
        )}

        {hasPanned && onSelectCoordinates && (
          <div className="absolute top-2.5 left-2.5 z-10">
            <button
              type="button"
              disabled={isApplyingPin}
              onClick={handlePinCenterSpot}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <MapPin className="size-3" aria-hidden="true" />
              <span>{isApplyingPin ? "Updating Pin..." : "Set Pin Here"}</span>
            </button>
          </div>
        )}

        {/* Map Zoom & Recenter Controls */}
        <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1">
          <button
            type="button"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
            disabled={zoom >= MAX_ZOOM}
            className="flex size-7 items-center justify-center rounded-lg border border-border/80 bg-background/90 text-foreground shadow hover:bg-background disabled:opacity-40 cursor-pointer"
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            disabled={zoom <= MIN_ZOOM}
            className="flex size-7 items-center justify-center rounded-lg border border-border/80 bg-background/90 text-foreground shadow hover:bg-background disabled:opacity-40 cursor-pointer"
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Recenter map to current location"
            onClick={() => {
              setViewCenter({ latitude: coords.latitude, longitude: coords.longitude })
              setZoom(getRecommendedZoomForAccuracy(coords.accuracy))
            }}
            className="flex size-7 items-center justify-center rounded-lg border border-border/80 bg-background/90 text-emerald-600 dark:text-emerald-400 shadow hover:bg-background cursor-pointer"
          >
            <LocateFixed className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom Overlay: Scale Bar + Coordinates + Attribution */}
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
          <div className="flex flex-col gap-0.5 rounded-lg bg-slate-950/80 px-2 py-1 text-[10px] font-mono text-white/90 backdrop-blur-sm border border-white/10">
            <span className="truncate max-w-[200px]">
              {coords.latitude.toFixed(5)}°, {coords.longitude.toFixed(5)}°
            </span>
            <div className="flex items-center gap-1.5 text-[9px] text-white/70">
              <span className="inline-block h-1.5 w-16 border-b border-x border-white/70" />
              <span>{scaleMetersLabel}</span>
            </div>
          </div>

          <span className="rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[9px] text-white/75 backdrop-blur-sm">
            {tileErrors > 3 ? "Grid view (offline tiles)" : "© OpenStreetMap"}
          </span>
        </div>
      </div>

      {/* Accuracy Summary Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-background/95 px-3 py-2 text-[11px] text-muted-foreground">
        <span className="truncate">
          {addressLabel ? `${addressLabel} — ${accuracyInfo.summary}` : accuracyInfo.summary}
        </span>
        <span className="font-mono text-[10px] text-foreground/70 shrink-0">
          z{zoom}
        </span>
      </div>
    </div>
  )
}
