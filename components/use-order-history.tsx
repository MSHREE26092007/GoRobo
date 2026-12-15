"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/components/auth-context"
import { getLocalOrders, mergeServerOrders, type Order } from "@/lib/orders-local"

type History = {
  owner: string | null
  orders: Order[]
  error?: string
}

export function useOrderHistory() {
  const { user, isLoading, refreshSession } = useAuth()
  const owner = user?.uid ?? null
  const [history, setHistory] = useState<History>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (isLoading) return
    let active = true
    let pending: AbortController | undefined

    async function reconcileSession() {
      setHistory({ owner, orders: [], error: "Your session changed. Refresh your orders to continue." })
      await refreshSession()
    }

    async function refresh() {
      if (pending) return
      // The auth context switches the in-memory cache before publishing a new user.
      const local = getLocalOrders()
      if (!owner) {
        setHistory({ owner, orders: local })
        return
      }

      const controller = new AbortController()
      pending = controller
      const timer = setTimeout(() => controller.abort(), 15000)
      try {
        const response = await fetch("/api/orders?scope=mine", {
          cache: "no-store",
          signal: controller.signal,
        })
        if (!active) return
        if (response.status === 401) {
          await reconcileSession()
          return
        }
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (!active) return
        if (!data.success || !Array.isArray(data.orders)) throw new Error()
        if (data.owner !== owner) {
          await reconcileSession()
          return
        }
        setHistory({ owner, orders: mergeServerOrders<Order>(data.orders, local) })
      } catch {
        if (active) {
          setHistory(previous => ({
            owner,
            orders: previous?.owner === owner ? previous.orders : local,
            error: "We couldn't refresh your orders. Saved details may be out of date.",
          }))
        }
      } finally {
        clearTimeout(timer)
        pending = undefined
      }
    }

    void refresh()
    window.addEventListener("focus", refresh)
    window.addEventListener("online", refresh)
    return () => {
      active = false
      pending?.abort()
      window.removeEventListener("focus", refresh)
      window.removeEventListener("online", refresh)
    }
  }, [owner, isLoading, attempt, refreshSession])

  const current = history?.owner === owner ? history : undefined
  const notice = current?.error && (
    <div role="alert" className="mb-4 rounded-xl border border-amber-500/40 p-4 text-sm">
      {current.error}{" "}
      <button className="font-bold underline" onClick={() => setAttempt(value => value + 1)}>
        Retry
      </button>
    </div>
  )
  return { orders: current?.orders ?? [], loadingOrders: !current, notice }
}
