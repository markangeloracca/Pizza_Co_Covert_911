import { AnimatePresence, motion } from "framer-motion"
import { KeyRound, X } from "lucide-react"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import { loginDispatcherWithKeycloak, PROVISIONED_DISPATCHERS } from "@/services/auth"
import type { OperatorSession } from "@/types"

const DEFAULT_PASSWORD = "CmdCenter1!2026"

interface OperatorLoginDialogProps {
  open: boolean
  onClose: () => void
  /** Account preselected the first time the dialog is shown. */
  initialUsername: string
  onAuthenticated: (session: OperatorSession) => void
}

/**
 * Keycloak sign-in for switching the dispatcher on this console. Stays mounted while closed,
 * so the chosen account and password are kept between openings.
 */
export function OperatorLoginDialog({
  open,
  onClose,
  initialUsername,
  onAuthenticated,
}: OperatorLoginDialogProps) {
  const [username, setUsername] = useState(initialUsername)
  const [password, setPassword] = useState(DEFAULT_PASSWORD)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const session = await loginDispatcherWithKeycloak(username, password)
      onAuthenticated(session)
      toast.success(`Authenticated as ${session.fullName}`, {
        description: `${session.consoleId} · Mode: ${
          session.mode === "keycloak" ? "Keycloak OIDC JWT" : "Local Tactical Console"
        }`,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="auth-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs"
          />
          <motion.div
            key="auth-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <KeyRound className="size-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    Command Center Operator Login
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Keycloak OIDC (`pizza-co` realm · `command-center-web`)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Provisioned Dispatcher Account
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {PROVISIONED_DISPATCHERS.map((d) => (
                    <button
                      key={d.username}
                      type="button"
                      onClick={() => {
                        setUsername(d.username)
                        setPassword(d.password)
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        username === d.username
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background/60 hover:border-primary/40"
                      }`}
                    >
                      <div className="font-mono text-xs font-bold text-foreground">
                        {d.username}
                      </div>
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {d.fullName}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-primary">
                        {d.consoleId}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? "Authenticating..." : "Switch Operator Session"}
                </button>
              </div>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
