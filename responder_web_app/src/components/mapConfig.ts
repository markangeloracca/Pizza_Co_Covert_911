import { setWorkerUrl } from 'maplibre-gl'

// Same basemap and worker setup as command_center_web_app (MapLibre v6 serves its worker from /public)
setWorkerUrl('/maplibre-gl-worker.mjs')

export const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

/** Downtown Calgary: where pickers start when there is no position yet. */
export const CALGARY_CENTER: [number, number] = [-114.0719, 51.0447]
