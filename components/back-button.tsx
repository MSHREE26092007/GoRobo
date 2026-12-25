import { ArrowLeft } from "lucide-react"

/** The design library's back button, with a name for screen readers (its own takes none). */
export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="cursor-pointer rounded-full bg-white p-2 shadow-sm transition-all duration-200 hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-800"
    >
      <ArrowLeft className="size-[18px] text-gray-600 dark:text-gray-400" aria-hidden="true" />
    </button>
  )
}
