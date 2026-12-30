"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import dynamic from "next/dynamic"
import { AnimatePresence, motion } from "framer-motion"
import type { PlayerRef } from "@remotion/player"
import {
  Film,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react"
import type { HardwareMotionCompositionProps } from "./HardwareMotionComposition"
import {
  resolveMotionScene,
  type MotionSceneType,
  type ProductMotionPayload,
} from "@/lib/hardware-motion"

const RemotionViewport = dynamic(
  () => import("./RemotionViewport").then((mod) => mod.RemotionViewport),
  {
    ssr: false,
    loading: () => (
      <div className="flex size-full items-center justify-center bg-[#04070e] text-xs font-mono text-emerald-400">
        Loading 3D Motion Studio...
      </div>
    ),
  }
)

const COMPOSITION_FPS = 30
const TOTAL_FRAMES = 12 * COMPOSITION_FPS

interface VideoMotionModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  subtitle?: string
  posterSrc: string
  videoSrc?: string
  motionScene?: MotionSceneType
  productMedia?: ProductMotionPayload
  tags?: string[]
  description?: string
}

export function VideoMotionModal({
  isOpen,
  onClose,
  title,
  subtitle,
  posterSrc,
  videoSrc,
  motionScene,
  productMedia,
  tags = ["Hardware CAD", "Telemetry", "Go RoBo Studio"],
  description,
}: VideoMotionModalProps) {
  const [isPlaying, setIsPlaying] = useState(true)
  const [currentFrame, setCurrentFrame] = useState(0)
  const playerRef = useRef<PlayerRef | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = setTimeout(() => {
      closeButtonRef.current?.focus()
    }, 0)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      clearTimeout(focusTimer)
      window.removeEventListener("keydown", onKeyDown)
      previousFocusRef.current?.focus?.()
    }
  }, [isOpen, onClose])

  const scene = useMemo(
    () => resolveMotionScene(motionScene, videoSrc, Boolean(productMedia)),
    [motionScene, videoSrc, productMedia]
  )

  const compositionProps: HardwareMotionCompositionProps = useMemo(
    () => ({
      scene,
      title,
      subtitle,
      posterSrc,
      description,
      tags,
      productMedia,
    }),
    [scene, title, subtitle, posterSrc, description, tags, productMedia]
  )

  const togglePlay = () => {
    const player = playerRef.current
    if (!player) return
    if (isPlaying) {
      player.pause()
      setIsPlaying(false)
    } else {
      player.play()
      setIsPlaying(true)
    }
  }

  const handleReplay = () => {
    const player = playerRef.current
    if (!player) return
    player.seekTo(0)
    player.play()
    setCurrentFrame(0)
    setIsPlaying(true)
  }

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const player = playerRef.current
    if (!player) return
    const rect = e.currentTarget.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const pct = Math.max(0, Math.min(1, clickX / rect.width))
    const targetFrame = Math.round(pct * (TOTAL_FRAMES - 1))
    player.seekTo(targetFrame)
    setCurrentFrame(targetFrame)
  }

  const toggleFullScreen = () => {
    if (!containerRef.current) return
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {})
    } else {
      document.exitFullscreen().catch(() => {})
    }
  }

  if (!isOpen || typeof document === "undefined") return null

  const progress = (currentFrame / (TOTAL_FRAMES - 1)) * 100
  const elapsedSec = (currentFrame / COMPOSITION_FPS).toFixed(1)
  const totalSec = (TOTAL_FRAMES / COMPOSITION_FPS).toFixed(1)

  return createPortal(
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      >
        <motion.div
          ref={dialogRef}
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-emerald-500/30 bg-zinc-950 p-5 sm:p-6 shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3.5 border-b border-zinc-800">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  <Film className="size-3" />
                  {productMedia ? "Product Motion Studio" : "Hardware CAD Motion"}
                </span>
                {subtitle && (
                  <span className="text-xs text-zinc-400 font-mono hidden sm:inline truncate">
                    {subtitle}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-xl font-bold text-white mt-1 truncate">{title}</h3>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close motion viewport"
              className="rounded-full bg-zinc-900 border border-zinc-800 p-2 text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Remotion Hardware Showcase Viewport */}
          <div
            ref={containerRef}
            className="relative aspect-video w-full my-4 overflow-hidden rounded-2xl bg-[#04070e] border border-zinc-800 flex items-center justify-center group select-none"
          >
            <RemotionViewport
              key={`${scene}-${productMedia?.id ?? "studio"}`}
              playerRef={playerRef}
              compositionProps={compositionProps}
              durationInFrames={TOTAL_FRAMES}
              fps={COMPOSITION_FPS}
              onFrameUpdate={setCurrentFrame}
              onPlayingChange={setIsPlaying}
            />

            {/* Top-left Live Studio Status Pill */}
            <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-xl bg-black/70 px-3 py-1.5 backdrop-blur-md border border-white/10 text-xs text-emerald-400 font-mono opacity-90 transition-opacity">
              <Sparkles className="size-3 text-emerald-400" />
              <span>
                {productMedia ? "Verified SKU Preview" : "Go RoBo Interactive Studio"}
              </span>
            </div>

            {/* Hover Play/Pause Center Control */}
            <button
              type="button"
              onClick={togglePlay}
              className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              aria-label={isPlaying ? "Pause motion preview" : "Play motion preview"}
            >
              <div className="rounded-full bg-emerald-500/90 text-black p-4 shadow-xl hover:scale-110 transition-transform">
                {isPlaying ? (
                  <Pause className="size-6 fill-black" />
                ) : (
                  <Play className="size-6 fill-black" />
                )}
              </div>
            </button>

            {/* Bottom Scrubber & Playback Controls */}
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-3 pt-6 flex flex-col gap-2 opacity-95 transition-opacity">
              <div
                onClick={handleSeek}
                className="h-1.5 w-full bg-white/20 rounded-full cursor-pointer relative overflow-hidden hover:h-2 transition-all"
              >
                <div
                  style={{ width: `${progress}%` }}
                  className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 rounded-full"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="hover:text-emerald-400 transition-colors cursor-pointer flex items-center gap-1 font-mono text-[11px]"
                  >
                    {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    <span>{isPlaying ? "PAUSE" : "PLAY"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReplay}
                    className="hover:text-emerald-400 transition-colors cursor-pointer flex items-center gap-1 font-mono text-[11px]"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>REPLAY</span>
                  </button>

                  <span className="font-mono text-[10px] text-zinc-300">
                    {elapsedSec}s / {totalSec}s
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-zinc-400 bg-zinc-900/80 px-2 py-0.5 rounded border border-zinc-800">
                    1080p · Studio Live
                  </span>
                  <button
                    type="button"
                    onClick={toggleFullScreen}
                    className="hover:text-emerald-400 transition-colors cursor-pointer p-1"
                    aria-label="Toggle Fullscreen"
                  >
                    <Maximize2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Description & Tags */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
            <p className="text-xs text-zinc-300 max-w-xl leading-relaxed">
              {description ||
                "High-precision hardware preview verified for robotics prototyping, collegiate competitions, and Chennai hyperlocal dispatch."}
            </p>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              {tags.map((t) => (
                <span
                  key={t}
                  className="rounded-lg bg-zinc-900 border border-zinc-800 px-2 py-1 text-[10px] font-mono text-zinc-400"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  )
}
