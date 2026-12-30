"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  ChevronRight,
  Info,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  Radio,
  Sun,
  User,
  X,
} from "lucide-react"
import { useTheme } from "@amazecontinuityprojects/amazeui"
import {
  CONTACT_EMAIL,
  WHATSAPP_CHANNEL_URL,
  buildGeneralInquiryUrl,
} from "@/lib/contact"
import {
  ACCOUNT_NAV_ITEMS,
  MOBILE_BOTTOM_TABS,
  SHOP_NAV_ITEMS,
  CATEGORY_HEADING_ICONS,
} from "@/lib/navigation"
import { animateThemeCircularExpansion } from "@/components/theme-switcher"
import { GoRoboLogo } from "@/components/gorobo-logo"
import { useCart } from "@/components/cart-context"
import { useAuth } from "@/components/auth-context"
import { useCatalog } from "@/components/catalog-context"
import { useCategoryMenu } from "@/components/use-category-menu"
import { MenuSearch } from "@/components/menu-search"

/** Mobile bottom navigation bar and slide-over menu drawer (`< md`). */
function CategoryCount({ count }: { count: number }) {
  return (
    <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
      {count}
    </span>
  )
}

export function MobileNavigation() {
  const { activeCategory, setActiveCategory, showCategory, setSearchQuery, isMobileMenuOpen, setMobileMenuOpen } =
    useCatalog()
  const { count: cartCount } = useCart()
  const { user, isAuthenticated, openAuthModal, signOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const categoryMenu = useCategoryMenu()
  const router = useRouter()
  const pathname = usePathname()
  const [mounted, setMounted] = useState(false)
  const drawerRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Close drawer automatically on route transitions.
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [pathname, setMobileMenuOpen])

  // Lock background scroll, trap keyboard focus inside the drawer, and restore focus on close.
  useEffect(() => {
    if (!isMobileMenuOpen) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"

    const focusTimer = setTimeout(() => {
      closeButtonRef.current?.focus()
    }, 0)

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        setMobileMenuOpen(false)
        return
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => {
      clearTimeout(focusTimer)
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", handleKeyDown)
      previousFocusRef.current?.focus?.()
    }
  }, [isMobileMenuOpen, setMobileMenuOpen])

  const navigateTo = (href: string) => {
    setMobileMenuOpen(false)
    if (href === "/") {
      setSearchQuery("")
      setActiveCategory(null)
    }
    if (pathname !== href) {
      router.push(href)
    }
  }

  const selectCategory = (category: string | null) => {
    showCategory(category)
    if (pathname !== "/") router.push("/", { scroll: false })
  }

  const isDrawerRouteActive =
    pathname === "/cart" ||
    pathname === "/estimate" ||
    pathname === "/about" ||
    pathname?.startsWith("/dashboard")

  const currentTheme = theme ?? "dark"

  return (
    <>
      {/* Fixed Bottom Mobile Menu Bar (visible only below desktop md breakpoint) */}
      <nav
        aria-label="Mobile menu bar"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(0,0,0,0.22)]"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-stretch px-1">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon
            const isActive =
              tab.href === "/"
                ? pathname === "/" && !isMobileMenuOpen
                : pathname === tab.href && !isMobileMenuOpen

            return (
              <button
                key={tab.href}
                type="button"
                onClick={() => navigateTo(tab.href)}
                aria-label={tab.label}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-emerald-500"
                  />
                )}
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="truncate leading-none">{tab.shortLabel}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Open menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu-drawer"
            className={`relative flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              isMobileMenuOpen || isDrawerRouteActive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {(isMobileMenuOpen || isDrawerRouteActive) && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-emerald-500"
              />
            )}
            <span className="relative">
              {isMobileMenuOpen ? (
                <X className="size-5 shrink-0" aria-hidden="true" />
              ) : (
                <Menu className="size-5 shrink-0" aria-hidden="true" />
              )}
              {cartCount > 0 && !isMobileMenuOpen && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-2 inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground"
                >
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </span>
            <span className="truncate leading-none">Menu</span>
          </button>
        </div>
      </nav>

      {/* Slide-Over Full Navigation Drawer for Mobile (< md) */}
      {isMobileMenuOpen && (
        <div
          ref={drawerRef}
          id="mobile-menu-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="md:hidden fixed inset-0 z-[60] flex"
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close menu overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm cursor-pointer"
          />

          {/* Drawer Sheet */}
          <aside className="relative z-10 flex h-full w-[86vw] max-w-[340px] flex-col border-r border-border bg-background text-foreground shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-border/80 px-4 py-3.5">
              <button
                type="button"
                onClick={() => navigateTo("/")}
                aria-label="Go RoBo — back to the catalog"
                className="cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <GoRoboLogo className="h-6 w-auto" />
              </button>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-secondary/60 text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                <X className="size-4.5" aria-hidden="true" />
              </button>
            </div>

            <div className="shrink-0 border-b border-border/80 px-4 py-3">
              <MenuSearch id="mobile-menu-product-search" />
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {/* Account & Orders */}
              <section aria-label="Account and Orders">
                <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Account &amp; Orders
                </p>
                {isAuthenticated ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/40 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {user?.name || "Customer"}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {user?.phone ? `+91 ${user.phone}` : user?.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          signOut()
                          setMobileMenuOpen(false)
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-red-500 hover:bg-red-500/20 cursor-pointer shrink-0"
                      >
                        <LogOut className="size-3.5" aria-hidden="true" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                    <div className="space-y-1 pt-1">
                      {ACCOUNT_NAV_ITEMS.map((item) => {
                        const Icon = item.icon
                        const active = pathname === item.href
                        return (
                          <button
                            key={item.href}
                            type="button"
                            onClick={() => navigateTo(item.href)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold"
                                : "text-foreground/90 hover:bg-secondary/70"
                            }`}
                          >
                            <span className="flex items-center gap-3">
                              <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                              <span>{item.label}</span>
                            </span>
                            <ChevronRight className="size-4 text-muted-foreground/60" aria-hidden="true" />
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      openAuthModal()
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 transition-colors hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <User className="size-4.5 text-primary" aria-hidden="true" />
                      <span>Sign In (Google / OTP)</span>
                    </span>
                    <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">
                      Google
                    </span>
                  </button>
                )}
              </section>

              {/* Shop */}
              <section aria-label="Shop">
                <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Shop
                </p>
                <div className="space-y-1">
                  {SHOP_NAV_ITEMS.map((item) => {
                    const Icon = item.icon
                    const active =
                      item.href === "/"
                        ? pathname === "/" && activeCategory === null
                        : pathname === item.href
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() =>
                          item.href === "/"
                            ? selectCategory(null)
                            : navigateTo(item.href)
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold"
                            : "text-foreground/90 hover:bg-secondary/70"
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`size-4.5 shrink-0 ${item.iconClassName ?? ""}`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.isCart ? (
                          cartCount > 0 ? (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                              {cartCount > 99 ? "99+" : cartCount}
                            </span>
                          ) : null
                        ) : item.badge ? (
                          <span className={item.badgeClassName}>{item.badge}</span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </section>

              {/* Hardware Categories */}
              <section aria-label="Categories">
                <div className="flex items-center justify-between px-2 pb-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Categories{categoryMenu.hasRealCounts ? ` (${categoryMenu.total})` : ""}
                  </p>
                  {activeCategory !== null && (
                    <button
                      type="button"
                      onClick={() => selectCategory(null)}
                      className="text-[11px] font-semibold text-emerald-500 hover:underline cursor-pointer"
                    >
                      Clear filter
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  {categoryMenu.groups.map((group) => {
                    const Icon = CATEGORY_HEADING_ICONS[group.title]
                    const expanded = categoryMenu.isOpen(group.title)
                    return (
                      <div key={group.title}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => categoryMenu.toggle(group.title)}
                          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                            !expanded && categoryMenu.holdsActive(group)
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "text-foreground/85 hover:bg-secondary/70"
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon className="size-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">{group.title}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {categoryMenu.hasRealCounts && <CategoryCount count={group.count} />}
                            <ChevronRight
                              className={`size-4 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none ${expanded ? "rotate-90" : ""}`}
                              aria-hidden="true"
                            />
                          </span>
                        </button>
                        {expanded && (
                          <div role="group" aria-label={group.title} className="mb-1 ml-5 border-l border-border pl-2">
                            {group.categories.map(({ name, count }) => (
                              <button
                                key={name}
                                type="button"
                                onClick={() => selectCategory(name)}
                                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                                  pathname === "/" && activeCategory === name
                                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold"
                                    : "text-foreground/85 hover:bg-secondary/70"
                                }`}
                              >
                                <span className="leading-snug">{name}</span>
                                {categoryMenu.hasRealCounts && <CategoryCount count={count} />}
                              </button>
                            ))}
                            {categoryMenu.isLoading && (
                              <p className="px-3 py-2 text-xs text-muted-foreground">Loading more categories…</p>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Support & About */}
              <section aria-label="Support and About">
                <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Support &amp; Info
                </p>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      window.open(buildGeneralInquiryUrl(), "_blank", "noopener,noreferrer")
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground/90 hover:bg-secondary/70 cursor-pointer"
                  >
                    <MessageCircle className="size-4.5 text-emerald-500" aria-hidden="true" />
                    <span>WhatsApp Support</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      window.open(WHATSAPP_CHANNEL_URL, "_blank", "noopener,noreferrer")
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground/90 hover:bg-secondary/70 cursor-pointer"
                  >
                    <Radio className="size-4.5 text-cyan-500" aria-hidden="true" />
                    <span>Join Channel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      window.open(`mailto:${CONTACT_EMAIL}`)
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground/90 hover:bg-secondary/70 cursor-pointer"
                  >
                    <Mail className="size-4.5" aria-hidden="true" />
                    <span>Email Us</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo("/about")}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium cursor-pointer ${
                      pathname === "/about"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-foreground/90 hover:bg-secondary/70"
                    }`}
                  >
                    <Info className="size-4.5" aria-hidden="true" />
                    <span>About Go RoBo</span>
                  </button>
                </div>
              </section>
            </div>

            {/* Footer: Theme & Contact */}
            <div className="border-t border-border/80 px-4 py-3 space-y-2.5 bg-background/95">
              {mounted && (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-secondary/70 p-1">
                  <button
                    type="button"
                    onClick={(e) => animateThemeCircularExpansion(e, "light", setTheme)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      currentTheme === "light"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Sun className="size-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => animateThemeCircularExpansion(e, "dark", setTheme)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      currentTheme === "dark"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Moon className="size-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </button>
                </div>
              )}
              <p className="truncate text-center text-[11px] text-muted-foreground">
                {CONTACT_EMAIL}
              </p>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
