"use client"

import { useCallback, useEffect, useMemo, useRef } from "react"
import { useGLTF } from "@react-three/drei"
import { useFrame, useLoader, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { MISSIONS, modelUrl, posterUrl, type Mission, type ModelId } from "@/lib/homepage-experience"
import { LineMission } from "./MissionLine"
import { WarehouseMission } from "./MissionWarehouse"
import { SolarMission, TerrainMission } from "./MissionsOutdoor"
import { surfaceUrl, type Place } from "./Environment"
import { damp, motionStep, step } from "./Model"
import { pointer, Stage, useStage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

export type MissionId = Mission["id"]
type V3 = [number, number, number]

type Setting = {
  place: Place
  placeTurn: number
  keyLight: V3
  light: { place: number; key: number; rim: number; keyColor?: string }
  fog: [number, number, string]
}

/** Each mission has its own location: the light, haze and sun direction match its backdrop photo. */
const SETTINGS: Record<MissionId, Setting> = {
  line: { place: "indoor", placeTurn: 0.6, keyLight: [4, 9, 6], light: { place: 1.15, key: 2.3, rim: 1.1 }, fog: [16, 46, "#1b2430"] },
  warehouse: { place: "indoor", placeTurn: 0, keyLight: [2.5, 12, 5], light: { place: 1.1, key: 1.9, rim: 0.8 }, fog: [14, 48, "#202a36"] },
  terrain: { place: "dawn", placeTurn: 2.09, keyLight: [-6, 5.5, 4], light: { place: 0.95, key: 3.4, rim: 0.7, keyColor: "#ffe0c2" }, fog: [30, 120, "#8f7fa0"] },
  solar: { place: "field", placeTurn: 3.05, keyLight: [-9, 6, -7.5], light: { place: 1.5, key: 4.2, rim: 0.2, keyColor: "#ffd49a" }, fog: [40, 150, "#d8c9a8"] },
}

/** Camera path of a mission: a slow move plus a little pointer parallax. */
export type Shot = (t: number, wide: boolean) => { from: V3; to: V3 }

export function Camera({ shot }: { shot: Shot }) {
  const { camera, size } = useThree()
  const { reducedMotion } = useStage()
  const t = useRef(0)
  const lean = useRef({ x: 0, y: 0 })
  const look = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, delta) => {
    const dt = step(delta)
    if (!reducedMotion) t.current += motionStep(delta)
    const { from, to } = shot(t.current, size.width / size.height > 1.05)
    lean.current.x = damp(lean.current.x, pointer.x, 4, dt)
    lean.current.y = damp(lean.current.y, pointer.y, 4, dt)
    camera.position.set(from[0] + lean.current.x * 0.35, Math.max(0.35, from[1] + lean.current.y * 0.18), from[2])
    camera.lookAt(look.set(...to))
  }, -1.5)
  return null
}

function Haze({ near, far, color }: { near: number; far: number; color: string }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    scene.fog = new THREE.Fog(color, near, far)
    return () => { scene.fog = null }
  }, [scene, near, far, color])
  return null
}

/** What each mission needs, so the next one is ready before the change. */
const NEEDS: Record<MissionId, { models: ModelId[]; images: string[] }> = {
  line: { models: ["factory", "robot-arm", "esp32", "ultrasonic", "drone"], images: ["light-indoor", "backdrop-indoor", "concrete", "concrete-n"] },
  warehouse: { models: ["factory", "rover", "drone"], images: ["light-indoor", "backdrop-indoor", "concrete", "concrete-n"] },
  terrain: { models: ["rover", "outdoor"], images: ["light-dawn", "backdrop-dawn", "soil", "soil-n"] },
  solar: { models: ["outdoor", "drone", "rover"], images: ["light-field", "backdrop-field", "grass", "soil-n"] },
}

function preload(id: MissionId) {
  new Image().src = posterUrl(`mission-${id}`)
  NEEDS[id].models.forEach((m) => useGLTF.preload(modelUrl(m), false, false))
  NEEDS[id].images.forEach((n) => useLoader.preload(THREE.TextureLoader, surfaceUrl(n)))
}

const SCENES = { line: LineMission, warehouse: WarehouseMission, terrain: TerrainMission, solar: SolarMission }

export default function MissionsScene({ mission, ...props }: SceneProps & { mission: MissionId }) {
  const s = SETTINGS[mission]
  const Scene = SCENES[mission]
  const { onReady } = props
  const ready = useCallback(() => {
    onReady()
    preload(MISSIONS[(MISSIONS.findIndex((m) => m.id === mission) + 1) % MISSIONS.length].id)
  }, [onReady, mission])
  return (
    <Stage {...props} sceneKey={mission} onReady={ready} camera={{ position: [0, 3, 9], fov: 38 }} shadowSize={8} keyLight={s.keyLight} place={s.place} placeTurn={s.placeTurn} light={s.light}>
      <Haze near={s.fog[0]} far={s.fog[1]} color={s.fog[2]} />
      <Scene key={mission} />
    </Stage>
  )
}
