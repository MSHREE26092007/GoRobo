"use client"

import { lazy, Suspense, useEffect, useRef, useState } from "react"

import Device, { type DeviceHandle, type Firmware } from "./Device"
import { espSegments } from "./flash"

import { download } from "./download"
import Coach from "./Coach"
import { diagnostics, hint } from "./diagnostics"
import { includesLibrary, LIBRARIES, prepareSketch, serialSpeed } from "./sketch"

const UnoDebugger = lazy(() => import("./UnoDebugger"))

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
  "Servo sweep": `// Servo signal wire to D9. Power it from 5V and GND.
#include <Servo.h>
Servo servo;

void setup() {
  servo.attach(9);
}

void loop() {
  servo.write(0);
  delay(1000);
  servo.write(90);
  delay(1000);
}
`,
  "Distance sensor": `// HC-SR04: TRIG to D9, ECHO to D10. Open Serial Monitor at 9600 baud.
const int TRIG = 9;
const int ECHO = 10;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
}

void loop() {
  Serial.print(readDistance());
  Serial.println(" cm");
  delay(250);
}

float readDistance() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) * 0.0343 / 2;
}
`,
  "LCD 16x2": `// LCD without an I2C board: RS D12, E D11, D4-D7 to D5, D4, D3, D2.
#include <LiquidCrystal.h>
LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);
  lcd.print("Hello, GoRoBo");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print(millis() / 1000);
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
  const device = useRef<DeviceHandle>(null)
  const waiting = useRef<((firmware: Firmware | null) => void) | null>(null)

  const editor = useRef<HTMLTextAreaElement>(null)
  const panel = useRef<HTMLElement>(null)
  const [debug, setDebug] = useState(false)
  const [backup, setBackup] = useState<{ before: string; after: string } | null>(null)
  const errors = failed ? diagnostics(status) : []
  const canCompile = !locked && !busy && !!code.trim() && (!esp || !!token)

  function jump(line: number) {
    const el = editor.current
    if (!el) return
    const lines = code.split("\n")
    const index = Math.max(0, Math.min(line - 1, lines.length - 1))
    const pos = lines.slice(0, index).reduce((n, s) => n + s.length + 1, 0)
    el.focus({ preventScroll: true })
    el.setSelectionRange(pos, pos + lines[index].length)
    el.scrollTop = Math.max(0, index * 24 - 64)
    el.scrollIntoView({ block: "center" })
  }
  function apply(sketch: string) {
    edit(sketch)
    setBackup({ before: code, after: sketch })
    setDebug(false)
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: "center" }))
  }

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
    setBackup(null)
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

  function finish(message: string, error = false, firmware: Firmware | null = null) {
    stop()
    waiting.current?.(firmware)
    waiting.current = null
    setBusy(false)
    setStatus(message)
    setFailed(error)
    if (error && (diagnostics(message).length || /undefined reference/.test(message))) setDebug(true)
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
      finish("ESP32 compiled · " + app.data.length.toLocaleString() + " bytes of application firmware", false, { bin: data })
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
        finish(`Compiled successfully · ${data.flashBytes} / 32,256 bytes of flash\n${data.log}`.trim(), false, { hex: data.hex })
      }
      prepareSketch(code, async (file) => {
        const res = await fetch("/arduino-lib/" + file)
        if (!res.ok) throw Error()
        return res.text()
      }).then(
        (source) => task.postMessage(source),
        () => worker.current === task && finish("A library could not be loaded. Check your connection and try again.", true),
      )
    } catch {
      finish("Browser workers are unavailable. Try a current browser.", true)
    }
  }

  /** For the upload: the firmware that is ready, or else a new one. */
  function build(): Promise<Firmware | null> {
    if (esp ? bin : hex) return Promise.resolve(esp ? { bin: bin! } : { hex })
    return new Promise((resolve) => {
      waiting.current = resolve
      compile()
    })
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
            <option value="uno">Arduino Uno or Nano · ATmega328P</option>
            <option value="esp">ESP32 Dev Module · 4 MB</option>
          </select>
        </div>
        <p className="my-4 text-sm text-slate-300">
          {esp
            ? "Classic ESP32 only · Default 4 MB partition scheme. Use the local helper to compile or import trusted merged firmware."
            : "Write, compile and upload from this page, with nothing to install. The first compile downloads about 11 MB."}
        </p>
        <Coach esp={esp} disabled={busy || locked} apply={apply} />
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
          {!esp && (
            <select
              aria-label="Include library"
              className={button + " bg-[#122625]"}
              value=""
              disabled={busy || locked}
              onChange={(e) => {
                const line = e.target.value
                if (line && !includesLibrary(code, line)) edit(line + "\n" + code)
              }}
            >
              <option value="" disabled>
                Include library
              </option>
              {Object.entries(LIBRARIES).map(([name, line]) => (
                <option key={name} value={line}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <button className={button} onClick={() => download(code, "Sketch.ino")}>
            Download .ino
          </button>
          {esp ? (
            <button
              className={button}
              disabled={!bin}
              onClick={() => bin && download(new Uint8Array(bin), "Sketch.ino.merged.bin")}
            >
              Download .bin
            </button>
          ) : (
            <button className={button} disabled={!hex} onClick={() => download(hex, "Sketch.hex")}>
              Download .hex
            </button>
          )}
          <button
            className={button + " text-emerald-200"}
            aria-expanded={debug}
            aria-controls="debugger"
            onClick={() => {
              setDebug(!debug)
              if (!debug) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest" }))
            }}
          >
            Debugger
          </button>
          <div className="flex gap-2 sm:ml-auto">
            <button
              className="rounded-lg border border-emerald-300 px-5 py-2 font-bold text-emerald-200 hover:bg-emerald-300/15 disabled:opacity-50"
              disabled={(locked && !busy) || (!busy && (!code.trim() || (esp && !token)))}
              onClick={() => (busy ? finish("Build cancelled") : compile())}
            >
              {busy ? "Cancel" : "Compile"}
            </button>
            <button
              className="rounded-lg bg-emerald-300 px-5 py-2 font-bold text-slate-950 hover:bg-emerald-200 disabled:opacity-50"
              disabled={busy || !((esp && bin) || (code.trim() && (!esp || token)))}
              onClick={() => device.current?.upload()}
            >
              Upload
            </button>
          </div>
        </div>
        {backup && backup.after === code && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm">
            <span>Suggestion loaded. Compile to check it.</span>
            <button className={button} disabled={busy || locked} onClick={() => edit(backup.before)}>
              Undo replacement
            </button>
          </div>
        )}
        {debug && (
          <section
            id="debugger"
            ref={panel}
            className="mb-3 space-y-3 rounded-xl border border-emerald-300/25 bg-[#0b2020] p-4 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-emerald-200">{esp ? "ESP32" : "Uno"} debugger</h2>
              <button className={button} onClick={() => setDebug(false)}>
                Close debugger
              </button>
            </div>
            {failed ? (
              <>
                {errors.length > 0 ? (
                  <>
                    <p className="text-amber-200">{hint(errors[0].message)}</p>
                    <div className="max-h-44 space-y-2 overflow-auto">
                      {errors.map((item, i) => (
                        <button
                          className="block w-full rounded-lg bg-black/30 p-2 text-left font-mono text-rose-200 hover:bg-white/10 [overflow-wrap:anywhere]"
                          key={i}
                          onClick={() => jump(item.line)}
                        >
                          <span className="font-semibold underline">Line {item.line}</span> · {item.message}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="break-words text-amber-200">
                    {/undefined reference/.test(status) ? hint(status) : status.slice(0, 350)}
                  </p>
                )}
                {(errors.length > 0 || /undefined reference/.test(status)) && (
                  <Coach
                    esp={esp}
                    disabled={busy || locked}
                    apply={apply}
                    repair={{
                      sketch: code,
                      errors: (errors.length
                        ? errors.map((item) => "Line " + item.line + " " + item.message).join("\n")
                        : status.match(/undefined reference[^\n]*/g)?.join("\n") || ""
                      ).slice(0, 2500),
                    }}
                  />
                )}
              </>
            ) : busy ? (
              <p>{status}</p>
            ) : hex ? (
              <Suspense fallback={<p>Starting simulator…</p>}>
                <UnoDebugger hex={hex} />
              </Suspense>
            ) : (
              <p className="text-slate-300">
                {esp
                  ? "Compile with the ESP32 helper to find errors. For runtime debugging, print values with Serial.println() and open Serial Monitor after uploading."
                  : "Compile your sketch to see errors or run the Uno simulator. Try Blink and pause on a change to pin 13."}
              </p>
            )}
            {!busy && !hex && (
              <button className={button} disabled={!canCompile} onClick={compile}>
                Compile and check
              </button>
            )}
          </section>
        )}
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
              ref={editor}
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
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-widest text-slate-400">BUILD OUTPUT</h2>
              <button
                className="text-sm text-emerald-200 underline disabled:opacity-40"
                disabled={busy || !(failed || hex || bin)}
                onClick={() => download(status, "Build.txt")}
              >
                Download log
              </button>
            </div>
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
        <Device
          ref={device}
          esp={esp}
          speed={serialSpeed(code)}
          ready={esp ? !!(bin || token) : !!code.trim()}
          busy={busy}
          build={build}
          lock={setLocked}
        />
        {!esp && (
          <>
            <p className="mt-4 text-sm text-slate-300">
              For the Uno, and the Nano with an ATmega328P chip. The Mega, Leonardo and Uno R4 cannot be uploaded from
              here. Libraries: Servo, LiquidCrystal, Wire, SPI, SoftwareSerial, EEPROM, Stepper and DHT. Other libraries,
              such as LiquidCrystal_I2C, need the Arduino app.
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
