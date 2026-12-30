// Go-RoBo-Services is the only hosted project allowed to receive app data.
// Never silently send an old project's credentials to a new destination.
export const GOROBO_SUPABASE_URL = "https://iftjfycerfievnxmosjy.supabase.co"

export function isSupabaseCloudConfigured() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "") === GOROBO_SUPABASE_URL
}

export function supabasePublicKey() {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
}

export function supabaseAuthConfig() {
  const key = supabasePublicKey()
  if (!isSupabaseCloudConfigured() || !key) return null
  return { url: GOROBO_SUPABASE_URL, key }
}

export function hasSupabaseSession(cookies: { name: string; value: string }[]) {
  const prefix = "sb-" + new URL(GOROBO_SUPABASE_URL).hostname.split(".")[0] + "-auth-token"
  return cookies.some(({ name, value }) => value && (name === prefix || name.startsWith(prefix + ".")))
}
