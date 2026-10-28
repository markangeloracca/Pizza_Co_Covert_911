import { useEffect, useState } from 'react'
import { loadSession, onSessionChange } from '@/services'
import type { ResponderSession } from '@/types'

export function useSession() {
  const [session, setSession] = useState<ResponderSession | null>(loadSession)
  useEffect(() => onSessionChange(setSession), [])
  return session
}
