import type { OperatorSession } from "@/types"

const SESSION_STORAGE_KEY = "pizza_co_cc_operator_session"

export const PROVISIONED_DISPATCHERS = [
  {
    username: "dispatcher1",
    password: "CmdCenter1!2026",
    fullName: "Sarah Jenkins",
    consoleId: "CONSOLE-ALPHA-01",
    shift: "DAY_PRIMARY",
  },
  {
    username: "dispatcher2",
    password: "CmdCenter2!2026",
    fullName: "Marcus Thorne",
    consoleId: "CONSOLE-BRAVO-02",
    shift: "NIGHT_PRIMARY",
  },
] as const

export function getStoredOperatorSession(): OperatorSession {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (raw) {
      return JSON.parse(raw) as OperatorSession
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    username: "dispatcher1",
    fullName: "Sarah Jenkins",
    consoleId: "CONSOLE-ALPHA-01",
    shift: "DAY_PRIMARY",
    accessToken: null,
    mode: "local-ops",
  }
}

export function saveOperatorSession(session: OperatorSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage write errors
  }
}

export async function loginDispatcherWithKeycloak(
  username: string,
  password: string
): Promise<OperatorSession> {
  const preset = PROVISIONED_DISPATCHERS.find((d) => d.username === username)
  const keycloakBase = import.meta.env.VITE_KEYCLOAK_URL || ""
  const realm = import.meta.env.VITE_KEYCLOAK_REALM || "pizza-co"
  const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || "command-center-web"

  const tokenUrl = `${keycloakBase}/realms/${realm}/protocol/openid-connect/token`
  const body = new URLSearchParams({
    grant_type: "password",
    client_id: clientId,
    username,
    password,
    scope: "openid profile email",
  })

  try {
    const res = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    })

    if (res.ok) {
      const data = (await res.json()) as { access_token?: string }
      const session: OperatorSession = {
        username,
        fullName: preset?.fullName ?? username,
        consoleId: preset?.consoleId ?? "CONSOLE-ALPHA-01",
        shift: preset?.shift ?? "DAY_PRIMARY",
        accessToken: data.access_token ?? null,
        mode: "keycloak",
      }
      saveOperatorSession(session)
      return session
    }
  } catch {
    // Fallback to local session when Keycloak container is offline
  }

  if (preset && preset.password === password) {
    const fallbackSession: OperatorSession = {
      username: preset.username,
      fullName: preset.fullName,
      consoleId: preset.consoleId,
      shift: preset.shift,
      accessToken: null,
      mode: "local-ops",
    }
    saveOperatorSession(fallbackSession)
    return fallbackSession
  }

  throw new Error("Invalid dispatcher credentials. Use dispatcher1 or dispatcher2.")
}
