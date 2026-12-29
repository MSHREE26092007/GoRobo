type Cut = { src: string; poster: string }

/**
 * The video behind the homepage title, in one version for wide screens and one
 * for phones held upright. See docs/homepage-video.md for replacing it.
 */
export const HERO_VIDEO: { placeholder: boolean; label: string; wide: Cut; tall: Cut } = {
  /** Set to false together with the paths, once they point at real footage. */
  placeholder: true,
  label: "A four-wheel robot rover being put together from its parts, then driving",
  wide: { src: "/videos/hero-placeholder-wide.mp4", poster: "/videos/hero-placeholder-wide.webp" },
  tall: { src: "/videos/hero-placeholder-tall.mp4", poster: "/videos/hero-placeholder-tall.webp" },
}

/** Placeholders are for previews. Shoppers keep the 3D scene until there is real footage. */
export const showsVideo = (video: { placeholder: boolean }, placeholdersAllowed: boolean) => !video.placeholder || placeholdersAllowed

/** What the browser tells about the visitor's device. Many browsers leave most of it out. */
export type VideoDevice = {
  saveData?: boolean
  /** In gigabytes. */
  memory?: number
  cores?: number
  /** "slow-2g", "2g", "3g" or "4g". */
  connection?: string
}

/** Whether this device plays the video well, or should keep the still image. */
export function canPlayVideo({ saveData = false, memory = 8, cores = 8, connection = "4g" }: VideoDevice) {
  return !saveData && memory > 2 && cores > 2 && connection === "4g"
}
