/** Arduino's own libraries that the compiler package does not have. The files are in public/arduino-lib. */
const EXTRA: Record<string, string[]> = {
  EEPROM: ["EEPROM.h", "EEPROM.cpp"],
  LiquidCrystal: ["LiquidCrystal.h", "LiquidCrystal.cpp"],
  SoftwareSerial: ["SoftwareSerial.h", "SoftwareSerial.cpp"],
  Stepper: ["Stepper.h", "Stepper.cpp"],
}
/** Every library a Uno or Nano sketch can include here, with the line that includes it. */
export const LIBRARIES = {
  "Servo": "#include <Servo.h>", "LiquidCrystal": "#include <LiquidCrystal.h>", "Wire (I2C)": "#include <Wire.h>", "SPI": "#include <SPI.h>",
  "SoftwareSerial": "#include <SoftwareSerial.h>", "EEPROM": "#include <EEPROM.h>", "Stepper": "#include <Stepper.h>", "DHT sensor": "#include <DHT.h>",
}

const blank = (text: string) => text.replace(/[^\n]/g, " ")
/** Comments, long texts R"( )", and short texts. */
const TEXTS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|\b(?:u8|[uUL])?R"([^()\\\s]{0,16})\([\s\S]*?\)\1"|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g

/** The places where the sketch includes a library, not those in a comment or a text. */
function includesOf(code: string, name: string) {
  const live = code.replace(TEXTS, (text) => (/^["']/.test(text) ? text : blank(text)))
  return [...live.matchAll(new RegExp(`^[ \\t]*#[ \\t]*include[ \\t]*[<"]${name}\\.h[>"][^\\n]*$`, "gm"))]
}
/** Whether the sketch has this line of LIBRARIES already. */
export const includesLibrary = (code: string, line: string) => includesOf(code, line.match(/<(\w+)/)![1]).length > 0

/** The sketch with comments, texts, # lines and everything inside { } blanked out, at the same length. */
function outline(code: string) {
  const plain = code
    .replace(TEXTS, blank)
    .replace(/^[ \t]*#(?:[^\n]*\\\n)*[^\n]*/gm, blank)
  let depth = 0
  const top = plain.replace(/[^\n]/g, (c) => {
    if (c === "}") depth = Math.max(0, depth - 1)
    const shown = depth === 0 ? c : " "
    if (c === "{") depth++
    return shown
  })
  return { plain, top }
}

/** Like the desktop app: a function may be used above the place where it is written. */
function addPrototypes(code: string) {
  const { plain, top } = outline(code)
  let first = -1
  const missing: string[] = []
  for (const match of top.matchAll(/(?<=^|[;}\n])[ \t]*((?:[A-Za-z_]\w*[\s*&]+)+)([A-Za-z_]\w*)\s*\(([^(){};]*)\)\s*\{/g)) {
    const [whole, type, name, inputs] = match
    const before = top.slice(0, match.index).trimEnd()
    if (before.endsWith(">") || /\b(?:struct|class|enum|union|namespace|template|else|return)\b/.test(type)) continue
    if (first < 0) first = match.index + whole.search(/\S/)
    if (new RegExp(`(?:^|[;}\\n])[ \\t]*(?:[A-Za-z_]\\w*[\\s*&]+)+${name}\\s*\\([^(){};]*\\)\\s*;`).test(top)) continue
    if (!inputs.includes("=") && new RegExp(`\\b${name}\\s*\\(`).test(plain.slice(0, match.index))) missing.push(`${type.trim()} ${name}(${inputs.trim()});`.replace(/\s+/g, " "))
  }
  if (!missing.length) return code
  const line = code.slice(0, first).split("\n").length
  return `${code.slice(0, first)}\n${missing.join("\n")}\n#line ${line} "Sketch.ino"\n${code.slice(first)}`
}

/** Turns a sketch into what the compiler needs. Its line numbers stay those of the sketch. */
export async function prepareSketch(code: string, load: (file: string) => Promise<string>): Promise<string> {
  const { plain } = outline(code)
  let out = addPrototypes(code)
  for (const [name, files] of Object.entries(EXTRA)) {
    const [at] = includesOf(code, name)
    if (!at) continue
    const own = new RegExp(`^[ \\t]*#[ \\t]*include[ \\t]*[<"]${name}\\.h[>"][^\\n]*$`, "gm")
    const texts = await Promise.all(files.map(async (file) => `#line 1 "${file}"\n${(await load(file)).replace(/\r/g, "").replace(own, "")}`))
    const next = code.slice(0, at.index).split("\n").length + 1
    // From the last to the first: the library goes in once, and a repeated line becomes an empty one.
    for (const [i, found] of [...includesOf(out, name).entries()].reverse())
      out = out.slice(0, found.index) + (i ? "" : `${texts.join("\n")}\n#line ${next} "Sketch.ino"`) + out.slice(found.index + found[0].length)
  }
  // The Nano has two more analog pins than the Uno. The rest of the two boards is the same.
  const pins = ["A6", "A7"].filter((pin) => !new RegExp(`\\b${pin}\\s*=(?!=)`).test(plain))
  if (!pins.some((pin) => new RegExp(`\\b${pin}\\b`).test(plain))) return out
  return `static const uint8_t ${pins.map((pin) => `${pin} = ${pin === "A6" ? 20 : 21}`).join(", ")};\n#line 1 "Sketch.ino"\n${out}`
}

/** The speed in Serial.begin(), for the Serial Monitor, if it is a plain number. */
export function serialSpeed(code: string): number | null {
  const found = outline(code).plain.match(/\bSerial\s*\.\s*begin\s*\(\s*(\d+)[uUlL]*\s*[,)]/)
  return found ? Number(found[1]) : null
}
