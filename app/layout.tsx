import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { AmazeThemeProvider } from '@/components/amaze-theme-provider'
import { AppShell } from '@/components/app-shell'
import './globals.css'

// Suppress React 19 false-positive console error for next-themes script tag
if (typeof console !== 'undefined') {
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Encountered a script tag while rendering React component')
    ) {
      return
    }
    originalError.apply(console, args)
  }
}

export const metadata: Metadata = {
  title: 'Go RoBo — Robotics Components Delivered in Minutes',
  description:
    'Go RoBo delivers robotics and electronics components in minutes. Sensors, microcontrollers, motors, batteries & ESCs dispatched instantly via hyperlocal express in Chennai and express pan-India.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Go RoBo',
  },
  icons: {
    icon: [
      {
        url: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        url: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/icons/icon-192x192.png',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7fbf7' },
    { media: '(prefers-color-scheme: dark)', color: '#101420' },
  ],
  width: 'device-width',
  initialScale: 1.0,
  maximumScale: 1.0,
  userScalable: false,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Geist:wght@100..900&family=Geist+Mono:wght@100..900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <AmazeThemeProvider>
          <AppShell>{children}</AppShell>
        </AmazeThemeProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}