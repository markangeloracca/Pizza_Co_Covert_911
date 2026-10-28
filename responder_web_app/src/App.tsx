import { useSession } from '@/hooks'
import { LoginPage, ResponderDashboard } from '@/pages'

export function App() {
  const session = useSession()
  // Keyed by responder so switching accounts starts with a clean feed
  return session ? <ResponderDashboard key={session.responderId} session={session} /> : <LoginPage />
}

export default App
