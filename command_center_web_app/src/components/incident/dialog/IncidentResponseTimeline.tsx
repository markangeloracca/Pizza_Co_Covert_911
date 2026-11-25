import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Hourglass,
} from "lucide-react"
import type { DispatchAssignment, Incident, ResponderUnit } from "@/types"
import {
  buildResponseTimeline,
  type TimelineStep,
  type TimelineStepKind,
} from "./responseTimeline"

interface IncidentResponseTimelineProps {
  incident: Incident
  assignments?: DispatchAssignment[]
  responders?: ResponderUnit[]
}

const CARD_STYLE: Record<TimelineStepKind, string> = {
  done: "border-emerald-500/30 bg-emerald-500/10 text-foreground",
  resolved: "border-emerald-500/50 bg-emerald-500/20 text-foreground",
  setback: "border-amber-500/40 bg-amber-500/10 text-foreground",
  waiting:
    "border-amber-500/40 border-dashed bg-amber-500/5 text-foreground animate-pulse",
  pending: "border-border/60 bg-card/50 text-muted-foreground",
}

const CONNECTOR_STYLE: Record<TimelineStepKind, string> = {
  done: "bg-emerald-500/50",
  resolved: "bg-emerald-500/50",
  setback: "bg-amber-500/50",
  waiting: "bg-amber-500/30",
  pending: "bg-border",
}

function StepIcon({ kind }: { kind: TimelineStepKind }) {
  const cls = "size-3.5 shrink-0"
  switch (kind) {
    case "done":
    case "resolved":
      return <CheckCircle2 className={`${cls} text-emerald-500`} aria-hidden />
    case "setback":
      return <AlertTriangle className={`${cls} text-amber-500`} aria-hidden />
    case "waiting":
      return <Hourglass className={`${cls} text-amber-500`} aria-hidden />
    default:
      return <Circle className={`${cls} text-muted-foreground/40`} aria-hidden />
  }
}

const formatClock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })

function formatDelta(ms: number): string {
  if (ms < 1000) return "+0s"
  const totalSec = Math.round(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return `+${h}h ${m}m`
  if (m > 0) return `+${m}m ${s}s`
  return `+${s}s`
}

export function IncidentResponseTimeline({
  incident,
  assignments = [],
  responders = [],
}: IncidentResponseTimelineProps) {
  const steps = useMemo(
    () => buildResponseTimeline(incident, assignments, responders),
    [incident, assignments, responders]
  )
  const showAttempts = steps.some((s) => (s.attempt ?? 0) > 1)
  const setbackCount = steps.filter((s) => s.kind === "setback").length
  const latestIndex = steps.reduce(
    (last, s, i) => (s.kind !== "pending" ? i : last),
    0
  )

  const scrollerRef = useRef<HTMLOListElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateScrollButtons = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateScrollButtons()
    const observer = new ResizeObserver(updateScrollButtons)
    observer.observe(el)
    return () => observer.disconnect()
  }, [updateScrollButtons, steps.length])

  // Keep the most recent step in view when the dialog opens or a new update lands.
  useEffect(() => {
    const el = scrollerRef.current
    const card = el?.children[latestIndex] as HTMLElement | undefined
    if (!el || !card) return
    const target = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2
    el.scrollTo({ left: Math.max(0, target), behavior: "smooth" })
  }, [incident.incidentId, latestIndex])

  /** Scroll offset of each card, relative to the first one. */
  const cardOffsets = useCallback((): number[] => {
    const el = scrollerRef.current
    if (!el) return []
    const cards = Array.from(el.children) as HTMLElement[]
    const origin = cards[0]?.offsetLeft ?? 0
    return cards.map((c) => c.offsetLeft - origin)
  }, [])

  const nearestCardIndex = useCallback(
    (left: number): number => {
      const offsets = cardOffsets()
      let best = 0
      offsets.forEach((o, i) => {
        if (Math.abs(o - left) < Math.abs(offsets[best] - left)) best = i
      })
      return best
    },
    [cardOffsets]
  )

  const goToCard = useCallback(
    (index: number) => {
      const el = scrollerRef.current
      const offsets = cardOffsets()
      if (!el || offsets.length === 0) return
      const i = Math.min(Math.max(index, 0), offsets.length - 1)
      const maxLeft = el.scrollWidth - el.clientWidth
      el.scrollTo({ left: Math.min(offsets[i], maxLeft), behavior: "smooth" })
    },
    [cardOffsets]
  )

  /** Moves by `count` cards from the card nearest the current position. */
  const stepCards = useCallback(
    (count: number) => {
      const el = scrollerRef.current
      if (!el) return
      goToCard(nearestCardIndex(el.scrollLeft) + count)
    },
    [goToCard, nearestCardIndex]
  )

  const cardsPerPage = () => {
    const el = scrollerRef.current
    const first = el?.children[0] as HTMLElement | undefined
    if (!el || !first) return 1
    return Math.max(1, Math.floor(el.clientWidth / first.offsetWidth))
  }

  const scrollByPage = (direction: -1 | 1) => stepCards(direction * cardsPerPage())

  // Swipe: the strip follows the finger or mouse, then settles on the next or
  // previous card. Vertical swipes still scroll the dialog (touch-action: pan-y).
  const SWIPE_THRESHOLD_PX = 30
  const drag = useRef<{
    x: number
    left: number
    startIndex: number
    time: number
    moved: boolean
  } | null>(null)
  const [dragging, setDragging] = useState(false)

  const onPointerDown = (e: React.PointerEvent<HTMLOListElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return
    const left = e.currentTarget.scrollLeft
    drag.current = {
      x: e.clientX,
      left,
      startIndex: nearestCardIndex(left),
      time: performance.now(),
      moved: false,
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLOListElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.moved) {
      if (Math.abs(dx) < 4) return
      d.moved = true
      setDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    e.currentTarget.scrollLeft = d.left - dx
  }

  const endDrag = (e: React.PointerEvent<HTMLOListElement>) => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (!d?.moved) return
    const dx = e.clientX - d.x
    const elapsed = performance.now() - d.time
    const isFlick = Math.abs(dx) > 12 && elapsed < 250
    if (e.type === "pointercancel" || (Math.abs(dx) < SWIPE_THRESHOLD_PX && !isFlick)) {
      goToCard(d.startIndex)
      return
    }
    const first = e.currentTarget.children[0] as HTMLElement | undefined
    const cardWidth = first?.offsetWidth || 1
    const count = Math.max(1, Math.round(Math.abs(dx) / cardWidth))
    // Swiping left (negative dx) reveals later steps.
    goToCard(d.startIndex + (dx < 0 ? count : -count))
  }

  // Two-finger trackpad swipes and shift + mouse wheel step one card at a time.
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    let accumulated = 0
    let lockedUntil = 0
    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0
      if (dx === 0) return
      e.preventDefault()
      const now = performance.now()
      if (now < lockedUntil) return
      accumulated += dx
      if (Math.abs(accumulated) >= 40) {
        stepCards(accumulated > 0 ? 1 : -1)
        accumulated = 0
        lockedUntil = now + 280
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [stepCards])

  const onKeyDown = (e: React.KeyboardEvent<HTMLOListElement>) => {
    const keys: Record<string, () => void> = {
      ArrowLeft: () => stepCards(-1),
      ArrowRight: () => stepCards(1),
      Home: () => goToCard(0),
      End: () => goToCard(steps.length - 1),
    }
    const action = keys[e.key]
    if (action) {
      e.preventDefault()
      action()
    }
  }

  const prevTimeBefore = (index: number): string | null => {
    for (let i = index - 1; i >= 0; i--) {
      if (steps[i].time) return steps[i].time
    }
    return null
  }

  return (
    <section
      aria-label="Response Timeline"
      className="rounded-xl border border-border bg-muted/20 p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <Clock className="size-3.5" aria-hidden />
          Incident Response Timeline
          {setbackCount > 0 && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold tracking-normal text-amber-600 normal-case dark:text-amber-400">
              {setbackCount} reassignment{setbackCount === 1 ? "" : "s"}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            disabled={!canScrollLeft}
            aria-label="Scroll timeline to earlier steps"
            className="flex size-7 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-30"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            disabled={!canScrollRight}
            aria-label="Scroll timeline to later steps"
            className="flex size-7 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-30"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="relative">
        <ol
          ref={scrollerRef}
          tabIndex={0}
          aria-label={`${steps.length} timeline steps. Swipe left or right, or use the arrow keys.`}
          onScroll={updateScrollButtons}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          className={`flex touch-pan-y overflow-x-hidden overscroll-x-contain text-xs select-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          {steps.map((step, i) => (
            <TimelineCard
              key={step.id}
              step={step}
              isLatest={i === latestIndex}
              isLast={i === steps.length - 1}
              nextKind={steps[i + 1]?.kind}
              showAttempt={showAttempts}
              startsAttempt={
                showAttempts &&
                step.attempt != null &&
                step.attempt > 1 &&
                steps[i - 1]?.attempt !== step.attempt
              }
              previousTime={prevTimeBefore(i)}
            />
          ))}
        </ol>
        {canScrollLeft && (
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-muted/60 to-transparent"
            aria-hidden
          />
        )}
        {canScrollRight && (
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-muted/60 to-transparent"
            aria-hidden
          />
        )}
      </div>
    </section>
  )
}

interface TimelineCardProps {
  step: TimelineStep
  isLatest: boolean
  isLast: boolean
  nextKind?: TimelineStepKind
  showAttempt: boolean
  startsAttempt: boolean
  previousTime: string | null
}

function TimelineCard({
  step,
  isLatest,
  isLast,
  nextKind,
  showAttempt,
  startsAttempt,
  previousTime,
}: TimelineCardProps) {
  const delta =
    step.time && previousTime
      ? formatDelta(
          Math.max(0, new Date(step.time).getTime() - new Date(previousTime).getTime())
        )
      : null

  return (
    <li
      className={`flex shrink-0 items-stretch ${
        startsAttempt ? "ml-2 border-l border-dashed border-amber-500/50 pl-2" : ""
      }`}
      aria-current={isLatest ? "step" : undefined}
    >
      <div
        className={`flex w-36 flex-col rounded-lg border p-2.5 ${CARD_STYLE[step.kind]} ${
          isLatest && step.kind !== "pending" ? "ring-2 ring-sky-500/40" : ""
        }`}
        title={step.time ? new Date(step.time).toLocaleString() : undefined}
      >
        <div className="flex items-center gap-1.5 font-semibold">
          <StepIcon kind={step.kind} />
          <span className="truncate">{step.label}</span>
        </div>
        <p className="mt-1 font-mono text-[10px]">
          {step.time ? formatClock(step.time) : step.kind === "waiting" ? "Now" : "Pending"}
          {delta && <span className="ml-1 text-muted-foreground">{delta}</span>}
        </p>
        {(step.responderLabel || (showAttempt && step.attempt)) && (
          <p className="mt-1 truncate text-[10px] text-muted-foreground">
            {showAttempt && step.attempt ? `#${step.attempt}` : ""}
            {showAttempt && step.attempt && step.responderLabel ? " · " : ""}
            {step.responderLabel}
          </p>
        )}
        {step.detail && (
          <p
            className="mt-1 line-clamp-2 text-[10px] text-muted-foreground"
            title={step.detail}
          >
            {step.detail}
          </p>
        )}
      </div>
      {!isLast && (
        <div className="flex w-4 items-center" aria-hidden>
          <div
            className={`h-0.5 w-full ${CONNECTOR_STYLE[nextKind === "pending" ? "pending" : step.kind]}`}
          />
        </div>
      )}
    </li>
  )
}
