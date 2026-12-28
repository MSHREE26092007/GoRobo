"use client"

import Link from "next/link"
import { useMemo, useRef, useState, type FormEvent } from "react"
import {
  ArrowLeft, ArrowRight, Check, CircleCheck, FileUp, ListChecks, Plus, Send, Trash2,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { useCatalog } from "@/components/catalog-context"
import { catalogLookup, parseList, readListFile } from "@/lib/component-list"
import { contactSchema, MAX_ITEMS, MAX_NAME, MAX_QTY, type RequestedPart } from "@/lib/component-request"

const example = "2 x Arduino Uno\nHC-SR04 x 3\n10 x 220 ohm resistor"
const field = "w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-emerald-500"
const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
const accent = "font-semibold text-emerald-800 dark:text-emerald-300"

type Line = RequestedPart & { key: number }

export function ComponentListForm() {
  const { user } = useAuth()
  const { items } = useCatalog()
  const lookup = useMemo(() => catalogLookup(items), [items])
  const nextKey = useRef(0)
  const lastAttempt = useRef<{ body: string; id: string } | null>(null)
  const [source, setSource] = useState("")
  const [rows, setRows] = useState<Line[]>([])
  const [customer, setCustomer] = useState<string>()
  const [reply, setReply] = useState<string>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [receipt, setReceipt] = useState("")
  const customerName = customer ?? user?.name ?? ""
  const contact = reply ?? (user?.phone || user?.email || "")

  function review(parts: RequestedPart[]) {
    setRows(parts.map(part => ({ ...part, key: nextKey.current++ })))
    setError("")
    window.scrollTo(0, 0)
  }

  async function importFile(file: File) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const parts = await readListFile(file)
      review(parts)
    } catch (err) {
      setError(err instanceof Error && !/\.xlsx$/i.test(file.name) ? err.message :
        "We couldn’t read this workbook. Use one sheet under 1 MB with Name and Qty columns, or paste the rows below.")
    } finally {
      setBusy(false)
    }
  }

  function edit(key: number, value: Partial<RequestedPart>) {
    setRows(list => list.map(row => row.key === key ? { ...row, ...value } : row))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!rows.length) {
      try {
        review(parseList(source))
      } catch (err) {
        setError(err instanceof Error ? err.message : "Check your list and try again.")
      }
      return
    }
    if (!contactSchema.safeParse(contact).success) {
      setError("Use a valid email, 10-digit Indian mobile number or international number with a + prefix.")
      return
    }
    if (!customerName.trim() || rows.some(row => !row.name.trim())) {
      setError("Fill in your name and each component name.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const payload = {
        customerName: customerName.trim(),
        contact: contact.trim(),
        items: rows.map(({ name, quantity }) => ({ name: name.trim(), quantity })),
      }
      const body = JSON.stringify(payload)
      if (lastAttempt.current?.body !== body) lastAttempt.current = { body, id: crypto.randomUUID() }
      const { id } = lastAttempt.current
      const res = await fetch("/api/component-requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, id }), signal: AbortSignal.timeout(20_000),
      })
      const result = await res.json()
      if (!res.ok || result.id !== id) {
        setError(result.error || "We couldn’t confirm your request. Please try again.")
        return
      }
      setReceipt(id.slice(0, 8).toUpperCase())
      window.scrollTo(0, 0)
    } catch {
      setError("We couldn’t confirm your request. Check your connection and retry here.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pb-20 pt-4 sm:px-8 sm:pt-10">
      <Link href="/" className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground sm:mb-6">
        <ArrowLeft className="size-4" /> Back to shop
      </Link>
      {receipt ? (
        <section role="status" className="rounded-3xl border bg-card p-8 text-center shadow-sm">
          <CircleCheck className="mx-auto size-12 text-emerald-600" />
          <h1 className="mt-4 text-3xl font-bold">List received</h1>
          <p className="mt-3">Your reference is <strong className="font-mono">#{receipt}</strong>.</p>
          <p className="mx-auto my-5 max-w-md text-muted-foreground">
            We’ll check your {rows.length === 1 ? "component" : "components"} and reply by {contact.includes("@") ? "email" : "WhatsApp"}. No order has been placed.
          </p>
          <button type="button" className={primary} onClick={() => {
            setRows([]); setSource(""); setReceipt(""); lastAttempt.current = null
          }}>Send another list <ArrowRight className="size-4" /></button>
        </section>
      ) : (
        <form onSubmit={submit}>
          <div className={"mb-3 flex items-center gap-2 text-xs uppercase tracking-widest " + accent}>
            <ListChecks className="size-5" /> Component request
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {rows.length ? "Check your list" : "Send your whole list"}
          </h1>
          <p className="mb-4 mt-2 text-muted-foreground sm:mb-6">
            {rows.length ? "Edit any names or quantities before sending. We’ll check unlisted parts too." :
              "Share the parts you need in one go. Our team will check availability and get back to you."}
          </p>
          <fieldset disabled={busy} className="min-w-0 space-y-4 rounded-3xl border bg-card p-4 shadow-sm sm:space-y-5 sm:p-6">
            {!rows.length ? (
              <>
                <label className={"relative flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-3 py-5 text-center transition focus-within:ring-2 focus-within:ring-emerald-600 sm:py-7 " +
                  (dragging ? "border-emerald-600 bg-emerald-500/15" : "border-emerald-600/40 bg-emerald-500/5 hover:bg-emerald-500/10")}
                  onDragOver={e => { e.preventDefault(); setDragging(true) }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={e => {
                    e.preventDefault()
                    setDragging(false)
                    if (e.dataTransfer.files.length !== 1) return setError("Drop one file at a time.")
                    void importFile(e.dataTransfer.files[0])
                  }}>
                  <input type="file" accept=".txt,.csv,.tsv,.xlsx" aria-label="Upload a list" className="sr-only"
                    onChange={e => {
                      const file = e.target.files?.[0]
                      e.target.value = ""
                      if (file) void importFile(file)
                    }} />
                  <FileUp className="mb-3 size-7 text-emerald-600" />
                  <span className={accent}>{busy ? "Reading file…" : "Upload a list"}</span>
                  <span className="mt-1 text-sm text-muted-foreground">TXT, CSV, TSV or Excel (.xlsx) · Up to 1 MB</span>
                  <span className="mt-1 text-xs text-muted-foreground">For spreadsheets, use one sheet with Name and Qty columns.</span>
                </label>
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <label htmlFor="list-text" className="font-semibold">Or paste your list</label>
                    <button type="button" className={accent} onClick={() => { setSource(example); setError("") }}>Try an example</button>
                  </div>
                  <textarea id="list-text" rows={4} className={field + " resize-y leading-relaxed sm:min-h-40"} placeholder={example}
                    value={source} onChange={e => setSource(e.target.value)} />
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">One part per line, up to {MAX_ITEMS} parts. We use 1 when the quantity is missing.</p>
                </div>
                <button className={primary + " w-full"} disabled={!source.trim()}>Review list <ArrowRight className="size-4" /></button>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between border-b pb-3 text-sm">
                  <strong>{rows.length} {rows.length === 1 ? "component" : "components"}</strong>
                  <button type="button" className={accent} onClick={() => { setRows([]); setError("") }}>Change source</button>
                </div>
                <div className="space-y-3">
                  <div className="grid grid-cols-[1fr_4.75rem_2rem] gap-2 text-xs font-semibold text-muted-foreground">
                    <span>Component name</span><span>Qty</span>
                  </div>
                  {rows.map(({ key, name, quantity }, i) => (
                    <PartRow key={key} name={name} quantity={quantity} index={i} lookup={lookup}
                      edit={value => edit(key, value)}
                      remove={rows.length > 1 ? () => setRows(list => list.filter(row => row.key !== key)) : undefined} />
                  ))}
                  {rows.length < MAX_ITEMS && <button type="button" className={"flex items-center gap-1 py-2 text-sm " + accent}
                    onClick={() => setRows([...rows, { name: "", quantity: 1, key: nextKey.current++ }])}>
                    <Plus className="size-4" /> Add a part
                  </button>}
                </div>
                <div className="grid gap-4 border-t pt-5 text-sm font-semibold sm:grid-cols-2">
                  <label>Your name
                    <input autoComplete="name" required maxLength={120} className={field + " mt-2 font-normal"}
                      value={customerName} onChange={e => setCustomer(e.target.value)} />
                  </label>
                  <label>WhatsApp number or email
                    <input required maxLength={254} className={field + " mt-2 font-normal"}
                      value={contact} onChange={e => setReply(e.target.value)} />
                  </label>
                </div>
                <button className={primary + " w-full"}><Send className="size-4" /> {busy ? "Sending…" : "Send whole list"}</button>
              </>
            )}
            {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>}
          </fieldset>
          <p className="mx-auto mt-4 max-w-md text-center text-xs leading-relaxed text-muted-foreground">
            Only the reviewed list and your contact details go to Go RoBo. Your file stays on this device. Sending a list doesn’t place an order.
          </p>
        </form>
      )}
    </main>
  )
}

function PartRow({ name, quantity, index, lookup, edit, remove }: RequestedPart & {
  index: number
  lookup: (name: string) => string | undefined
  edit: (part: Partial<RequestedPart>) => void
  remove?: () => void
}) {
  const match = useMemo(() => lookup(name), [lookup, name])
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_4.75rem_2rem] items-center gap-2">
      <input aria-label={`Component ${index + 1}`} required maxLength={MAX_NAME} className={field}
        value={name} onChange={e => edit({ name: e.target.value })} />
      <input aria-label={`Quantity ${index + 1}`} type="number" inputMode="numeric" required min={1} max={MAX_QTY} className={field}
        value={quantity || ""} onChange={e => edit({ quantity: Number(e.target.value) })} />
      <button type="button" aria-label={`Remove part ${index + 1}`} disabled={!remove} onClick={remove}
        className="grid h-11 place-items-center text-muted-foreground hover:text-red-600 disabled:invisible"><Trash2 className="size-4" /></button>
      {name && <div className="col-span-full text-xs leading-relaxed text-muted-foreground">
        {match === name ? <span className={"flex items-center gap-1 " + accent}><Check className="size-3" /> In catalog</span> :
          match && match.length <= MAX_NAME ? (
            <button type="button" className="text-left break-words" onClick={() => edit({ name: match })}>
              Use catalog name · <span className={accent}>{match}</span>
            </button>
          ) : "We’ll check this part manually."}
      </div>}
    </div>
  )
}
