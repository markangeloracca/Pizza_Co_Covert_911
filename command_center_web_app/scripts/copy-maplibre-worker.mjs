// MapLibre v6 loads its web worker from a separate file that bundlers don't emit.
// Copy it into /public so the app can serve it and point setWorkerUrl() at it.
import { copyFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
try {
  const dist = dirname(require.resolve('maplibre-gl/package.json'))
  const source = join(dist, 'dist', 'maplibre-gl-worker.mjs')
  const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'maplibre-gl-worker.mjs')
  if (existsSync(source)) {
    copyFileSync(source, target)
    console.log(`Copied MapLibre worker → ${target}`)
  }
} catch {
  // Ignore if maplibre-gl is not resolved yet
}
