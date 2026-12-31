import type { Metadata } from "next"
import Link from "next/link"
import { FREE_PHOTOS } from "@/lib/free-photos"

export const metadata: Metadata = { title: "Photo credits | Go RoBo", description: "Who took the free example photos in the shop, and their licences." }

const link = "underline underline-offset-4 hover:text-foreground"

export default function PhotoCreditsPage() {
  const photos = Object.entries(FREE_PHOTOS).sort(([, a], [, b]) => a.title.localeCompare(b.title))
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/" className={`text-sm text-muted-foreground ${link}`}>Back to the shop</Link>
      <h1 className="mt-6 text-3xl font-bold text-foreground">Photo credits</h1>
      <p className="mt-3 max-w-prose leading-relaxed text-muted-foreground">
        For some parts we show a free example photo from Wikimedia Commons, or from the open documentation of the Zephyr Project or Espressif. It shows the same type of part, and the one you get can look a little different. We changed each photo: we cut off its edges and resized it. Photos with an &ldquo;SA&rdquo; licence stay under that same licence.
      </p>
      <ul className="mt-8 divide-y divide-border border-y border-border">
        {photos.map(([key, p]) => (
          <li key={key} className="flex items-center gap-4 py-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/images/components/${key}.webp`} alt="" width={64} height={64} loading="lazy" className="size-16 shrink-0 rounded-md bg-white object-contain" />
            <div className="min-w-0 text-sm text-muted-foreground">
              <a href={p.source} target="_blank" rel="noopener noreferrer" className={`font-medium text-foreground ${link}`}>{p.title}</a>
              <p className="break-words">
                {p.by},{" "}
                {p.licenseUrl ? <a href={p.licenseUrl} target="_blank" rel="noopener noreferrer" className={link}>{p.license}</a> : p.license}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}
