"use client"

import { useEffect, useMemo, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  Bot,
  Box,
  BrainCircuit,
  Camera,
  ChevronRight,
  CircuitBoard,
  CodeXml,
  Info,
  LayoutGrid,
  ListPlus,
  Mail,
  MessageCircle,
  Package,
  Radio,
  Receipt,
  Search,
  ShoppingCart,
  Truck,
  User,
} from "lucide-react"

import {
  IconBadge,
  Sidebar,
  SidebarContent,
  SidebarExpandButton,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItem,
  SidebarThemeControl,
  Text,
  useSidebar,
  useTheme,
  View,
} from "@amazecontinuityprojects/amazeui"
import {
  CATEGORY_HEADING_ICONS,
} from "@/lib/navigation"
import {
  CONTACT_EMAIL,
  CONTACT_PHONE,
  WHATSAPP_CHANNEL_URL,
  buildGeneralInquiryUrl,
} from "@/lib/contact"
import { animateThemeCircularExpansion } from "@/components/theme-switcher"
import { GoRoboLogo } from "@/components/gorobo-logo"
import { useCart } from "@/components/cart-context"
import { useAuth } from "@/components/auth-context"
import { useCatalog } from "@/components/catalog-context"
import { useCategoryMenu } from "@/components/use-category-menu"
import { MenuSearch } from "@/components/menu-search"

type SiteSidebarProps = {
  activeCategory: string | null
  isOpen: boolean
  onOpenChange: (open: boolean) => void
}

function SidebarLogo() {
  const { isOpen } = useSidebar()
  const router = useRouter()
  if (!isOpen) return null
  return (
    <button
      type="button"
      onClick={() => router.push("/")}
      aria-label="Go RoBo — back to the catalog"
      className="flex cursor-pointer items-center px-1 py-1 rounded-xl text-left transition-opacity hover:opacity-80"
    >
      <GoRoboLogo className="h-6 w-auto" />
    </button>
  )
}

function SidebarGroupRow({ children }: { children: React.ReactNode }) {
  const { isOpen } = useSidebar()
  return <SidebarGroup className={isOpen ? "" : "items-center"}>{children}</SidebarGroup>
}

function CategoryCount({ count }: { count: number }) {
  return (
    <span className="rounded-full bg-sidebar-accent px-1.5 py-0.5 text-[10px] font-semibold text-sidebar-foreground/60">
      {count}
    </span>
  )
}

function SidebarHeaderRow({ onExpand }: { onExpand: () => void }) {
  const { isOpen } = useSidebar()
  return (
    <div
      className={`flex items-center gap-2 ${
        isOpen ? "justify-between" : "justify-center"
      }`}
    >
      <SidebarLogo />
      <SidebarExpandButton onClick={onExpand} />
    </div>
  )
}

function SidebarSearch({ onExpand }: { onExpand: () => void }) {
  const { isOpen } = useSidebar()
  const [focusSearch, setFocusSearch] = useState(false)

  if (isOpen) {
    return <MenuSearch id="sidebar-product-search" autoFocus={focusSearch} />
  }

  return (
    <button
      type="button"
      aria-label="Open product search"
      title="Search products"
      onClick={() => {
        setFocusSearch(true)
        onExpand()
      }}
      className="mx-auto flex size-10 cursor-pointer items-center justify-center rounded-xl border border-sidebar-border bg-sidebar-accent/50 text-sidebar-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Search className="size-5" aria-hidden="true" />
    </button>
  )
}

function SidebarFooterContent({
  theme,
  onThemeChange,
}: {
  theme: string
  onThemeChange: (next: string) => void
}) {
  const { isOpen } = useSidebar()
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  return (
    <>
      {mounted && <SidebarThemeControl theme={theme} onThemeChange={onThemeChange} />}
      {isOpen && (
        <View className="mt-3 flex flex-col gap-0.5 px-0.5">
          <Text className="text-[10px] font-semibold tracking-wider text-sidebar-foreground/60 uppercase">
            SHREE GROUPS OF COMPANIES
          </Text>
          <Text className="text-[11px] text-sidebar-foreground/50">{CONTACT_PHONE}</Text>
          <Text className="truncate text-[11px] text-sidebar-foreground/50">{CONTACT_EMAIL}</Text>
        </View>
      )}
    </>
  )
}

export function SiteSidebar({
  activeCategory,
  isOpen,
  onOpenChange,
}: SiteSidebarProps) {
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const pathname = usePathname()
  const { count: cartCount } = useCart()
  const { user, isAuthenticated, openAuthModal, signOut } = useAuth()
  const { showCategory } = useCatalog()
  const categoryMenu = useCategoryMenu()

  const selectCategory = (category: string | null) => {
    showCategory(category)
    if (pathname !== "/") router.push("/", { scroll: false })
  }

  return (
    <Sidebar isOpen={isOpen} onOpenChange={onOpenChange} side="left">
      <SidebarHeader>
        <SidebarHeaderRow onExpand={() => onOpenChange(!isOpen)} />
        <div className="mt-3">
          <SidebarSearch onExpand={() => onOpenChange(true)} />
        </div>
      </SidebarHeader>

      <SidebarContent className="gorobo-sidebar-scroll">
        <SidebarGroupRow>
          <SidebarGroupLabel>Shop</SidebarGroupLabel>
          <SidebarItem
            icon={<LayoutGrid className="size-5" aria-hidden="true" />}
            label="All Products"
            isActive={pathname === "/" && activeCategory === null}
            onClick={() => selectCategory(null)}
          />
          <SidebarItem
            icon={<Box className="size-5 text-emerald-500" aria-hidden="true" />}
            label="3D View"
            isActive={pathname === "/3d-view"}
            onClick={() => router.push("/3d-view")}
          />
          <SidebarItem
            icon={<ListPlus className="size-5 text-emerald-500" aria-hidden="true" />}
            label="Send whole list"
            isActive={pathname === "/send-list"}
            onClick={() => router.push("/send-list")}
          />
          <SidebarItem
            icon={<Bot className="size-5 text-emerald-400" aria-hidden="true" />}
            label="Build Projects"
            isActive={pathname === "/projects"}
            rightElement={
              <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                Drones · Rovers · 3D
              </span>
            }
            onClick={() => router.push("/projects")}
          />
          <SidebarItem
            icon={<CircuitBoard className="size-5 text-cyan-400" aria-hidden="true" />}
            label="Project Simulator"
            isActive={pathname === "/simulator"}
            rightElement={
              <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-600 dark:text-cyan-400">
                Build · Buy
              </span>
            }
            onClick={() => router.push("/simulator")}
          />
          <SidebarItem
            icon={<CodeXml className="size-5 text-emerald-400" aria-hidden="true" />}
            label="Arduino IDE"
            isActive={pathname === "/arduino"}
            onClick={() => router.push("/arduino")}
          />
          <SidebarItem
            icon={<ShoppingCart className="size-5" aria-hidden="true" />}
            label="Shopping Cart"
            isActive={pathname === "/cart"}
            rightElement={
              cartCount > 0 ? (
                <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              ) : undefined
            }
            onClick={() => router.push("/cart")}
          />
          <SidebarItem
            icon={<Truck className="size-5" aria-hidden="true" />}
            label="Track Order"
            isActive={pathname === "/track"}
            rightElement={
              <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400">
                Status
              </span>
            }
            onClick={() => router.push("/track")}
          />
          <SidebarItem
            icon={<Package className="size-5 text-blue-400" aria-hidden="true" />}
            label="My Orders"
            isActive={pathname === "/dashboard/orders" || pathname === "/orders"}
            rightElement={
              <span className="rounded-full bg-blue-500/20 px-1.5 py-0.5 text-[9px] font-bold text-blue-600 dark:text-blue-400">
                Invoices
              </span>
            }
            onClick={() => router.push("/dashboard/orders")}
          />
          <SidebarItem
            icon={<Camera className="size-5 text-cyan-400" aria-hidden="true" />}
            label="Received Photos"
            isActive={pathname === "/received-photos"}
            rightElement={
              <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-600 dark:text-cyan-400">
                Kit Proof
              </span>
            }
            onClick={() => router.push("/received-photos")}
          />
          <SidebarItem
            icon={<BrainCircuit className="size-5" aria-hidden="true" />}
            label="AI Estimator"
            isActive={pathname === "/estimate"}
            rightElement={
              <span className="rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-500">AI</span>
            }
            onClick={() => router.push("/estimate")}
          />
        </SidebarGroupRow>

        <SidebarGroupRow>
          <SidebarGroupLabel>Account &amp; Orders</SidebarGroupLabel>
          {isAuthenticated ? (
            <div className="mb-2 px-3 py-2 rounded-xl bg-sidebar-accent/50 border border-sidebar-border/40 text-left">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground truncate max-w-[130px]">
                  {user?.name}
                </span>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="text-[10px] text-muted-foreground hover:text-rose-500 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">
                {user?.phone ? `+91 ${user.phone}` : user?.email}
              </span>
            </div>
          ) : (
            <SidebarItem
              icon={<User className="size-5 text-primary" aria-hidden="true" />}
              label="Sign In (Google / OTP)"
              onClick={openAuthModal}
              rightElement={
                <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  Google
                </span>
              }
            />
          )}
          {isAuthenticated && (
            <>
              <SidebarItem
                icon={<User className="size-5" aria-hidden="true" />}
                label="Dashboard"
                isActive={pathname === "/dashboard"}
                onClick={() => router.push("/dashboard")}
              />
              <SidebarItem
                icon={<Package className="size-5" aria-hidden="true" />}
                label="My Orders"
                isActive={pathname === "/dashboard/orders"}
                onClick={() => router.push("/dashboard/orders")}
              />
              <SidebarItem
                icon={<Receipt className="size-5" aria-hidden="true" />}
                label="Billing &amp; Addresses"
                isActive={pathname === "/dashboard/billing"}
                onClick={() => router.push("/dashboard/billing")}
              />
            </>
          )}
        </SidebarGroupRow>

        <SidebarGroupRow>
          <SidebarGroupLabel>Categories</SidebarGroupLabel>

          {categoryMenu.groups.map((group) => {
            const Icon = CATEGORY_HEADING_ICONS[group.title]
            const expanded = isOpen && categoryMenu.isOpen(group.title)
            return (
              <div key={group.title}>
                <SidebarItem
                  icon={<Icon className="size-5" aria-hidden="true" />}
                  label={group.title}
                  aria-expanded={expanded}
                  isActive={!expanded && categoryMenu.holdsActive(group)}
                  rightElement={
                    <span className="flex items-center gap-1.5">
                      {categoryMenu.hasRealCounts && <CategoryCount count={group.count} />}
                      <ChevronRight
                        className={`size-4 transition-transform duration-150 motion-reduce:transition-none ${expanded ? "rotate-90" : ""}`}
                        aria-hidden="true"
                      />
                    </span>
                  }
                  onClick={() => {
                    if (isOpen) return categoryMenu.toggle(group.title)
                    categoryMenu.open(group.title)
                    onOpenChange(true)
                  }}
                />
                {expanded && (
                  <div role="group" aria-label={group.title} className="mb-1 ml-5 border-l border-sidebar-border pl-1.5">
                    {group.categories.map(({ name, count }) => (
                      <SidebarItem
                        key={name}
                        label={<span className="block whitespace-normal leading-snug">{name}</span>}
                        isActive={activeCategory === name}
                        rightElement={categoryMenu.hasRealCounts && <CategoryCount count={count} />}
                        onClick={() => selectCategory(name)}
                      />
                    ))}
                    {categoryMenu.isLoading && (
                      <Text className="px-3 py-2 text-xs text-sidebar-foreground/60">Loading more categories…</Text>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </SidebarGroupRow>

        <SidebarGroupRow>
          <SidebarGroupLabel>Support</SidebarGroupLabel>
          <SidebarItem
            icon={<MessageCircle className="size-5" aria-hidden="true" />}
            label="WhatsApp"
            onClick={() =>
              window.open(buildGeneralInquiryUrl(), "_blank", "noopener,noreferrer")
            }
          />
          <SidebarItem
            icon={<Radio className="size-5" aria-hidden="true" />}
            label="Join Channel"
            onClick={() =>
              window.open(WHATSAPP_CHANNEL_URL, "_blank", "noopener,noreferrer")
            }
          />
          <SidebarItem
            icon={<Mail className="size-5" aria-hidden="true" />}
            label="Email"
            onClick={() => window.open(`mailto:${CONTACT_EMAIL}`)}
          />
        </SidebarGroupRow>

        <SidebarGroupRow>
          <SidebarGroupLabel>About</SidebarGroupLabel>
          <SidebarItem
            icon={<Info className="size-5" aria-hidden="true" />}
            label="About"
            onClick={() => router.push("/about")}
          />
        </SidebarGroupRow>
      </SidebarContent>

      <SidebarFooter className="rounded-b-[24px]">
        <SidebarFooterContent
          theme={theme ?? "dark"}
          onThemeChange={(next) => animateThemeCircularExpansion(null, next, setTheme)}
        />
      </SidebarFooter>
    </Sidebar>
  )
}
