const fingerprint = Deno.env.get("GOROBO_ORDER_MIRROR_SHA256")

Deno.serve(async req => {
  if (!fingerprint || Deno.env.get("SUPABASE_URL") !== "https://iftjfycerfievnxmosjy.supabase.co") return new Response(null, { status: 503 })
  if (req.method !== "POST") return new Response(null, { status: 405 })
  const token = req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if (!token) return new Response(null, { status: 401 })
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))
  const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("")
  if (digest !== fingerprint) return new Response(null, { status: 403 })

  const rows = await req.json().catch(() => null)
  if (!Array.isArray(rows) || !rows.length || rows.length > 25 ||
      rows.some(row => !row?.id || !/^[0-9]+$/.test(String(row.sync_revision)))) {
    return new Response(null, { status: 400 })
  }
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!key) return new Response(null, { status: 503 })
  const result = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/gorobo_orders?on_conflict=id", {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
  })
  if (!result.ok) return new Response(null, { status: 502 })
  return Response.json({ accepted: rows.length })
})
