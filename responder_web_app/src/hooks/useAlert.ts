import { useCallback, useEffect, useRef } from 'react'

const BASE_TITLE = 'Pizza Co. Responder'

let audioContext: AudioContext | null = null

/** Browsers only allow sound after a user gesture; call this from a click (sign in, go on duty). */
export function unlockAlerts() {
  try {
    audioContext ??= new AudioContext()
    void audioContext.resume()
  } catch {
    // No Web Audio: alerts are visual only
  }
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission().catch(() => undefined)
  }
}

function playAlarm() {
  if (!audioContext || audioContext.state !== 'running') return
  const start = audioContext.currentTime
  for (let i = 0; i < 6; i++) {
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.type = 'square'
    oscillator.frequency.value = i % 2 === 0 ? 880 : 660
    gain.gain.setValueAtTime(0.08, start + i * 0.25)
    gain.gain.setValueAtTime(0, start + i * 0.25 + 0.22)
    oscillator.connect(gain).connect(audioContext.destination)
    oscillator.start(start + i * 0.25)
    oscillator.stop(start + i * 0.25 + 0.23)
  }
}

/** Gets the responder's attention for a new dispatch: alarm tone, vibration, system notification and tab title. */
export function useAlert() {
  const flashTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  const stopFlashing = useCallback(() => {
    clearInterval(flashTimer.current)
    flashTimer.current = undefined
    document.title = BASE_TITLE
  }, [])

  const alert = useCallback(
    (title: string, body: string) => {
      playAlarm()
      navigator.vibrate?.([400, 150, 400, 150, 400])
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try {
          new Notification(title, { body, tag: 'pizzaco-dispatch', requireInteraction: true })
        } catch {
          // Some browsers only allow notifications from a service worker
        }
      }
      stopFlashing()
      let on = false
      flashTimer.current = setInterval(() => {
        on = !on
        document.title = on ? `🚨 ${title}` : BASE_TITLE
      }, 800)
    },
    [stopFlashing],
  )

  useEffect(() => stopFlashing, [stopFlashing])
  return { alert, acknowledge: stopFlashing }
}
