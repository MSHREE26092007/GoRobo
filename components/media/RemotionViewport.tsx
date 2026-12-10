"use client"

import React, { useEffect } from "react"
import { Player, type CallbackListener, type PlayerRef } from "@remotion/player"
import {
  HardwareMotionComposition,
  type HardwareMotionCompositionProps,
} from "./HardwareMotionComposition"

interface RemotionViewportProps {
  playerRef: React.RefObject<PlayerRef | null>
  compositionProps: HardwareMotionCompositionProps
  durationInFrames: number
  fps: number
  onFrameUpdate: (frame: number) => void
  onPlayingChange: (playing: boolean) => void
}

export function RemotionViewport({
  playerRef,
  compositionProps,
  durationInFrames,
  fps,
  onFrameUpdate,
  onPlayingChange,
}: RemotionViewportProps) {
  useEffect(() => {
    const player = playerRef.current
    if (!player) return

    const handleFrame: CallbackListener<"frameupdate"> = (event) => {
      onFrameUpdate(event.detail.frame)
    }
    const handlePlay: CallbackListener<"play"> = () => onPlayingChange(true)
    const handlePause: CallbackListener<"pause"> = () => onPlayingChange(false)

    player.addEventListener("frameupdate", handleFrame)
    player.addEventListener("play", handlePlay)
    player.addEventListener("pause", handlePause)

    return () => {
      player.removeEventListener("frameupdate", handleFrame)
      player.removeEventListener("play", handlePlay)
      player.removeEventListener("pause", handlePause)
    }
  }, [playerRef, onFrameUpdate, onPlayingChange])

  return (
    <Player
      ref={playerRef}
      component={HardwareMotionComposition}
      inputProps={compositionProps}
      durationInFrames={durationInFrames}
      compositionWidth={1280}
      compositionHeight={720}
      fps={fps}
      loop
      autoPlay
      clickToPlay
      spaceKeyToPlayOrPause
      controls={false}
      acknowledgeRemotionLicense
      style={{ width: "100%", height: "100%" }}
    />
  )
}
