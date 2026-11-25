import { useState, type FormEvent } from 'react'
import { ShieldCheck } from 'lucide-react'
import { unlockAlerts } from '@/hooks'
import { login, logSessionLogin } from '@/services'

export function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    unlockAlerts()
    setPending(true)
    setError(null)
    try {
      await login(username.trim(), password)
      await logSessionLogin().catch(() => undefined) // best-effort: the shift log shouldn't block sign-in
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
      setPassword('')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Responder portal
        </span>
        <h1 className="mt-4 text-2xl font-bold text-white">Sign in to start your shift</h1>
        <p className="mt-1 text-sm text-slate-400">Use your Pizza Co. responder account.</p>
        <label htmlFor="username" className="mt-5 block text-sm text-slate-300">Username</label>
        <input
          id="username"
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <label htmlFor="password" className="mt-3 block text-sm text-slate-300">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        <button
          type="submit"
          disabled={pending || !username.trim() || !password}
          className="mt-5 min-h-11 w-full rounded-lg bg-emerald-500 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
        >
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
