"use client"
import { useEffect, useRef, useState } from "react"
import { flashEsp, flashUno } from "./flash"
import { download } from "./download"

const button =
  "rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
const field = button + " bg-[#122625]"
const describe = (e: unknown) => (e instanceof Error ? e.message : String(e))

export default function Device({
  esp,
  hex,
  bin,
  busy,
  lock,
}: {
  esp: boolean
  hex: string
  bin: Uint8Array | null
  busy: boolean
  lock: (active: boolean) => void
}) {
  const [available, setAvailable] = useState<boolean>()
  const [baud, setBaud] = useState(esp ? 115200 : 9600)
  const [state, setState] = useState<"idle" | "upload" | "opening" | "monitor" | "closing">("idle")
  const [status, setStatus] = useState("")
  const [text, setText] = useState("")
  const [ending, setEnding] = useState("\n")
  const [sending, setSending] = useState(false)
  const output = useRef<HTMLPreElement>(null)
  const current = useRef<{ port: SerialPort; reader: ReadableStreamDefaultReader<Uint8Array> } | null>(null)
  const alive = useRef(false)
  const active = state !== "idle"
  const blocked = busy || active || !available

  useEffect(() => {
    alive.current = true
    setAvailable(!!navigator.serial)
    return () => {
      alive.current = false
      void current.current?.reader.cancel().catch(() => {})
    }
  }, [])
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
  async function connect(upload: boolean) {
    if (blocked) return
    setState(upload ? "upload" : "opening")
    lock(true)
    setStatus("Choose the board’s USB serial port…")
    try {
      const port = await navigator.serial.requestPort()
      if (!alive.current) return
      if (upload) {
        const name = esp ? "ESP32 Dev Module (4 MB)" : "Arduino Uno R3"
        if (
          !window.confirm(
            "Replace firmware on the selected " +
              name +
              "? " +
              (esp
                ? "This rewrites the bootloader, partitions and app. Back up your data first. Use only an unsecured development board. "
                : "") +
              "Keep the USB cable connected and stay on this page.",
          )
        ) {
          setStatus("Upload cancelled")
          return
        }
        if (esp && bin) await flashEsp(port, bin, setStatus)
        else if (!esp && hex) await flashUno(port, hex, setStatus)
        else throw Error("Compile the sketch first.")
        setStatus("Firmware uploaded and verified. Board reset requested.")
        return
      }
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
        await port.close()
      }
    } catch (e) {
      setStatus(e instanceof DOMException && e.name === "NotFoundError" ? "No port selected" : describe(e))
    } finally {
      if (alive.current) {
        setState("idle")
        lock(false)
      }
    }
  }
  async function send() {
    const stream = current.current?.port.writable
    if (!stream || sending) return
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
    <section className="mt-5 rounded-xl border border-white/15 bg-[#060e11] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">USB & Serial Monitor</h2>
        <button
          className="rounded-lg bg-emerald-300 px-4 py-2 font-bold text-slate-950 disabled:opacity-40"
          disabled={blocked || !(esp ? bin : hex)}
          onClick={() => connect(true)}
        >
          {state === "upload" ? "Uploading…" : "Upload via USB"}
        </button>
      </div>
      <p className="my-2 text-sm text-slate-300">
        {available === false
          ? "Web Serial unavailable. Use desktop Chrome or Edge with a USB data cable."
          : "Close other serial apps before connecting. Disconnect the monitor before uploading."}
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          className={field}
          aria-label="Baud rate"
          value={baud}
          disabled={active}
          onChange={(e) => setBaud(Number(e.target.value))}
        >
          {[1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600].map((n) => (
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
          <button className={button} disabled={blocked} onClick={() => connect(false)}>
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
          void send()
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
