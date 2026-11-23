import { useEffect, useRef } from 'react'
import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Map as MapLibre, Marker, NavigationControl } from 'maplibre-gl'
import { useReverseGeocode } from '@/hooks'
import type { Coordinates } from '@/types'
import { CALGARY_CENTER, MAP_STYLE } from './mapConfig'

interface Props {
  value: Coordinates | null
  onChange: (location: Coordinates) => void
}

function pinElement() {
  const el = document.createElement('div')
  el.setAttribute('aria-label', 'Your chosen location')
  el.innerHTML = '<span class="block h-4 w-4 rounded-full border-2 border-white bg-sky-500 shadow-[0_0_0_6px_rgba(14,165,233,0.25)]"></span>'
  return el
}

/** Tap (or click) the map to set where the responder is, for devices without GPS. The pin can be dragged. */
export function LocationPicker({ value, onChange }: Props) {
  const address = useReverseGeocode(value)
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const placeMarker = (map: MapLibre, lngLat: [number, number]) => {
    if (markerRef.current) {
      markerRef.current.setLngLat(lngLat)
      return
    }
    const marker = new Marker({ element: pinElement(), draggable: true }).setLngLat(lngLat).addTo(map)
    marker.on('dragend', () => {
      const { lng, lat } = marker.getLngLat()
      onChangeRef.current({ latitude: lat, longitude: lng })
    })
    markerRef.current = marker
  }

  useEffect(() => {
    const start: [number, number] = value ? [value.longitude, value.latitude] : CALGARY_CENTER
    const map = new MapLibre({
      container: containerRef.current!,
      style: MAP_STYLE,
      center: start,
      zoom: value ? 14 : 11,
      attributionControl: false,
      cooperativeGestures: true,
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    if (value) placeMarker(map, start)
    map.on('click', (e) => {
      placeMarker(map, [e.lngLat.lng, e.lngLat.lat])
      onChangeRef.current({ latitude: e.lngLat.lat, longitude: e.lngLat.lng })
    })
    const resizeObserver = new ResizeObserver(() => map.resize())
    resizeObserver.observe(containerRef.current!)
    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // Created once; later picks move the marker directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-700">
      <div ref={containerRef} className="h-56 w-full" role="region" aria-label="Pick your location on the map" />
      <p className="bg-slate-900 px-3 py-2 text-xs text-slate-400">
        {value
          ? address ?? 'Tap the map or drag the pin to update where you are.'
          : 'Tap the map where you are.'}
      </p>
    </div>
  )
}
