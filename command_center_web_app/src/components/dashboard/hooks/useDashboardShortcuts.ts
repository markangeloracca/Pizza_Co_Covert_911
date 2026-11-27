import { useEffect, useRef } from "react"

interface ShortcutHandlers {
  /** `/` */
  onSearch: () => void
  /** `a` */
  onToggleArchive: () => void
}

function isTypingInField(): boolean {
  const tag = document.activeElement?.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
}

/** Global single-key shortcuts. Ignored while typing in a field or with a modifier held. */
export function useDashboardShortcuts(handlers: ShortcutHandlers) {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || isTypingInField()) return

      if (ev.key === "/") {
        ev.preventDefault()
        handlersRef.current.onSearch()
      } else if (ev.key.toLowerCase() === "a") {
        ev.preventDefault()
        handlersRef.current.onToggleArchive()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
