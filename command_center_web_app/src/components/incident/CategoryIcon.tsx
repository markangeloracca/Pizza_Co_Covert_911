import {
  AlertTriangle,
  HeartPulse,
  Lock,
  ShieldAlert,
  Siren,
} from "lucide-react"
import type { IncidentCategory } from "@/types"

export function CategoryIcon({
  category,
  className = "size-4",
}: {
  category: IncidentCategory
  className?: string
}) {
  switch (category) {
    case "VIOLENT_ASSAULT":
      return <Siren className={className} aria-hidden />
    case "DOMESTIC_DISTURBANCE":
      return <ShieldAlert className={className} aria-hidden />
    case "MEDICAL_EMERGENCY":
      return <HeartPulse className={className} aria-hidden />
    case "UNLAWFUL_CONFINEMENT_OR_STALKING":
      return <Lock className={className} aria-hidden />
    default:
      return <AlertTriangle className={className} aria-hidden />
  }
}
