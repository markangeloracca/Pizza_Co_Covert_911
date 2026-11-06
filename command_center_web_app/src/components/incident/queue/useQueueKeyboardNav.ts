import { useId, useRef, useState, type KeyboardEvent } from "react"
import type { Incident } from "@/types"

interface UseQueueKeyboardNavOptions {
  incidents: Incident[]
  query: string
  onQueryChange: (q: string) => void
  onHighlight: (id: string | null) => void
  onSelect: (id: string) => void
}

export function useQueueKeyboardNav({
  incidents,
  query,
  onQueryChange,
  onHighlight,
  onSelect,
}: UseQueueKeyboardNavOptions) {
  const listRef = useRef<HTMLUListElement>(null)
  const [activeIndex, setActiveIndex] = useState<number>(-1)
  const listId = useId()
  const statusId = useId()

  function moveActive(next: number) {
    if (!incidents.length) return
    const i = (next + incidents.length) % incidents.length
    setActiveIndex(i)
    onHighlight(incidents[i].incidentId)
    const rows =
      listRef.current?.querySelectorAll<HTMLElement>("[data-incident-row]")
    rows?.[i]?.scrollIntoView({ block: "nearest" })
  }

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      moveActive(activeIndex + 1)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      moveActive(activeIndex - 1)
    } else if (e.key === "Enter" && incidents.length) {
      e.preventDefault()
      onSelect(incidents[Math.max(activeIndex, 0)].incidentId)
    } else if (e.key === "Escape" && query) {
      e.preventDefault()
      onQueryChange("")
    }
  }

  const activeDescendant =
    activeIndex >= 0 && incidents[activeIndex]
      ? `${listId}-${incidents[activeIndex].incidentId}`
      : undefined

  return {
    listRef,
    activeIndex,
    setActiveIndex,
    listId,
    statusId,
    activeDescendant,
    onInputKeyDown,
  }
}
