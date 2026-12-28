import Papa from "papaparse"
import { MAX_ITEMS, MAX_NAME, MAX_QTY, type RequestedPart } from "./component-request"

const nameHeader = /^(?:component|part|item|product)(?: name| description)?$|^(?:name|description)$/i
const qtyHeader = /^(?:qty|quantity|count|units|pcs|nos)\.?(?:\s*\((?:pcs|nos|units)\.?\))?$/i
const numericQty = /^\d+\s*(?:pcs?|pieces?|nos?|units?)?\.?$/i

function part(name: string, qty: string): RequestedPart {
  name = name.trim().replace(/\s+/g, " ")
  const quantity = parseInt(qty, 10)
  if (!name || name.length > MAX_NAME || /\p{Cc}/u.test(name)) {
    throw new Error('Each part needs a name of up to ' + MAX_NAME + ' characters.')
  }
  if (!numericQty.test(qty) || quantity < 1 || quantity > MAX_QTY) {
    throw new Error('Check the quantity for “' + name + '”. Use a whole number from 1 to ' + MAX_QTY + '.')
  }
  return { name, quantity }
}

// Do not interpret part numbers, dimensions, voltages or resistor values as counts.
function parseLine(raw: string): RequestedPart {
  const line = raw.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, "").trim().replace(/\s+/g, " ")
  if (line.length > MAX_NAME + 24) throw new Error("Check the line breaks. Use one component per line.")
  const suffix = line.match(/^(.+?)\s*(?:\s[x×*]|[×*:–—]|\s-|\s+qty\.?\s*[:=]?)\s*(\d+)\s*(?:pcs?|pieces?|nos?|units?)?\.?$/i)
    ?? line.match(/^(.+?)\s+(\d+)\s*(?:pcs?|pieces?|nos?|units?)\.?$/i)
  if (suffix) return part(suffix[1], suffix[2])
  const prefix = line.match(/^(\d+)\s*(?:[x×*]|pcs?\.?|pieces?|nos?\.?|units?)\s*([^\d\s].*)$/i)
    ?? line.match(/^(\d+)\s*[x×*]\s+(.+)$/i)
  if (prefix) return part(prefix[2], prefix[1])
  const plain = line.match(/^(\d{1,3})\s+(.+)$/)
  if (plain && !/^(?:ohms?|Ω|kΩ|kohms?|v|volts?|uf|nf|pf|mm|cm|inch|rpm|pin|channel|way|leds? strip|segment|bit|watt|w|a|mah|hz|mhz|ghz|gb|points?)(?:\s|$)/i.test(plain[2])) {
    return part(plain[2], plain[1])
  }
  return part(line, "1")
}

export function parseRows(input: unknown[][]): RequestedPart[] {
  const rows = input
    .map(row => row.map(value => String(value ?? "").trim()))
    .filter(row => row.some(Boolean))
  const header = rows[0] ?? []
  const named = header.findIndex(cell => nameHeader.test(cell))
  const nameIndex = named >= 0 ? named : header.findIndex(cell => /^(?:part number|mpn|sku)$/i.test(cell))
  const qtyIndex = header.findIndex(cell => qtyHeader.test(cell))
  const items: RequestedPart[] = []
  if (nameIndex >= 0) {
    for (const row of rows.slice(1)) {
      const name = row[nameIndex] ?? ""
      items.push(qtyIndex < 0 ? parseLine(name) : part(name, row[qtyIndex] ?? ""))
    }
  } else {
    if (header.length > 1 && (qtyIndex >= 0 || header.some(cell => /^(?:unit )?(?:price|cost|rate|amount)$/i.test(cell)))) {
      throw new Error("Label the component column “Name” and the quantity column “Qty”.")
    }
    for (const row of rows) {
      if (row.length === 2 && numericQty.test(row[1])) {
        items.push(part(row[0], row[1]))
      } else if (row.length === 2 && numericQty.test(row[0])) {
        items.push(part(row[1], row[0]))
      } else if (row.length > 1 && row.some(value => /^[+-]?(?:₹\s*)?\d+(?:\.\d+)?$/.test(value))) {
        throw new Error("Use Name and Qty headers for spreadsheets with extra columns. Check that counts are whole numbers.")
      } else {
        for (const value of row.filter(Boolean)) items.push(parseLine(value))
      }
    }
  }
  if (!items.length) throw new Error("Add at least one component to your list.")
  if (items.length > MAX_ITEMS) throw new Error("Please split the list into groups of up to " + MAX_ITEMS + " parts.")
  return items
}

export function parseList(text: string) {
  if (text.length > 100_000 || text.includes("\0") || text.includes("\uFFFD")) {
    throw new Error("Use a UTF-8 text file with up to 100,000 characters.")
  }
  const delimiter = text.includes("\t") ? "\t" : text.includes(";") && !text.includes(",") ? ";" : ","
  const { data, errors } = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: "greedy" })
  if (errors.length) throw new Error("Check the quotation marks and columns in your file.")
  return parseRows(data)
}

export async function readListFile(file: File) {
  if (file.size > 1024 * 1024) throw new Error("Choose a file up to 1 MB.")
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile, readSheetNames } = await import("read-excel-file")
    if ((await readSheetNames(file)).length !== 1) {
      throw new Error("Use a workbook with one sheet, or paste the rows from each sheet together.")
    }
    return parseRows(await readXlsxFile(file))
  }
  if (!/\.(txt|csv|tsv)$/i.test(file.name)) throw new Error("Choose a TXT, CSV, TSV or XLSX file.")
  return parseList(await file.text())
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
}

// Suggestions only. Never silently replace a requested part with a different SKU.
export function catalogLookup(catalog: { name: string }[]) {
  const names = catalog.map(({ name }) => ({ name, key: " " + normalize(name) + " " }))
    .sort((a, b) => a.key.length - b.key.length)
  return (query: string) => {
    const key = normalize(query)
    if (key.length < 3) return undefined
    const term = " " + key + " "
    // A board name can also appear in accessory, kit and bundle titles.
    // Prefer products that start with the requested name.
    const matches = (item: typeof names[number]) => item.key.includes(term) &&
      !/\b(?:kits?|combos?|cases?|cables?|shields?|holders?|enclosures?)\b/.test(item.key.replace(term, " "))
    return names.find(item => item.key.startsWith(term) && matches(item))?.name ??
      names.find(matches)?.name
  }
}
