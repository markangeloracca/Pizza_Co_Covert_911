import "maplibre-gl/dist/maplibre-gl.css"
import {
  TacticalMapLegend,
  useDispatchMapController,
  type DispatchMapProps,
  type MapTheme,
} from "@/components/map/dispatch"

export type { DispatchMapProps, MapTheme }

export function DispatchMap(props: DispatchMapProps) {
  const { containerRef, ready, fitAllIncidents } =
    useDispatchMapController(props)

  return (
    <div className="absolute inset-0">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="region"
        aria-label="Calgary Emergency Dispatch Map (MapLibre GL)"
      />
      {!ready && (
        <div
          className="pointer-events-none absolute inset-0 animate-pulse bg-muted"
          aria-hidden
        />
      )}

      <TacticalMapLegend
        theme={props.theme}
        onFitCalgary={fitAllIncidents}
      />
    </div>
  )
}
