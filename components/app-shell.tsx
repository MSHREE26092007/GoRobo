"use client"

import { usePathname } from "next/navigation"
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
import { VoiceAgentProvider } from "@/components/voice/VoiceAgentContext"
import { FloatingVoiceButton } from "@/components/voice/FloatingVoiceButton"

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { activeCategory, setActiveCategory, isSidebarOpen, setSidebarOpen } = useCatalog()

  if (pathname?.startsWith("/admin")) {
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
        onSelectCategory={setActiveCategory}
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
                    <ShellInner>{children}</ShellInner>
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
