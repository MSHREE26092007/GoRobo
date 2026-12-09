import * as nextServer from "next/server"

type NextAfterFn = (task: () => void | Promise<void>) => void

interface NextRequestContextStore {
  get?: () => { waitUntil?: (promise: Promise<unknown>) => void } | undefined
}

/**
 * Schedules non-blocking async work to run after the HTTP response is sent
 * via Next.js `after()` (or Vercel `waitUntil`), falling back safely
 * if invoked outside a Next.js request context (e.g., unit tests).
 */
export function scheduleAfterResponse(label: string, task: () => Promise<void>): void {
  const run = async () => {
    try {
      await task()
    } catch (err) {
      console.warn(`[after:${label}] Background task warning:`, err)
    }
  }

  const nextAfter = (nextServer as unknown as { after?: NextAfterFn }).after
  if (typeof nextAfter === "function") {
    try {
      nextAfter(run)
      return
    } catch {
      // Called outside Next.js request context; try waitUntil or fire-and-forget below.
    }
  }

  const reqCtx = (globalThis as Record<symbol, NextRequestContextStore | undefined>)[
    Symbol.for("@next/request-context")
  ]
  const waitUntil = reqCtx?.get?.()?.waitUntil
  if (typeof waitUntil === "function") {
    waitUntil(run())
    return
  }

  void run()
}
