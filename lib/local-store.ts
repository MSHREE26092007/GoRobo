import fs from "fs"
import os from "os"
import path from "path"

export interface LocalStorePaths {
  primary: string
  tmp: string
}

let defaultVitestDir: string | null = null

function getDefaultVitestDir(): string {
  if (!defaultVitestDir) {
    const workerKey = process.env.VITEST_WORKER_ID || process.env.VITEST_POOL_ID || String(process.pid)
    defaultVitestDir = path.join(os.tmpdir(), `gorobo-vitest-${process.pid}-${workerKey}`)
    process.once("exit", () => {
      if (!defaultVitestDir) return
      try {
        fs.rmSync(defaultVitestDir, { recursive: true, force: true })
      } catch {
        // Ignore cleanup errors during process teardown
      }
    })
  }
  return defaultVitestDir
}

/**
 * Resolves the authoritative primary path under `data/` and ephemeral fallback path in `os.tmpdir()`.
 * When running under Vitest, redirects both paths into `GOROBO_TEST_DATA_DIR` or an isolated per-worker temp directory.
 */
export function resolveLocalStorePaths(primaryFileName: string, tmpFileName: string): LocalStorePaths {
  const testDir = process.env.VITEST
    ? process.env.GOROBO_TEST_DATA_DIR?.trim() || getDefaultVitestDir()
    : ""
  if (testDir) {
    return {
      primary: path.join(testDir, primaryFileName),
      tmp: path.join(testDir, "tmp", tmpFileName),
    }
  }
  return {
    primary: path.join(process.cwd(), "data", primaryFileName),
    tmp: path.join(os.tmpdir(), tmpFileName),
  }
}

/**
 * Reads a JSON store, distinguishing a missing store from an intentionally empty array/object.
 * Checks `tmp` before `primary` so an updated fallback on read-only filesystems is never masked by a stale bundled file;
 * writing to a writable `primary` retires any stale `tmp` snapshot.
 */
export function readJsonStore<T>(
  paths: LocalStorePaths,
  fallback: T,
  validate?: (val: unknown) => val is T
): { exists: boolean; data: T } {
  const candidates: Array<{ data: T; mtimeMs: number; priority: number }> = []
  for (const [idx, file] of [paths.tmp, paths.primary].entries()) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const parsed: unknown = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
        if (!validate || validate(parsed)) {
          const stat = fs.statSync(/*turbopackIgnore: true*/ file)
          candidates.push({
            data: parsed as T,
            mtimeMs: Number.isFinite(stat.mtimeMs) ? stat.mtimeMs : 0,
            priority: idx === 0 ? 1 : 0,
          })
        }
      }
    } catch {
      // Try next fallback location
    }
  }
  if (candidates.length > 0) {
    // Prefer the most recently modified valid snapshot so a stale tmp copy left after unlink failure never masks primary
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs || b.priority - a.priority)
    return { exists: true, data: candidates[0].data }
  }
  return { exists: false, data: fallback }
}

/**
 * Persists JSON to `primary` and retires any stale `tmp` snapshot, or falls back to `tmp`.
 * Returns true if durable disk persistence succeeded (primary with retired tmp, or tmp fallback).
 */
export function writeJsonStore(
  paths: LocalStorePaths,
  value: unknown,
  options: { required?: boolean } = {}
): boolean {
  const payload = JSON.stringify(value, null, 2)
  let primaryErr: unknown = null

  try {
    const dir = path.dirname(paths.primary)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ paths.primary, payload, "utf-8")
    // Retire stale /tmp fallback once primary directory accepts the latest write
    if (fs.existsSync(/*turbopackIgnore: true*/ paths.tmp)) {
      try {
        fs.unlinkSync(/*turbopackIgnore: true*/ paths.tmp)
      } catch (unlinkErr) {
        // If unlinking stale tmp fails, overwrite it with the latest snapshot so reads stay consistent
        try {
          fs.writeFileSync(/*turbopackIgnore: true*/ paths.tmp, payload, "utf-8")
        } catch (syncTmpErr) {
          if (options.required) {
            throw syncTmpErr instanceof Error ? syncTmpErr : unlinkErr
          }
          return false
        }
      }
    }
    return true
  } catch (err) {
    primaryErr = err
  }

  try {
    const tmpDir = path.dirname(paths.tmp)
    if (!fs.existsSync(/*turbopackIgnore: true*/ tmpDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ tmpDir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ paths.tmp, payload, "utf-8")
    return true
  } catch (tmpErr) {
    if (options.required) {
      throw tmpErr instanceof Error ? tmpErr : new Error(String(primaryErr || tmpErr))
    }
    return false
  }
}
