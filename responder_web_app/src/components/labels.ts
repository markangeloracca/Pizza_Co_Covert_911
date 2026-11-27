import type { LifecycleStatus } from '@/types'

export const CATEGORY_LABELS: Record<string, string> = {
  MEDICAL_EMERGENCY: 'Medical emergency',
  DOMESTIC_DISTURBANCE: 'Domestic disturbance',
  VIOLENT_ASSAULT: 'Violent assault',
  UNLAWFUL_CONFINEMENT_OR_STALKING: 'Confinement / stalking',
  UNCLASSIFIED_SILENT_ALARM: 'Silent alarm — unclassified',
}

// Hues match command_center_web_app's PRIORITY_META badge colors (red/amber/blue), so a priority
// reads the same way to a responder as it does to a dispatcher.
export const PRIORITY: Record<string, { label: string; className: string }> = {
  PRIORITY_1_CRITICAL_IMMEDIATE: { label: 'P1 · Critical', className: 'bg-red-600 text-white' },
  PRIORITY_2_URGENT: { label: 'P2 · Urgent', className: 'bg-amber-500 text-slate-950' },
  PRIORITY_3_LOW: { label: 'P3 · Low', className: 'bg-blue-500 text-white' },
}

export const SUSPECT: Record<string, { label: string; danger: boolean }> = {
  SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER: { label: 'Suspect on scene — ARMED / imminent danger', danger: true },
  SUSPECT_ON_SCENE_UNARMED: { label: 'Suspect on scene — unarmed', danger: true },
  SUSPECT_FLED_SCENE: { label: 'Suspect has fled the scene', danger: false },
  UNKNOWN: { label: 'Suspect status unknown', danger: false },
}

export const FLAGS: Record<string, string> = {
  COERCION_DURESS_ALERT: 'Duress — caller was forced to cancel',
  SILENT_APPROACH_NO_SIRENS: 'Silent approach — no sirens or lights',
  PARAMEDIC_CODE_BLUE: 'Code blue — not breathing / cardiac',
  STAGE_EMS_NEARBY: 'Stage EMS nearby until scene is secure',
  MULTIPLE_VICTIMS: 'Multiple victims',
  CHILDREN_PRESENT_IN_RESIDENCE: 'Children present',
  INDICATOR_NOT_MOVING: 'Person not moving',
  INDICATOR_BLEEDING: 'Active bleeding',
}

export const LIFECYCLE: { status: LifecycleStatus; label: string }[] = [
  { status: 'TRIAGED', label: 'Triaged' },
  { status: 'DISPATCHED', label: 'Dispatched' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'EN_ROUTE', label: 'En route' },
  { status: 'ON_SCENE', label: 'On scene' },
  { status: 'RESOLVED', label: 'Resolved' },
]

export const STATUS_LABELS: Record<string, string> = {
  DISPATCHED: 'Awaiting your response',
  ACCEPTED: 'Accepted',
  EN_ROUTE: 'En route',
  ON_SCENE: 'On scene',
  RESOLVED: 'Resolved',
  DECLINED: 'Declined',
  REASSIGNED: 'Reassigned to another unit',
  WITHDRAWN: 'Stood down by command center',
}

export function humanize(code: string | null | undefined) {
  if (!code) return 'Unknown'
  return code.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
}

export function timeAgo(iso: string, now: number) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  return `${Math.floor(seconds / 3600)} h ago`
}

export function clockTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function distanceKm(a: { latitude: number; longitude: number }, lat: number, lng: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat - a.latitude)
  const dLng = toRad(lng - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function routeSummary(
  route: { distanceMeters: number; durationSeconds: number } | null,
  state: 'idle' | 'loading' | 'ready' | 'unavailable',
  haveMyLocation: boolean,
) {
  if (!haveMyLocation) return 'Waiting for your location to plan a route…'
  if (route) {
    const km = route.distanceMeters / 1000
    const minutes = Math.max(1, Math.round(route.durationSeconds / 60))
    return `${km < 1 ? `${Math.round(route.distanceMeters)} m` : `${km.toFixed(1)} km`} · about ${minutes} min drive`
  }
  if (state === 'loading') return 'Planning route…'
  return 'Road route unavailable — showing straight line'
}
