"use client"

import { useEffect, useRef, useState } from "react"

import Device from "./Device"
import { espSegments } from "./flash"

const unoExamples = {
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
  Button: `// Wire a button between D2 and GND.
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, !digitalRead(2));
}
`,
}

const espExamples = {
  "Serial echo": `// Open Serial Monitor at 115200 baud.
void setup() {
  Serial.begin(115200);
  Serial.println("GoRoBo ESP32 ready");
}

void loop() {
  if (Serial.available()) {
    Serial.write(Serial.read());
  }
}
`,
  "Analog input": `// Read GPIO 34 on a classic ESP32.
void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.println(analogRead(34));
  delay(250);
}
`,
}
const button =
  "rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
function download(text: BlobPart, extension: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: extension === "bin" ? "application/octet-stream" : "text/plain" }),
  )
  const link = document.createElement("a")
  link.href = url
  link.download = extension === "bin" ? "Sketch.ino.merged.bin" : "Sketch." + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ArduinoLab() {
  const [esp, setEsp] = useState(false)
  return <Studio key={String(esp)} esp={esp} onBoard={setEsp} />
}

function Studio({ esp, onBoard }: { esp: boolean; onBoard: (esp: boolean) => void }) {
  const examples: Record<string, string> = esp ? espExamples : unoExamples
  const start = esp ? espExamples["Serial echo"] : unoExamples.Blink
  const key = esp ? "gorobo:esp32:sketch" : "gorobo:uno:sketch"
  const [code, setCode] = useState(start)
  const [bin, setBin] = useState<Uint8Array | null>(null)
  const [token, setToken] = useState("")
  const [locked, setLocked] = useState(false)
  const request = useRef<AbortController | null>(null)
  const [status, setStatus] = useState("Ready to compile")
  const [hex, setHex] = useState("")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const worker = useRef<Worker | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const gutter = useRef<HTMLPreElement>(null)

  function stop() {
    request.current?.abort()
    request.current = null
    window.clearTimeout(timer.current)
    worker.current?.terminate()
    worker.current = null
  }
  useEffect(() => {
    try {
      setCode(localStorage.getItem(key) ?? start)
    } catch {}
    return stop
  }, [key, start])

  function edit(value: string) {
    setCode(value)
    setHex("")
    setBin(null)
    setFailed(false)
    setStatus("Ready to compile")
    try {
      localStorage.setItem(key, value)
    } catch {
      setStatus("Local saving unavailable. Download your sketch to keep it.")
    }
  }

  function finish(message: string, error = false) {
    stop()
    setBusy(false)
    setStatus(message)
    setFailed(error)
  }

  async function buildEsp() {
    const task = new AbortController()
    request.current = task
    setStatus("Compiling with Arduino CLI on this computer…")
    try {
      const res = await fetch("http://127.0.0.1:8732/compile", {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers: { "X-GoRoBo-Code": token.trim() },
        body: code,
        signal: task.signal,
      })
      if (!res.ok) throw Error(await res.text())
      const data = new Uint8Array(await res.arrayBuffer())
      if (request.current !== task) return
      const app = espSegments(data)[3]
      setBin(data)
      finish("ESP32 compiled · " + app.data.length.toLocaleString() + " bytes of application firmware")
    } catch (e) {
      if (request.current !== task) return
      finish(
        e instanceof TypeError
          ? "Cannot reach your ESP32 helper. Start it and allow local network access, or import a merged.bin."
          : String(e),
        true,
      )
    }
  }

  async function loadBinary(file: File) {
    setBusy(true)
    setBin(null)
    try {
      if (file.size > 4194304) throw Error("Maximum size is 4 MB")
      const data = new Uint8Array(await file.arrayBuffer())
      espSegments(data)
      setBin(data)
      finish(
        "Ready to flash imported file " +
          file.name +
          " · This replaces the compiled output, not the editor text.",
      )
    } catch (e) {
      finish(String(e), true)
    }
  }

  function compile() {
    if (worker.current) return
    setBusy(true)
    setHex("")
    setBin(null)
    setFailed(false)
    if (esp) {
      void buildEsp()
      return
    }
    setStatus("Loading AVR GCC… The first download is about 11 MB.")
    try {
      const task = new Worker("/uno-worker.js", { type: "module" })
      worker.current = task
      timer.current = window.setTimeout(
        () => finish("Build timed out. Check your connection and try again.", true),
        120000,
      )
      task.onerror = () =>
        finish("Compiler could not start. Try a current browser with WebAssembly support.", true)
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
          <select
            aria-label="Board"
            className={button + " max-w-full bg-[#122625] text-emerald-200"}
            value={esp ? "esp" : "uno"}
            disabled={busy || locked}
            onChange={(e) => onBoard(e.target.value === "esp")}
          >
            <option value="uno">Arduino Uno R3 · ATmega328P</option>
            <option value="esp">ESP32 Dev Module · 4 MB</option>
          </select>
        </div>
        <p className="my-4 text-sm text-slate-300">
          {esp
            ? "Classic ESP32 only · Default 4 MB partition scheme. Use the local helper to compile or import trusted merged firmware."
            : "Compile in your browser. The first build downloads about 11 MB from npm. Your sketch stays on this device."}
        </p>
        {esp && (
          <section className="mb-4 rounded-xl border border-white/15 p-3 text-sm">
            <details>
              <summary className="cursor-pointer font-semibold text-emerald-200">
                Set up local ESP32 compilation
              </summary>
              <ol className="ml-5 mt-2 list-decimal space-y-2 break-words">
                <li>
                  Install Python 3.9+ and{" "}
                  <a
                    className="underline"
                    href="https://arduino.github.io/arduino-cli/latest/installation/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Arduino CLI
                  </a>
                  . Add both to PATH. On Linux, install pyserial for Python 3 if your core needs it.
                </li>
                <li>
                  Install the Espressif Arduino core using these terminal commands.
                  <code className="block my-2 break-all">
                    arduino-cli core update-index --additional-urls
                    https://espressif.github.io/arduino-esp32/package_esp32_index.json
                  </code>
                  <code className="block break-all">
                    arduino-cli core install esp32:esp32@3.0.7 --additional-urls
                    https://espressif.github.io/arduino-esp32/package_esp32_index.json
                  </code>
                </li>
                <li>
                  <a className="underline text-emerald-200" href="/gorobo-esp32.py" download>
                    Download the local helper
                  </a>
                  . From its folder run <code>python gorobo-esp32.py</code> or{" "}
                  <code>python3 gorobo-esp32.py</code>.
                </li>
                <li>
                  Enter the printed code below and allow local network access when prompted. Compile only
                  trusted sketches. Stop the helper with Ctrl+C.
                </li>
              </ol>
            </details>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <input
                type="password"
                autoComplete="off"
                aria-label="Helper session code"
                className={button + " min-w-0 flex-auto"}
                placeholder="Helper session code"
                value={token}
                onChange={(e) => setToken(e.target.value.trim())}
              />
              <label className={button + " cursor-pointer"}>
                Import merged.bin
                <input
                  type="file"
                  className="sr-only"
                  accept=".bin"
                  disabled={busy || locked}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ""
                    if (file) void loadBinary(file)
                  }}
                />
              </label>
            </div>
          </section>
        )}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select
            aria-label="Load example"
            className={button + " bg-[#122625]"}
            value=""
            disabled={busy || locked}
            onChange={(e) => {
              const next = examples[e.target.value as keyof typeof examples]
              if (
                next &&
                (Object.values(examples).includes(code) ||
                  !code.trim() ||
                  window.confirm("Replace this sketch with the example?"))
              )
                edit(next)
            }}
          >
            <option value="" disabled>
              Examples
            </option>
            {Object.keys(examples).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <button className={button} onClick={() => download(code, "ino")}>
            Save .ino
          </button>
          {esp ? (
            <button
              className={button}
              disabled={!bin}
              onClick={() => bin && download(new Uint8Array(bin), "bin")}
            >
              Save .bin
            </button>
          ) : (
            <button className={button} disabled={!hex} onClick={() => download(hex, "hex")}>
              Save .hex
            </button>
          )}
          <button
            className="rounded-lg bg-emerald-300 px-5 py-2 font-bold text-slate-950 hover:bg-emerald-200 disabled:opacity-50 sm:ml-auto"
            disabled={locked || (!busy && (!code.trim() || (esp && !token)))}
            onClick={() => (busy ? finish("Build cancelled") : compile())}
          >
            {busy ? "Cancel" : "Compile"}
          </button>
        </div>
        <section className="overflow-hidden rounded-xl border border-white/15 bg-[#060e11]">
          <h2 className="border-b border-white/10 bg-white/5 px-4 py-2 font-mono text-sm text-emerald-200">
            Sketch.ino
          </h2>
          <div className="flex h-[clamp(290px,44vh,540px)] font-mono text-base leading-6">
            <pre
              aria-hidden="true"
              ref={gutter}
              className="shrink-0 overflow-hidden border-r border-white/10 px-3 py-4 text-right text-slate-500"
            >
              {code
                .split("\n")
                .map((_, i) => i + 1)
                .join("\n") + "\n "}
            </pre>
            <textarea
              aria-label="Arduino sketch"
              className="min-w-0 flex-1 resize-none bg-transparent p-4 font-mono leading-6 text-emerald-50 caret-emerald-300 focus:outline-emerald-400"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="off"
              readOnly={busy || locked}
              value={code}
              onScroll={(e) => {
                if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
              }}
              onChange={(e) => edit(e.target.value)}
            />
          </div>
          <div className="border-t border-white/15 p-4">
            <h2 className="mb-2 text-xs font-bold tracking-widest text-slate-400">BUILD OUTPUT</h2>
            <pre
              role="status"
              className={
                "max-h-52 overflow-auto whitespace-pre-wrap break-words font-mono text-sm " +
                (failed ? "text-rose-300" : "text-emerald-300")
              }
            >
              {status}
            </pre>
          </div>
        </section>
        <Device esp={esp} hex={hex} bin={bin} busy={busy} lock={setLocked} />
        {!esp && (
          <>
            <p className="mt-4 text-sm text-slate-300">
              Uno R3 with Optiboot only. Define helper functions before use or add prototypes. Only bundled
              libraries are available.
            </p>
            <a
              className="mt-3 inline-block text-xs text-emerald-300 underline"
              href="https://www.npmjs.com/package/@horang-corp/avr-gcc-wasm/v/0.2.0"
              target="_blank"
              rel="noreferrer"
            >
              AVR GCC WebAssembly · compiler and notices
            </a>
          </>
        )}
      </div>
    </main>
  )
}
