import { useEffect, useRef, useState } from "react"
import {
  CPU,
  avrInstruction,
  AVRADC,
  adcConfig,
  AVRTimer,
  timer0Config,
  timer1Config,
  timer2Config,
  AVRIOPort,
  portBConfig,
  portCConfig,
  portDConfig,
  PinState,
  AVRUSART,
  usart0Config,
} from "avr8js"
import { readHex } from "./flash"
import { download } from "./download"

function simulator(hex: string) {
  const firmware = readHex(hex)
  const cpu = new CPU(new Uint16Array(16384), 2048)
  cpu.progBytes.set(firmware)
  const b = new AVRIOPort(cpu, portBConfig)
  new AVRIOPort(cpu, portCConfig)
  const d = new AVRIOPort(cpu, portDConfig)
  d.setPin(2, true)
  const adc = new AVRADC(cpu, adcConfig)
  for (const config of [timer0Config, timer1Config, timer2Config]) new AVRTimer(cpu, config)
  const uart = new AVRUSART(cpu, usart0Config, 16000000)
  let output = ""
  uart.onByteTransmit = (byte) => {
    output = (output + String.fromCharCode(byte)).slice(-4000)
  }
  const led = () => b.pinState(5) === PinState.High
  function snapshot() {
    return {
      pc: "0x" + cpu.pc.toString(16).padStart(4, "0"),
      cycles: cpu.cycles,
      stack: cpu.SP,
      led: led(),
      output,
      registers: Array.from(cpu.data.subarray(0, 32)),
    }
  }
  function advance(step: boolean, breakOnLed: boolean) {
    const start = led()
    const target = cpu.cycles + 200000
    const deadline = performance.now() + 9
    let count = 0
    do {
      if (cpu.pc * 2 >= firmware.length) throw Error("Execution left the sketch. Reset to try again.")
      avrInstruction(cpu)
      cpu.tick()
      if (breakOnLed && start !== led()) return "Paused on D13 change"
      if (step) return "Stepped one AVR instruction"
      if (++count % 512 === 0 && performance.now() >= deadline) break
    } while (cpu.cycles < target)
    return ""
  }
  return { snapshot, advance, d, adc }
}
const action =
  "rounded-lg border border-white/20 px-3 py-2 font-semibold hover:bg-white/10 disabled:opacity-40"
export default function UnoDebugger({ hex }: { hex: string }) {
  const machine = useRef<ReturnType<typeof simulator> | null>(null)
  const [state, setState] = useState<ReturnType<ReturnType<typeof simulator>["snapshot"]> | null>(null)
  const [why, setWhy] = useState("Paused")
  const [running, setRunning] = useState(false)
  const [breakOnLed, setBreakOnLed] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [analog, setAnalog] = useState(0)
  const [reset, setReset] = useState(0)
  useEffect(() => {
    try {
      const sim = simulator(hex)
      machine.current = sim
      setState(sim.snapshot())
      setWhy("Paused")
    } catch {
      setState(null)
      setWhy("This build could not be simulated. Compile again.")
    }
    return () => {
      machine.current = null
    }
  }, [hex, reset])
  useEffect(() => {
    const sim = machine.current
    if (!sim) return
    sim.d.setPin(2, !pressed)
    sim.adc.channelValues[0] = analog
  }, [hex, reset, analog, pressed])
  function advance(step: boolean, watch: boolean) {
    const sim = machine.current
    if (!sim) return false
    try {
      const stop = sim.advance(step, watch)
      setState(sim.snapshot())
      if (!stop) return true
      setWhy(stop)
    } catch {
      setWhy("Simulation stopped. Check the sketch or reset.")
    }
    setRunning(false)
    return false
  }
  useEffect(() => {
    if (!running) return
    let frame: number
    function tick() {
      if (advance(false, breakOnLed)) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, breakOnLed])
  if (!state) return <p>{why}</p>
  return (
    <div className="space-y-3">
      <p className="text-slate-300">
        Uno simulator · Step runs one machine instruction. The virtual pins and serial output are independent
        of USB.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          className={action + " text-emerald-200"}
          onClick={() => {
            setWhy(running ? "Paused" : "Running")
            setRunning(!running)
          }}
        >
          {running ? "Pause" : "Run"}
        </button>
        <button className={action} disabled={running} onClick={() => advance(true, false)}>
          Step
        </button>
        <button
          className={action}
          onClick={() => {
            setRunning(false)
            setReset((n) => n + 1)
          }}
        >
          Reset
        </button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={breakOnLed} onChange={(e) => setBreakOnLed(e.target.checked)} />
          Pause when D13 changes
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-black/40 p-3 font-mono text-xs">
        <span className="flex items-center gap-2">
          <span
            className={
              "h-3 w-3 rounded-full " +
              (state.led ? "bg-amber-300 shadow-[0_0_12px_#fbbf24]" : "bg-slate-600")
            }
          />
          D13 {state.led ? "ON" : "OFF"}
        </span>
        <span className="text-emerald-200">{why}</span>
        <span>PC {state.pc}</span>
        <span>SP {state.stack}</span>
        <span>{state.cycles} cycles</span>
        <span>{(state.cycles / 16000).toFixed(2)} ms</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className={action} aria-pressed={pressed} onClick={() => setPressed(!pressed)}>
          D2 button · {pressed ? "pressed" : "released"}
        </button>
        <label className="flex flex-wrap items-center gap-2">
          A0{" "}
          <input
            type="range"
            min="0"
            max="5"
            step="0.1"
            value={analog}
            onChange={(e) => setAnalog(Number(e.target.value))}
          />{" "}
          {analog.toFixed(1)} V
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold tracking-widest text-slate-400">SIMULATED SERIAL</span>
        <button
          className="text-emerald-200 underline disabled:opacity-40"
          disabled={!state.output}
          onClick={() => download(state.output, "Simulation.txt")}
        >
          Download output
        </button>
      </div>
      <pre
        aria-label="Simulated serial"
        className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-3 font-mono text-emerald-200"
      >
        {state.output || "No serial output yet"}
      </pre>
      <details>
        <summary className="cursor-pointer text-slate-300">CPU registers</summary>
        <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-xs sm:grid-cols-8">
          {state.registers.map((value, i) => (
            <span key={i}>
              R{i} {value}
            </span>
          ))}
        </div>
      </details>
      <a
        className="inline-block text-xs text-slate-400 underline"
        href="/avr8js-license.txt"
        target="_blank"
        rel="noreferrer"
      >
        AVR8js license
      </a>
    </div>
  )
}
