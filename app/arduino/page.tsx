"use client"

import { useEffect, useRef, useState } from "react"

const examples = {
  Blink: `// Blink the built-in LED once a second.
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`,
  "Analog input": `// Read A0 at 9600 baud.
void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.println(analogRead(A0));
  delay(100);
}
`,
  "Button": `// Wire a button between D2 and GND.
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, !digitalRead(2));
}
`,
}

const key = "gorobo:uno:sketch"
const button = "rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
function download(text: string, extension: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
  const link = document.createElement("a")
  link.href = url
  link.download = "Sketch." + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ArduinoLab() {
  const [code, setCode] = useState(examples.Blink)
  const [status, setStatus] = useState("Ready to compile")
  const [hex, setHex] = useState("")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const worker = useRef<Worker | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const gutter = useRef<HTMLPreElement>(null)

  function stop() {
    window.clearTimeout(timer.current)
    worker.current?.terminate()
    worker.current = null
  }
  useEffect(() => {
    try { setCode(localStorage.getItem(key) ?? examples.Blink) } catch {}
    return stop
  }, [])

  function edit(value: string) {
    setCode(value)
    setHex("")
    setFailed(false)
    setStatus("Ready to compile")
    try { localStorage.setItem(key, value) } catch { setStatus("Local saving unavailable. Download your sketch to keep it.") }
  }

  function finish(message: string, error = false) {
    stop()
    setBusy(false)
    setStatus(message)
    setFailed(error)
  }

  function compile() {
    if (worker.current) return
    setBusy(true)
    setHex("")
    setFailed(false)
    setStatus("Loading AVR GCC… The first download is about 11 MB.")
    try {
      const task = new Worker("/uno-worker.js", { type: "module" })
      worker.current = task
      timer.current = window.setTimeout(() => finish("Build timed out. Check your connection and try again.", true), 120000)
      task.onerror = () => finish("Compiler could not start. Try a current browser with WebAssembly support.", true)
      task.onmessage = ({ data }) => {
        if (worker.current !== task) return
        if (data.progress) return setStatus(data.progress)
        if (data.error) return finish(data.error, true)
        setHex(data.hex)
        finish(`Compiled successfully · ${data.flashBytes} / 32,256 bytes of flash\n${data.log}`.trim())
      }
      task.postMessage(code)
    } catch {
      finish("Browser workers are unavailable. Try a current browser.", true)
    }
  }

  return (
    <main className="relative mx-auto max-w-6xl px-3 py-6 sm:px-6">
      <div className="rounded-3xl border border-emerald-400/20 bg-[#081716] p-4 text-slate-100 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-emerald-300">GOROBO / CODE LAB</p>
            <h1 className="mt-1 text-2xl font-bold">Arduino IDE</h1>
          </div>
          <span className="rounded-full bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200">Uno R3 · ATmega328P</span>
        </div>
        <p className="my-4 text-sm text-slate-300">Compile a single sketch in your browser. Your code stays on this device. The first build downloads about 11 MB from npm.</p>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select aria-label="Load example" className={button + " bg-[#122625]"} value="" disabled={busy}
            onChange={e => {
              const next = examples[e.target.value as keyof typeof examples]
              if (next && (Object.values(examples).includes(code) || !code.trim() || window.confirm("Replace this sketch with the example?"))) edit(next)
            }}>
            <option value="" disabled>Examples</option>
            {Object.keys(examples).map(name => <option key={name}>{name}</option>)}
          </select>
          <button className={button} onClick={() => download(code, "ino")}>Save .ino</button>
          <button className={button} disabled={!hex} onClick={() => download(hex, "hex")}>Save .hex</button>
          <button className="rounded-lg bg-emerald-300 px-5 py-2 font-bold text-slate-950 hover:bg-emerald-200 disabled:opacity-50 sm:ml-auto"
            disabled={!busy && !code.trim()} onClick={() => busy ? finish("Build cancelled") : compile()}>
            {busy ? "Cancel" : "Compile"}
          </button>
        </div>
        <section className="overflow-hidden rounded-xl border border-white/15 bg-[#060e11]">
          <h2 className="border-b border-white/10 bg-white/5 px-4 py-2 font-mono text-sm text-emerald-200">Sketch.ino</h2>
          <div className="flex h-[clamp(290px,44vh,540px)] font-mono text-base leading-6">
            <pre aria-hidden="true" ref={gutter} className="shrink-0 overflow-hidden border-r border-white/10 px-3 py-4 text-right text-slate-500">{code.split("\n").map((_,i) => i+1).join("\n") + "\n "}</pre>
            <textarea aria-label="Arduino sketch" className="min-w-0 flex-1 resize-none bg-transparent p-4 font-mono leading-6 text-emerald-50 caret-emerald-300 focus:outline-emerald-400"
              spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" readOnly={busy} value={code}
              onScroll={e => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop }}
              onChange={e => edit(e.target.value)} />
          </div>
          <div className="border-t border-white/15 p-4">
            <h2 className="mb-2 text-xs font-bold tracking-widest text-slate-400">BUILD OUTPUT</h2>
            <pre role="status" className={"max-h-52 overflow-auto whitespace-pre-wrap break-words font-mono text-sm " + (failed ? "text-rose-300" : "text-emerald-300")}>{status}</pre>
          </div>
        </section>
        <p className="mt-4 text-sm text-slate-300">Define helper functions before use or add prototypes. Only bundled libraries are available. Use Arduino IDE on your computer to upload the .ino to your board.</p>
        <a className="mt-3 inline-block text-xs text-emerald-300 underline" href="https://www.npmjs.com/package/@horang-corp/avr-gcc-wasm/v/0.2.0" target="_blank" rel="noreferrer">AVR GCC WebAssembly · compiler and notices</a>
      </div>
    </main>
  )
}
