"use client"

import { useRouter } from "next/navigation"
import { Sparkles, ArrowRight, Truck } from "lucide-react"
import {
  AboutSection,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  PageHeader,
  Text,
  View,
} from "@amazecontinuityprojects/amazeui"
import { ResponsiveButton } from "@/components/responsive-button"
import { CartButton } from "@/components/cart-button"
import { BackButton } from "@/components/back-button"
import {
  AMAZE_CP_NAME,
  AMAZE_CP_TAGLINE,
  SITE_NAME,
  SITE_PLATFORM,
  SITE_TAGLINE,
  SITE_VERSION,
  SITE_LAST_UPDATED,
} from "@/lib/site"

export default function AboutPage() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-2 pb-4 sm:px-6">
          <PageHeader
            icon={
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
            }
            title="About"
            meta={
              <div className="flex items-center gap-2">
                <Badge variant="info" size="sm">
                  {SITE_VERSION}
                </Badge>
                <span className="hidden text-sm text-muted-foreground sm:inline">
                  About {SITE_NAME}
                </span>
              </div>
            }
            actions={
              <div className="flex items-center gap-2">
                <BackButton label="Back to the shop" onClick={() => router.push("/")} />
                <CartButton />
              </div>
            }
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <View className="flex flex-col gap-6">
          <AboutSection
            wordmarkLightSrc="/gorobodark.svg"
            wordmarkDarkSrc="/gorobolight.svg"
            tagline={SITE_TAGLINE}
            version={SITE_VERSION}
            buildNumber="2026.08"
            lastUpdated={SITE_LAST_UPDATED}
            platform={SITE_PLATFORM}
            credits="MADE WITH ❤️ BY SHREE GROUPS OF COMPANIES"
          />

          <Card>
            <CardHeader>
              <CardTitle>About SHREE GROUPS OF COMPANIES</CardTitle>
              <CardDescription>{AMAZE_CP_TAGLINE}</CardDescription>
            </CardHeader>
            <CardContent>
              <Text>
                {SITE_NAME} is built, powered, and operated by <span className="font-semibold">{AMAZE_CP_NAME}</span>.
                Our goal is to make discovering, prototyping, and sourcing robotics components, microcontrollers,
                sensors, and development kits frictionless for students, makers, and engineering teams.
              </Text>
            </CardContent>
            <CardFooter className="flex flex-wrap items-center gap-3">
              <ResponsiveButton
                icon={<ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
                label="Explore Catalog"
                onClick={() => router.push("/")}
              />
              <ResponsiveButton
                icon={<Truck className="size-4 shrink-0" aria-hidden="true" />}
                label="Track an Order"
                variant="outline"
                onClick={() => router.push("/track")}
              />
            </CardFooter>
          </Card>
        </View>
      </main>
    </div>
  )
}