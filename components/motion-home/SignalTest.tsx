"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Pause, Play, Radio } from "lucide-react";
import { useReducedMotion, useSceneTier } from "@/components/3d/scene-tier";
import { TALL, useDeviceAllowsVideo, useTall } from "@/components/3d/video-support";
import { FAR, NEAR, VIEWS, WAVE_SPEED } from "@/lib/distance-bench";
import { echoMs, reaction } from "@/lib/kit-wires";
import type { SimulationMode } from "@/lib/project-simulator";
import { createBench } from "./bench-engine";
import styles from "./signal.module.css";

const START: Partial<Record<SimulationMode, number>> = { garden: 26, drone: 62, lock: 80 };
const LABEL: Partial<Record<SimulationMode, string>> = {
  rover: "Distance to the box",
  radar: "Distance to the box",
  drone: "Throttle",
  garden: "Soil moisture",
  lock: "Card at the reader",
};
/** Below these readings a project does something else. See reaction(). */
const LIMITS: Partial<Record<SimulationMode, readonly { at: number; text: string }[]>> = {
  rover: [{ at: 25, text: "Turns" }, { at: 50, text: "Slows" }],
  radar: [{ at: 45, text: "Buzzer" }],
  garden: [{ at: 35, text: "Pump on" }],
};
const along = (value: number) => (value - NEAR) / (FAR - NEAR);
/** Height of the sensor above the bench in the two pictures. */
const HEIGHT = { rover: 12.4, radar: 4.85 };
const SLOWER = Math.round(34300 / WAVE_SPEED / 10) * 10;
/** Milliseconds between two signals of a project without a distance to measure. */
const EVERY = 3400;

/** Whether movement suits this visitor and this device. */
export function useMovement() {
  const reduced = useReducedMotion();
  const tier = useSceneTier();
  const strong = useDeviceAllowsVideo();
  return !reduced && tier !== "off" && tier !== "pending" && strong;
}

/**
 * Tries a project's sensor. With a distance sensor the reading comes from a picture of
 * the bench, where sound runs to a box and back; every echo then sends a signal through
 * the wires below. All of it is a simulation and says so.
 */
export function SignalTest({ mode, thrustToWeight, area, onSignal }: {
  mode: SimulationMode;
  thrustToWeight: number;
  /** The whole simulator block: the demonstration runs while any of it is on screen. */
  area: RefObject<HTMLElement | null>;
  onSignal: () => void;
}) {
  const device = mode === "rover" || mode === "radar" ? mode : null;
  const [value, setValue] = useState(START[mode] ?? 32);
  const [playing, setPlaying] = useState(true);
  const [touring, setTouring] = useState(true);
  const [active, setActive] = useState(false);
  const moves = useMovement();
  const tall = useTall();
  const canvas = useRef<HTMLCanvasElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const engine = useRef<ReturnType<typeof createBench> | null>(null);
  const signal = useRef(onSignal);
  const first = useRef(value);
  const dragging = useRef(false);
  useEffect(() => { signal.current = onSignal; }, [onSignal]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setActive(entries[entries.length - 1].isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [area]);

  useEffect(() => { first.current = value; }, [value]);
  useEffect(() => {
    if (!device || !canvas.current || !tag.current) return;
    const shape = tall ? "tall" : "wide";
    const bench = createBench(canvas.current, tag.current, {
      view: VIEWS[shape],
      height: HEIGHT[device],
      sheet: `/images/bench/${shape}-box.webp`,
      front: tall ? `/images/bench/tall-${device}-front.webp` : null,
      limits: LIMITS[device]!.map((l) => l.at),
      still: !moves,
      start: first.current,
      onMove: (cm) => setValue(Math.round(cm)),
      onEcho: () => signal.current(),
    });
    engine.current = bench;
    return () => { engine.current = null; bench.stop(); };
  }, [device, tall, moves]);
  useEffect(() => {
    engine.current?.set({ active: active && moves, playing: playing && moves, touring });
  }, [active, playing, touring, device, tall, moves]);

  // Projects without a distance to measure send their reading at regular times.
  useEffect(() => {
    if (device || !moves || !active || !playing) return;
    const timer = setInterval(() => { if (!document.hidden) signal.current(); }, EVERY);
    return () => clearInterval(timer);
  }, [device, moves, active, playing]);

  const choose = (next: number) => {
    setTouring(false);
    setValue(next);
    engine.current?.move(next);
  };
  const send = () => (engine.current ? engine.current.ping() : signal.current());
  const grab = (e: React.PointerEvent) => {
    if (!engine.current) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const mouse = e.pointerType === "mouse";
    const at = engine.current.grab(e.clientX, e.clientY, mouse);
    if (mouse) choose(at); // A finger may only want to scroll the page.
  };
  const drag = (e: React.PointerEvent) => {
    if (!dragging.current || !engine.current) return;
    const at = engine.current.drag(e.clientX, e.clientY);
    if (at !== value) choose(at);
  };

  const limits = LIMITS[mode];
  const reached = limits?.find((l) => value < l.at);
  const shown = reaction(mode, value, thrustToWeight);
  const reading = device ? `${value} cm` : mode === "lock" ? (value >= 50 ? "Card held" : "No card") : `${value}%`;

  return (
    <div className={styles.test}>
      {device && (
        <div className={styles.bench}>
          <picture>
            <source media={TALL} srcSet={`/images/bench/tall-${device}.webp`} width={900} height={720} />
            <img
              src={`/images/bench/wide-${device}.webp`}
              alt={device === "rover" ? "A rover with an ultrasonic sensor on a workbench, facing a cardboard box along a metre rule" : "An ultrasonic sensor on a servo on a workbench, facing a cardboard box along a metre rule"}
              width={1600}
              height={500}
              loading="lazy"
              decoding="async"
            />
          </picture>
          <canvas
            ref={canvas}
            aria-hidden="true"
            onPointerDown={grab}
            onPointerMove={drag}
            onPointerUp={() => { dragging.current = false; }}
            onPointerCancel={() => { dragging.current = false; }}
          />
          <span ref={tag} className={styles.tag} data-alert={shown.alert || undefined} aria-hidden="true">{value} cm</span>
        </div>
      )}
      <div className={styles.controls}>
        <label className={styles.slider}>
          <span>{LABEL[mode] ?? "Sensor"} <strong>{reading}</strong></span>
          <input
            type="range"
            min={NEAR}
            max={FAR}
            value={value}
            aria-valuetext={reading}
            style={{ "--at": `${along(value) * 100}%` } as React.CSSProperties}
            onChange={(e) => choose(Number(e.target.value))}
          />
          {limits && (
            <span className={styles.limits} aria-hidden="true">
              {limits.map((l) => <i key={l.at} style={{ "--at": along(l.at) } as React.CSSProperties} data-on={l === reached || undefined}>{l.text}</i>)}
            </span>
          )}
        </label>
        <p className={styles.reaction} data-alert={shown.alert || undefined}>
          <strong>{shown.text}</strong>
          <small>
            {device
              ? `Sound there and back: ${echoMs(value).toFixed(2)} ms${moves ? `, shown about ${SLOWER} times slower` : ""}.`
              : "Move the slider to try another reading."}
            {mode === "rover" && ` Motor power ${shown.power}%.`}
          </small>
        </p>
        {moves && (
          <div className={styles.buttons}>
            <button type="button" className={styles.send} onClick={send}><Radio className="size-4" aria-hidden="true" /> Send a signal</button>
            <button type="button" className={styles.pause} aria-label={playing ? "Pause the simulation" : "Play the simulation"} onClick={() => { if (!playing) setTouring(true); setPlaying(!playing); }}>
              {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
