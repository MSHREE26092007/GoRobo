"use client"

import React, { createContext, useCallback, useContext, useEffect, useState } from "react"
import {
  getSupabase,
  signInWithGoogle as supabaseSignInWithGoogle,
  signOut as supabaseSignOut,
} from "@/lib/supabase"
import { clearLocalOrders, setActiveOrderCacheScope } from "@/lib/orders-local"

export interface Address {
  id: string
  tag: "Lab / College" | "Home" | "Work" | "Workshop"
  recipientName: string
  phone: string
  addressLine: string
  city: string
  state: string
  pincode: string
  landmark?: string
  mapsUrl?: string
  isDefault?: boolean
}

export interface UserProfile {
  uid: string
  name: string
  email: string
  phone?: string
  avatar_url: string
  created_at: string
  role?: "customer" | "delivery_agent" | "admin"
  addresses?: Address[]
}

interface AuthContextType {
  user: UserProfile | null
  isLoading: boolean
  isAuthenticated: boolean
  isAuthModalOpen: boolean
  openAuthModal: () => void
  closeAuthModal: () => void
  signInWithGoogle: () => Promise<{ error?: string }>
  sendPhoneOtp: (phone: string) => Promise<{ success: boolean; message?: string; devHint?: string; error?: string }>
  verifyPhoneOtp: (phone: string, otp: string, name?: string) => Promise<{ success: boolean; user?: UserProfile; error?: string }>
  signOut: () => Promise<void>
  refreshSession: () => Promise<void>
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>
  saveAddress: (address: Omit<Address, "id"> & { id?: string }) => Promise<Address | null>
  deleteAddress: (addressId: string) => Promise<boolean>
  setDefaultAddress: (addressId: string) => Promise<boolean>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// Clean up any legacy insecure localStorage auth keys on load
const LEGACY_AUTH_STORAGE_KEYS = ["gorobo_auth_user_session_v2", "gorobo-admin-session"]

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false)

  const openAuthModal = () => setIsAuthModalOpen(true)
  const closeAuthModal = () => setIsAuthModalOpen(false)

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      })
      if (!res.ok) {
        clearLocalOrders()
        setUser(null)
        return
      }
      const data = await res.json()
      if (data?.authenticated && data?.user) {
        const u = data.user
        setActiveOrderCacheScope(u.uid)
        setUser({
          uid: u.uid,
          name: u.name || "Go-RoBo Maker",
          email: u.email || "",
          phone: u.phone || undefined,
          avatar_url:
            u.avatarUrl ||
            `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(u.uid || "gorobo-maker")}`,
          created_at: new Date().toISOString(),
          role: u.role || "customer",
          addresses: Array.isArray(u.savedAddresses) ? u.savedAddresses : [],
        })
      } else {
        setActiveOrderCacheScope(null)
        setUser(null)
      }
    } catch {
      setActiveOrderCacheScope(null)
      setUser(null)
    }
  }, [])

  useEffect(() => {
    // Scrub any legacy insecure localStorage session/role records
    try {
      for (const k of LEGACY_AUTH_STORAGE_KEYS) {
        localStorage.removeItem(k)
      }
    } catch {
      // ignore storage access issues
    }

    let unsubscribe: (() => void) | undefined

    refreshSession().finally(() => {
      setIsLoading(false)
    })

    try {
      const supabase = getSupabase()
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(() => {
        refreshSession().catch(() => {})
      })
      unsubscribe = () => subscription.unsubscribe()
    } catch {
      // Supabase client env not configured
    }

    return () => {
      if (unsubscribe) unsubscribe()
    }
  }, [refreshSession])

  // ── Phone OTP Authentication (backed exclusively by httpOnly signed session cookies) ──
  const sendPhoneOtp = async (phone: string) => {
    try {
      const res = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "send-otp", phone }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || "Failed to send OTP" }
      }
      return { success: true, message: data.message, devHint: data.devHint }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Network error"
      return { success: false, error: message }
    }
  }

  const verifyPhoneOtp = async (phone: string, otp: string, name?: string) => {
    try {
      const res = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "verify-otp", phone, otp, name }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || "Verification failed" }
      }

      const verifiedUser: UserProfile = {
        ...data.user,
        role: "customer",
      }
      setActiveOrderCacheScope(verifiedUser.uid)
      setUser(verifiedUser)
      setIsAuthModalOpen(false)
      return { success: true, user: verifiedUser }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Network error"
      return { success: false, error: message }
    }
  }

  // ── Google OAuth Sign-In (prefers Direct Google OAuth 2.0 + Neon, falls back to Supabase if reachable) ──
  const signInWithGoogle = async (): Promise<{ error?: string }> => {
    setIsLoading(true)
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : ""
      const currentPath =
        typeof window !== "undefined" && window.location.pathname.startsWith("/dashboard")
          ? window.location.pathname
          : "/dashboard/orders"

      const statusRes = await fetch("/api/auth/google/status", {
        signal: AbortSignal.timeout(9000),
        cache: "no-store",
      }).catch(() => null)

      if (statusRes?.ok) {
        const status = (await statusRes.json().catch(() => null)) as {
          directGoogleConfigured?: boolean
          supabaseReachable?: boolean
        } | null

        if (status?.directGoogleConfigured) {
          if (typeof window !== "undefined") {
            window.location.href = `/api/auth/google?next=${encodeURIComponent(currentPath)}`
            return {}
          }
        }

        if (status?.supabaseReachable) {
          const { error } = (await supabaseSignInWithGoogle(`${origin}/auth/callback?next=${encodeURIComponent(currentPath)}`)) as {
            error?: { message?: string } | null
          }
          if (error) {
            return { error: error.message || "Google sign-in failed." }
          }
          return {}
        }

        return {
          error:
            "Google Sign-In is waiting for your Google Client ID & Secret in Admin (/admin -> Alerts & Google Auth).",
        }
      }

      // If /api/auth/google/status timed out or failed transiently, still prefer Direct Google OAuth
      // server-side (/api/auth/google validates Neon credentials directly without selecting Supabase blindly).
      if (typeof window !== "undefined") {
        window.location.href = `/api/auth/google?next=${encodeURIComponent(currentPath)}`
        return {}
      }

      return { error: "Google sign-in is currently unavailable." }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Google sign-in failed."
      return { error: message }
    } finally {
      setIsLoading(false)
    }
  }

  const signOut = async () => {
    try {
      await supabaseSignOut()
    } catch {
      // ignore
    }
    clearLocalOrders()
    setUser(null)
  }

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return
    try {
      const res = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "update-profile",
          phone: updates.phone || user.phone,
          name: updates.name || user.name,
          email: updates.email || user.email,
        }),
      })
      if (res.ok) {
        await refreshSession()
      }
    } catch {
      // keep state unchanged if server rejected
    }
  }

  // ── Saved Delivery Addresses Management (authenticated server persistence) ──
  const saveAddress = async (addressData: Omit<Address, "id"> & { id?: string }): Promise<Address | null> => {
    if (!user) return null
    try {
      const res = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "save-address",
          phone: user.phone || addressData.phone,
          address: addressData,
        }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        const saved: Address = data.address
        setUser((prev) => (prev ? { ...prev, addresses: data.addresses || [saved] } : prev))
        return saved
      }
    } catch (err) {
      console.warn("[saveAddress error]:", err)
    }
    return null
  }

  const deleteAddress = async (addressId: string): Promise<boolean> => {
    if (!user) return false
    try {
      const res = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "delete-address",
          phone: user.phone,
          addressId,
        }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                addresses: (prev.addresses || []).filter((a) => a.id !== addressId),
              }
            : prev
        )
        return true
      }
    } catch {
      // ignore
    }
    return false
  }

  const setDefaultAddress = async (addressId: string): Promise<boolean> => {
    if (!user) return false
    try {
      const res = await fetch("/api/auth/phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "set-default-address",
          phone: user.phone,
          addressId,
        }),
      })
      if (res.ok) {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                addresses: (prev.addresses || []).map((a) => ({
                  ...a,
                  isDefault: a.id === addressId,
                })),
              }
            : prev
        )
        return true
      }
    } catch {
      // ignore
    }
    return false
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        isAuthModalOpen,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        signOut,
        refreshSession,
        updateProfile,
        saveAddress,
        deleteAddress,
        setDefaultAddress,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
