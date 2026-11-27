/**
 * Where the platform lives and who the tests sign in as.
 *
 * Defaults match ./start-all.sh and the dev fixtures provisioned by
 * infra/keycloak/provision-keycloak-users.sh and the adapter's
 * InMemorySafePinVerifier. They are local test accounts, not secrets; override
 * any of them with the environment variables named below.
 */

const read = (name: string, fallback: string) => process.env[name] ?? fallback

export interface Account {
  username: string
  password: string
}

export interface Customer extends Account {
  /** The customer's genuine safe PIN: cancelling with it closes the incident. */
  safePin: string
  /** Display name Keycloak puts on the token, shown on the dashboard. */
  fullName: string
}

export const env = {
  commandCenterUrl: read("CC_URL", "http://localhost:5173"),
  responderUrl: read("RESPONDER_URL", "http://localhost:5174"),
  gatewayUrl: read("GATEWAY_URL", "http://localhost:8080"),
  keycloakUrl: read("KEYCLOAK_URL", "http://localhost:8081"),
  realm: read("KEYCLOAK_REALM", "pizza-co"),
  /**
   * command_center_service's responder presence timeout: a unit not heard
   * from for this long is taken off duty (command-center.responders.presence-timeout).
   */
  presenceTimeoutSeconds: Number(read("E2E_PRESENCE_TIMEOUT_SECONDS", "90")),
  /** responder_service's shared investigation password (dev default). */
  archivePassword: read("E2E_ARCHIVE_PASSWORD", "Investigate-PizzaCo-2026"),
}

export const dispatchers = {
  primary: {
    username: read("E2E_DISPATCHER1_USER", "dispatcher1"),
    password: read("E2E_DISPATCHER1_PASSWORD", "CmdCenter1!2026"),
    fullName: "Sarah Jenkins",
  },
  secondary: {
    username: read("E2E_DISPATCHER2_USER", "dispatcher2"),
    password: read("E2E_DISPATCHER2_PASSWORD", "CmdCenter2!2026"),
    fullName: "Marcus Thorne",
  },
}

/**
 * Responders 3–5 are used, so a person testing by hand as responder1/2 is not
 * pulled into a test's dispatch, and vice versa.
 */
export const responders = {
  alpha: {
    username: read("E2E_RESPONDER_A_USER", "responder3"),
    password: read("E2E_RESPONDER_A_PASSWORD", "Responder3!2026"),
    fullName: read("E2E_RESPONDER_A_NAME", "Noah Brooks"),
  },
  bravo: {
    username: read("E2E_RESPONDER_B_USER", "responder4"),
    password: read("E2E_RESPONDER_B_PASSWORD", "Responder4!2026"),
    fullName: read("E2E_RESPONDER_B_NAME", "Maya Lin"),
  },
}

/**
 * Customers 2–4: customer1 belongs to the order_app Maestro suite. Each
 * journey uses its own customer so one test's open incident can never absorb
 * another's order as a "situation update".
 */
export const customers = {
  lifecycle: {
    username: "customer2",
    password: read("E2E_CUSTOMER2_PASSWORD", "PizzaCust2!2026"),
    safePin: "1357",
    fullName: "Brian Vance",
  },
  reassign: {
    username: "customer3",
    password: read("E2E_CUSTOMER3_PASSWORD", "PizzaCust3!2026"),
    safePin: "7531",
    fullName: "Clara Sterling",
  },
  cancel: {
    username: "customer4",
    password: read("E2E_CUSTOMER4_PASSWORD", "PizzaCust4!2026"),
    safePin: "8642",
    fullName: "David Kovic",
  },
  dispatcher: {
    username: "customer5",
    password: read("E2E_CUSTOMER5_PASSWORD", "PizzaCust5!2026"),
    safePin: "4321",
    fullName: "Elena Rostova",
  },
} satisfies Record<string, Customer>

/** Fixed points in Calgary, matching the responder portal's demo locations. */
export const places = {
  downtown: { lat: 51.0447, lng: -114.0719, demo: "Downtown" },
  chinook: { lat: 50.998, lng: -114.073, demo: "Chinook Centre" },
  airport: { lat: 51.1215, lng: -114.0076, demo: "Airport (YYC)" },
} as const
