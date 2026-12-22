import { useEffect, useRef, useState } from "react"
import { download } from "./download"

type Suggestion = { code: string; explanation: string; provider: string }
type Props = {
  esp: boolean
  disabled: boolean
  apply: (sketch: string) => void
  repair?: { sketch: string; errors: string }
}
const prompts = ["Blink an LED every 500 ms", "Print Hello every second", "Read an analog sensor"]
const primary =
  "rounded-lg bg-emerald-300 px-4 py-2 font-bold text-slate-950 hover:bg-emerald-200 disabled:opacity-50"
const secondary =
  "rounded-lg border border-white/20 px-3 py-2 font-semibold hover:bg-white/10 disabled:opacity-40"

// The example chips still work during a service outage. Never label a template as an AI reply.
function example(prompt: string, esp: boolean): Suggestion | null {
  const baud = esp ? 115200 : 9600
  const sensor = esp ? "34" : "A0"
  const source = { provider: "Built-in example · AI unavailable" }
  if (prompt === prompts[0])
    return {
      ...source,
      explanation:
        (esp ? "Use a board with an LED on GPIO 2. " : "Watch the built-in LED on pin 13. ") +
        "Change 500 to 250 in both delays to make it blink twice as fast.",
      code: `const int led = ${esp ? 2 : "LED_BUILTIN"};

void setup() {
  pinMode(led, OUTPUT);
}

void loop() {
  digitalWrite(led, HIGH);
  delay(500);
  digitalWrite(led, LOW);
  delay(500);
}
`,
    }
  if (prompt === prompts[1] || prompt === prompts[2]) {
    const analog = prompt === prompts[2]
    return {
      ...source,
      explanation:
        (analog ? "Use analog input " + sensor + " with a compatible sensor. " : "") +
        "Open Serial Monitor at " +
        baud +
        " baud. Change the delay to print more often.",
      code: `void setup() {
  Serial.begin(${baud});
}

void loop() {
  Serial.println(${analog ? "analogRead(" + sensor + ")" : '"Hello"'});
  delay(${analog ? 250 : 1000});
}
`,
    }
  }
  return null
}

export default function Coach({ esp, disabled, apply, repair }: Props) {
  const [prompt, setPrompt] = useState("")
  const [answer, setAnswer] = useState<Suggestion | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  async function ask() {
    if (pending || disabled) return
    const req = new AbortController()
    task.current = req
    setPending(true)
    setAnswer(null)
    setError("")
    try {
      const res = await fetch("/api/arduino", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board: esp ? "esp" : "uno",
          ...(repair
            ? { action: "fix", sketch: repair.sketch, errors: repair.errors }
            : { action: "generate", prompt: prompt.trim() }),
        }),
        signal: req.signal,
      })
      if (res.status === 429) {
        setError("Please wait a minute before asking again.")
        return
      }
      if (!res.ok) throw Error()
      const result = await res.json()
      if (typeof result.code !== "string" || !result.explanation) throw Error()
      setAnswer(result)
    } catch {
      if (req.signal.aborted) return
      const local = !repair && example(prompt.trim(), esp)
      if (local) setAnswer(local)
      else
        setError(
          repair
            ? "AI is unavailable. Try the compiler hints below or ask again later."
            : "AI is unavailable. Try an example above or ask again later.",
        )
    } finally {
      setPending(false)
    }
  }
  function change(value: string) {
    setAnswer(null)
    setError("")
    setPrompt(value)
  }
  const tooLong = repair && repair.sketch.length > 12000
  return (
    <section className="mb-3 rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-3 text-sm sm:p-4">
      {repair ? (
        <>
          <p className="mb-2 text-xs leading-5 text-slate-300">
            {tooLong
              ? "For AI fixes, shorten this sketch to 12,000 characters."
              : "Ask for a fix to share this sketch and compiler errors with Gemini or OpenAI. Remove passwords and private data first."}
          </p>
          <button type="button" className={secondary} disabled={pending || disabled || tooLong} onClick={ask}>
            {pending ? "Checking sketch…" : "Ask AI to fix"}
          </button>
        </>
      ) : (
        <>
          <h2 className="font-bold text-emerald-200">AI sketch assistant</h2>
          <form
            className="mt-2 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault()
              if (prompt.trim()) void ask()
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-lg border border-white/20 bg-[#060e11] px-3 py-2.5 text-base placeholder:text-slate-400 focus:outline-emerald-300"
              aria-label="Describe your project"
              placeholder="What should your board do?"
              maxLength={800}
              required
              value={prompt}
              disabled={pending}
              onChange={(e) => change(e.target.value)}
            />
            <button type="submit" className={primary} disabled={pending || disabled || !prompt.trim()}>
              {pending ? "Writing sketch…" : "Generate code"}
            </button>
          </form>
          <div className="my-2 flex flex-wrap gap-1.5">
            {prompts.map((value) => (
              <button
                type="button"
                key={value}
                disabled={pending}
                onClick={() => change(value)}
                className="rounded-full border border-emerald-300/20 px-2.5 py-1 text-xs text-emerald-100 hover:bg-emerald-300/10"
              >
                {value}
              </button>
            ))}
          </div>
          <p className="text-xs leading-5 text-slate-400">
            Only your prompt and board go to Gemini or OpenAI. Leave out private information.
          </p>
        </>
      )}
      {pending && (
        <button className="mt-2 underline" onClick={() => task.current?.abort()}>
          Cancel request
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-amber-200">
          {error}
        </p>
      )}
      {answer && (
        <div className="mt-3 border-t border-white/10 pt-3" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <strong className="text-emerald-200">
              {answer.provider} · {esp ? "ESP32" : "Uno R3"}
            </strong>
            <button className="text-slate-300 underline" onClick={() => setAnswer(null)}>
              Dismiss
            </button>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words leading-6">{answer.explanation}</p>
          {answer.code && (
            <>
              <pre
                aria-label="Sketch preview"
                className="my-3 max-h-64 overflow-auto rounded-lg bg-[#060e11] p-3 text-emerald-100"
              >
                {answer.code}
              </pre>
              <p className="mb-2 text-xs text-slate-300">
                Review the pins and code before compiling. Nothing uploads automatically.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={disabled}
                  className={primary}
                  onClick={() => {
                    apply(answer.code)
                    setAnswer(null)
                  }}
                >
                  Use sketch
                </button>
                <button className={secondary} onClick={() => download(answer.code, "Suggestion.ino")}>
                  Download suggestion .ino
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
