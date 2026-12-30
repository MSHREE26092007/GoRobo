"use client"
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react"
import { boardOf } from "./boards"
import { flashEsp, flashUno, identify } from "./flash"
import { download } from "./download"

const button =
  "rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
const field = button + " bg-[#122625]"
const SPEEDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600]
const OTHER = (name: string) =>
  name + " found. The Serial Monitor works with it, but this page can upload only to the Uno, Nano and ESP32."
const describe = (e: unknown) => (e instanceof Error ? e.message : String(e))

export type Firmware = { hex?: string; bin?: Uint8Array }
export type DeviceHandle = { upload: () => void }

export default function Device({
  esp,
  speed,
  ready,
  busy,
  build,
  lock,
  ref,
}: {
  esp: boolean
  /** The speed in the sketch's Serial.begin(), if it has one. */
  speed: number | null
  ready: boolean
  busy: boolean
  /** Compiles the sketch if needed. Null if it has a mistake. */
  build: () => Promise<Firmware | null>
  lock: (active: boolean) => void
  ref?: Ref<DeviceHandle>
}) {
  const [available, setAvailable] = useState<boolean>()
  const [baud, setBaud] = useState(esp ? 115200 : 9600)
  const [state, setState] = useState<"idle" | "check" | "upload" | "opening" | "monitor" | "closing">("idle")
  const [status, setStatus] = useState("")
  const [board, setBoard] = useState("")
  const [text, setText] = useState("")
  const [ending, setEnding] = useState("\n")
  const [sending, setSending] = useState(false)
  const box = useRef<HTMLElement>(null)
  const output = useRef<HTMLPreElement>(null)
  const chosen = useRef<SerialPort | null>(null)
  const current = useRef<{ port: SerialPort; reader: ReadableStreamDefaultReader<Uint8Array> } | null>(null)
  const watching = useRef<Promise<void>>(Promise.resolve())
  const sent = useRef<Promise<void>>(Promise.resolve())
  const uploading = useRef(false)
  const alive = useRef(false)
  const active = state !== "idle"
  const blocked = busy || active || !available

  function choose(port: SerialPort | null) {
    chosen.current = port
    setBoard(port ? boardOf(port.getInfo()).name : "")
  }
  useEffect(() => {
    alive.current = true
    const serial = navigator.serial
    setAvailable(!!serial)
    const stop = () => {
      alive.current = false
      void current.current?.reader.cancel().catch(() => {})
    }
    if (!serial) return stop
    // A board that was used here before is found again by itself, now and when it is plugged in later.
    const plugged = (e: Event) => {
      if (!chosen.current) choose(e.target as SerialPort)
    }
    const unplugged = (e: Event) => {
      if (e.target !== chosen.current) return
      choose(null)
      setStatus("The board was unplugged.")
    }
    void serial.getPorts().then((ports) => {
      if (alive.current && !chosen.current && ports.length === 1) choose(ports[0])
    })
    serial.addEventListener("connect", plugged)
    serial.addEventListener("disconnect", unplugged)
    return () => {
      serial.removeEventListener("connect", plugged)
      serial.removeEventListener("disconnect", unplugged)
      stop()
    }
  }, [])
  useEffect(() => {
    if (speed && SPEEDS.includes(speed)) setBaud(speed)
  }, [speed])
  useEffect(() => {
    if (state !== "upload") return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [state])

  function append(s: string) {
    const el = output.current
    if (!el) return
    el.textContent = ((el.textContent || "") + s).slice(-32000)
    el.scrollTop = el.scrollHeight
  }
  /** The board in use, or the one the person picks in the browser's own list. */
  async function pick(again = false) {
    if (chosen.current && !again) return chosen.current
    setStatus("Choose your board in the browser’s list…")
    choose(await navigator.serial.requestPort())
    return chosen.current!
  }
  async function run(what: "check" | "upload" | "opening", work: () => Promise<void>) {
    setState(what)
    lock(true)
    try {
      await work()
      return true
    } catch (e) {
      const name = e instanceof DOMException ? e.name : ""
      setStatus(
        name === "NotFoundError"
          ? "No board chosen. If the list was empty, check the USB cable: some cables only charge."
          : name === "NetworkError" || name === "InvalidStateError"
            ? "The port is in use. Close the Arduino app and other serial programs, then try again."
            : describe(e),
      )
      return false
    } finally {
      if (alive.current) {
        setState("idle")
        lock(false)
      }
    }
  }

  const find = () =>
    run("check", async () => {
      const port = await pick(true)
      const { name, kind } = boardOf(port.getInfo())
      if (kind === "other") return setStatus(OTHER(name))
      if (esp || kind === "esp")
        return setStatus(
          esp
            ? name + " chosen. Its chip is checked before anything is written."
            : "This is an ESP32. Choose ESP32 Dev Module at the top of the page.",
        )
      setStatus("Asking the board what it is…")
      try {
        const found = (await identify(port)) === 57600 ? "Arduino Nano" : kind === "uno" ? name : "Arduino Uno or Nano"
        setBoard(found)
        setStatus(found + " found. It is ready for your sketch.")
      } catch (e) {
        setStatus(describe(e) + " If it is an ESP32, choose ESP32 Dev Module at the top of the page.")
      }
    })

  async function upload() {
    if (uploading.current || busy || !available || !ready || (active && state !== "monitor")) return
    uploading.current = true
    try {
      await uploadOnce()
    } finally {
      uploading.current = false
    }
  }
  async function uploadOnce() {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    const reopen = state === "monitor"
    if (reopen) {
      await current.current?.reader.cancel().catch(() => {})
      await watching.current
    }
    let done = false
    await run("upload", async () => {
      const port = await pick()
      const { name, kind } = boardOf(port.getInfo())
      if (kind === "other") throw Error(OTHER(name))
      if (
        esp &&
        !window.confirm(
          "Replace firmware on the selected ESP32 Dev Module (4 MB)? This rewrites the bootloader, partitions and app. Back up your data first. Use only an unsecured development board. Keep the USB cable connected and stay on this page.",
        )
      )
        return setStatus("Upload cancelled")
      setStatus("Compiling your sketch…")
      const firmware = await build()
      if (!alive.current) return
      if (!firmware) return setStatus("Nothing was uploaded. Correct the sketch first: see Build output.")
      if (firmware.bin) await flashEsp(port, firmware.bin, setStatus)
      else await flashUno(port, firmware.hex!, setStatus)
      setStatus("Done. Your sketch is on the board and was checked.")
      done = true
    })
    if (done && reopen && alive.current) void monitor()
  }
  useImperativeHandle(ref, () => ({ upload: () => void upload() }))

  function monitor() {
    watching.current = run("opening", async () => {
      const port = await pick()
      await port.open({ baudRate: baud })
      try {
        if (!alive.current || !port.readable) return
        const reader = port.readable.getReader()
        current.current = { port, reader }
        setState("monitor")
        setStatus("Connected · " + baud + " baud")
        const decoder = new TextDecoder()
        try {
          while (alive.current) {
            const { done, value } = await reader.read()
            if (done) break
            append(decoder.decode(value, { stream: true }))
          }
          append(decoder.decode())
          setStatus("Monitor disconnected")
        } finally {
          current.current = null
          reader.releaseLock()
        }
      } finally {
        // The port only closes after a message that is still being sent.
        await sent.current
        await port.close().catch(() => {})
      }
    }).then(() => {})
    return watching.current
  }
  function send() {
    const stream = current.current?.port.writable
    if (stream && !sending) sent.current = write(stream)
  }
  async function write(stream: WritableStream<Uint8Array>) {
    setSending(true)
    try {
      const writer = stream.getWriter()
      try {
        await writer.write(new TextEncoder().encode(text + ending))
        setText("")
      } finally {
        writer.releaseLock()
      }
    } catch (e) {
      setStatus(describe(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <section ref={box} className="mt-5 rounded-xl border border-white/15 bg-[#060e11] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Board & Serial Monitor</h2>
        <button className={button} disabled={blocked} onClick={() => void find()}>
          {state === "check" ? "Checking…" : board ? "Check or change board" : "Find my board"}
        </button>
      </div>
      <p className="my-2 text-sm text-slate-300">
        {available === false
          ? "This browser cannot reach USB boards. Open this page in Chrome or Edge on a computer. Compiling works here too."
          : board
            ? "Board: " + board
            : "No board chosen yet. Plug it in with a USB data cable, then press Find my board."}
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          className={field}
          aria-label="Baud rate"
          value={baud}
          disabled={active}
          onChange={(e) => setBaud(Number(e.target.value))}
        >
          {SPEEDS.map((n) => (
            <option key={n} value={n}>
              {n} baud
            </option>
          ))}
        </select>
        {state === "monitor" ? (
          <button
            className={button}
            disabled={sending}
            onClick={() => {
              setState("closing")
              void current.current?.reader.cancel().catch(() => {})
            }}
          >
            Disconnect
          </button>
        ) : (
          <button className={button} disabled={blocked} onClick={() => void monitor()}>
            Connect monitor
          </button>
        )}
        <button
          className={button}
          onClick={() => {
            if (output.current) output.current.textContent = ""
          }}
        >
          Clear
        </button>
        <button className={button} onClick={() => download(output.current?.textContent || "", "Serial.txt")}>
          Download serial log
        </button>
      </div>
      <p aria-live="polite" className="my-2 break-words text-sm text-emerald-200">
        {status}
      </p>
      <pre
        ref={output}
        aria-label="Serial output"
        className="h-36 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-3 font-mono text-sm text-emerald-200"
      />
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <input
          className={field + " min-w-0 flex-auto"}
          placeholder="Message to board"
          aria-label="Message to board"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <select
          aria-label="Line ending"
          className={field}
          value={ending}
          onChange={(e) => setEnding(e.target.value)}
        >
          <option value="">No ending</option>
          <option value={"\n"}>LF</option>
          <option value={"\r"}>CR</option>
          <option value={"\r\n"}>CR + LF</option>
        </select>
        <button className={button} disabled={state !== "monitor" || sending}>
          Send
        </button>
      </form>
    </section>
  )
}
