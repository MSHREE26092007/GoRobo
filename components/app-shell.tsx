"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"
import { SHOP_NAV_ITEMS } from "@/lib/navigation"
import { CatalogProvider, useCatalog } from "@/components/catalog-context"
import { CartProvider } from "@/components/cart-context"
import { AuthProvider } from "@/components/auth-context"
import { FlyToCartProvider } from "@/components/motion/FlyToCartContext"
import { HoveredProductProvider } from "@/components/motion/HoveredProductContext"
import { ExpressModeProvider } from "@/components/motion/ExpressModeContext"
import { ElectricPinTrail } from "@/components/motion/ElectricPinTrail"
import { HardwareAssemblyCanvas } from "@/components/motion/HardwareAssemblyCanvas"
import { SiteSidebar } from "@/components/site-sidebar"
import { MobileNavigation } from "@/components/mobile-nav"
import { ChatBotWidget } from "@/components/ChatBotWidget"
import { AuthModal } from "@/components/AuthModal"
import { DeliveryLocationProvider } from "@/components/location/DeliveryLocationContext"
import { BlinkitLocationHeader } from "@/components/location/BlinkitLocationHeader"
import { LocationPickerModal } from "@/components/location/LocationPickerModal"
import { Viewer3DProvider } from "@/components/viewer-3d-context"
import { VoiceAgentProvider } from "@/components/voice/VoiceAgentContext"
import { FloatingVoiceButton } from "@/components/voice/FloatingVoiceButton"

/** Pages that need a sign-in are left out: they cannot be prepared for a visitor. */
const MENU_PAGES = SHOP_NAV_ITEMS.map((item) => item.href).filter((href) => !/^\/(?:dashboard|received-photos)/.test(href))

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { activeCategory, isSidebarOpen, setSidebarOpen } = useCatalog()

  const router = useRouter()
  const inShop = !pathname?.startsWith("/admin")

  // The menu's pages load ahead once the visitor's own page has settled, so a click opens them at once.
  useEffect(() => {
    if (!inShop || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    const wait = setTimeout(() => MENU_PAGES.forEach((href) => router.prefetch(href)), 2500)
    return () => clearTimeout(wait)
  }, [inShop, router])

  if (!inShop) {
    return (
      <>
        {children}
        <AuthModal />
      </>
    )
  }

  return (
    <div
      className={`gorobo-store min-h-screen bg-background pb-24 md:pb-24 transition-[padding] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
        isSidebarOpen ? "md:pl-[312px]" : "md:pl-[104px]"
      }`}
    >
      <ElectricPinTrail />
      <SiteSidebar
        activeCategory={activeCategory}
        isOpen={isSidebarOpen}
        onOpenChange={setSidebarOpen}
      />
      <MobileNavigation />
      <BlinkitLocationHeader />
      {children}
      <ChatBotWidget />
      <FloatingVoiceButton />
      <AuthModal />
      <LocationPickerModal />
    </div>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DeliveryLocationProvider>
        <CatalogProvider>
          <CartProvider>
            <VoiceAgentProvider>
              <FlyToCartProvider>
                <HoveredProductProvider>
                  <ExpressModeProvider>
                    <HardwareAssemblyCanvas />
                    <Viewer3DProvider>
                      <ShellInner>{children}</ShellInner>
                    </Viewer3DProvider>
                  </ExpressModeProvider>
                </HoveredProductProvider>
              </FlyToCartProvider>
            </VoiceAgentProvider>
          </CartProvider>
        </CatalogProvider>
      </DeliveryLocationProvider>
    </AuthProvider>
  )
}
