"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";
import { harness, strandGap, type Cable, type Card } from "@/lib/harness";
import { signalSteps, type KitWire, type StageKey } from "@/lib/kit-wires";
import styles from "./signal.module.css";

export type WiresHandle = { run: () => void };

/** Rubber: dark strands in slightly different greys, and a red and a black one for the supply. */
const RUBBER = ["#46515f", "#39424e", "#525d6b", "#414b58", "#4b5665", "#363f4a"];
const SUPPLY = ["#7d2622", "#23272d"];
const SHINE = ["#8d9aab", "#77838f", "#9aa6b6", "#84909f", "#909dad", "#737e8a"];

/** Free space for the cables: below a row of cards, or beside a stack of them. */
const BELOW = 104;
const BESIDE = 38;

/** Moves a light along the cable. Everything is worked out beforehand, so the browser moves it without the page's help. */
function travel(light: HTMLElement, path: SVGPathElement, duration: number, delay: number) {
  const length = path.getTotalLength();
  const steps = 28;
  let turn = 0;
  let before: number | null = null;
  const frames: Keyframe[] = Array.from({ length: steps + 1 }, (_, i) => {
    const p = path.getPointAtLength((length * i) / steps);
    const a = path.getPointAtLength(Math.max(0, (length * i) / steps - 1));
    const b = path.getPointAtLength(Math.min(length, (length * i) / steps + 1));
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    if (before !== null) turn += ((angle - before + 540) % 360) - 180;
    else turn = angle;
    before = angle;
    return { transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg)`, opacity: i === 0 || i === steps ? 0 : 1 };
  });
  return light.animate(frames, { duration, delay, easing: "cubic-bezier(0.4, 0, 0.3, 1)", fill: "none" });
}

/** The cables between the part cards of a kit, joined as in the simulator's pin list. Put it inside the box that holds the cards. */
export function KitWires({ box, wires, handle }: { box: RefObject<HTMLElement | null>; wires: readonly KitWire[]; handle: Ref<WiresHandle> }) {
  const [cables, setCables] = useState<Cable[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const cards: Card[] = [...el.querySelectorAll<HTMLElement>("[data-stage]")].map((c) => ({
        key: c.dataset.stage as StageKey, x: c.offsetLeft, y: c.offsetTop, width: c.offsetWidth, height: c.offsetHeight,
      }));
      setCables(harness(cards, wires, cards.length > 1 && cards[1].x > cards[0].x ? BELOW : BESIDE));
    };
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    for (const c of el.querySelectorAll("[data-stage]")) sizes.observe(c);
    return () => sizes.disconnect();
  }, [box, wires]);

  const stop = () => { running.current.forEach((a) => a.cancel()); running.current = []; };
  useEffect(() => stop, [cables]);

  useImperativeHandle(handle, () => ({
    run() {
      const el = root.current;
      if (!el || !box.current) return;
      stop();
      let delay = 0;
      for (const step of signalSteps(cables.map((c) => c.wire))) {
        let longest = 0;
        for (const wire of step) {
          const i = cables.findIndex((c) => c.wire === wire);
          const path = el.querySelector<SVGPathElement>(`[data-middle="${i}"]`);
          const light = el.querySelector<HTMLElement>(`[data-light="${i}"]`);
          if (!path || !light) continue;
          const duration = Math.min(620, Math.max(360, path.getTotalLength() * 1.5));
          longest = Math.max(longest, duration);
          running.current.push(travel(light, path, duration, delay));
          const card = box.current.querySelector<HTMLElement>(`[data-stage="${wire.to}"] [data-glow]`);
          if (card) running.current.push(card.animate([{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 0 }], { duration: 900, delay: delay + duration * 0.86, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }));
        }
        delay += longest * 0.92;
      }
    },
  }), [cables, box]);

  return (
    <div ref={root} className={styles.wires} aria-hidden="true">
      <svg>
        {cables.map(({ wire, strands, middle, start, end, across }, i) => (
          <g key={`${wire.from}-${wire.to}`}>
            {strands.map((s, n) => <path key={`shade-${n}`} d={s.path} transform={across ? "translate(0 5)" : "translate(2 4)"} stroke="#000" strokeOpacity={0.3} strokeWidth={5} />)}
            {strands.map((s, n) => {
              const colour = wire.power ? SUPPLY[n % SUPPLY.length] : RUBBER[n % RUBBER.length];
              const wide = strandGap(across);
              return (
                <g key={n}>
                  <path d={s.path} stroke="#11151a" strokeWidth={wide + 0.5} />
                  <path d={s.path} stroke={colour} strokeWidth={wide - 0.3} />
                  <path d={s.path} transform={across ? "translate(0 -0.45)" : "translate(-0.35 -0.2)"} stroke={wire.power ? (n % 2 ? "#5b636e" : "#d0675f") : SHINE[n % SHINE.length]} strokeOpacity={0.75} strokeWidth={wide * 0.28} />
                </g>
              );
            })}
            {[start, end].map((p, n) => {
              const long = strands.length * strandGap(across) + 5;
              return across ? (
                <g key={n} transform={`translate(${p.x - long / 2} ${p.y - 1})`}>
                  <rect width={long} height={13} rx={1.6} fill="#14171b" stroke="#2d333b" strokeWidth={0.7} />
                  <rect x={1.2} y={1.4} width={long - 2.4} height={2.2} rx={1} fill="#4a535e" fillOpacity={0.6} />
                </g>
              ) : (
                <g key={n} transform={`translate(${p.x - 10} ${p.y - long / 2})`}>
                  <rect width={11} height={long} rx={1.6} fill="#14171b" stroke="#2d333b" strokeWidth={0.7} />
                  <rect x={1.2} y={1.2} width={8} height={1.6} rx={0.8} fill="#4a535e" fillOpacity={0.6} />
                </g>
              );
            })}
            <path data-middle={i} d={middle.path} stroke="none" />
          </g>
        ))}
      </svg>
      {cables.map(({ wire, strands }, i) => (
        <span key={`${wire.from}-${wire.to}`} data-light={i} className={styles.light} style={{ "--wide": `${strands.length * 2.6 + 8}px` } as React.CSSProperties} />
      ))}
    </div>
  );
}
