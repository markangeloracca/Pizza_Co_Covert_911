/**
 * Direct access to the platform through the API gateway, for what a journey
 * needs that is not the app under test: placing a customer's order, reading
 * the command center's state to assert on, and putting things back afterwards.
 *
 * Every call goes through the gateway with a real Keycloak token, exactly as
 * the apps do. Nothing here talks to a service port or to Kafka directly.
 */

import { expect, request, type APIRequestContext } from "@playwright/test"
import { env, type Account, type Customer } from "./env"

export type IncidentState =
  | "TRIAGED"
  | "NEEDS_REVIEW"
  | "AWAITING_RESPONDER"
  | "DISPATCHED"
  | "ACCEPTED"
  | "EN_ROUTE"
  | "ON_SCENE"
  | "RESOLVED"

export interface Incident {
  incidentId: string
  sourceOrderId: string
  victimId: string
  victimName: string
  state: IncidentState
  priorityLevel: string
  incidentCategory: string
  latestReportStatus: string
  tacticalFlags: string[]
  assignedResponderId: string | null
  declinedResponderIds: string[]
}

export interface ResponderUnit {
  responderId: string
  callsign: string
  state: "OFF_DUTY" | "AVAILABLE" | "RESERVED" | "BUSY" | "UNAVAILABLE"
  lat: number | null
  lng: number | null
  assignedIncidentId: string | null
  /** Why the unit is UNAVAILABLE (a mid-call issue it reported), if it is. */
  unavailableReason?: string | null
  /** When an UNAVAILABLE unit becomes dispatchable again on its own. */
  unavailableUntil?: string | null
  /** Last time the unit's device was heard from. */
  lastSeenAt?: string | null
}

export interface ResponderDispatch {
  incidentId: string
  status: string
}

const OPEN = (i: Incident) => i.state !== "RESOLVED"

/** Order lines use catalog codes only, exactly like order_app. */
export interface OrderLine {
  productId: string
  size: string
  crust: string
  addOns?: string[]
  extras?: string[]
}

/** The lowest-priority report: medical, P3, suspect fled. */
export const LOW_PRIORITY_ORDER: OrderLine[] = [
  { productId: "CHEESE_CLASSIC", size: "PERSONAL", crust: "THIN" },
]

export class Backend {
  private tokens = new Map<string, string>()

  private constructor(private readonly http: APIRequestContext) {}

  static async create(): Promise<Backend> {
    return new Backend(await request.newContext({ baseURL: env.gatewayUrl }))
  }

  async dispose(): Promise<void> {
    await this.http.dispose()
  }

  // --- auth -----------------------------------------------------------------

  /** Password grant against the client each role actually uses. */
  async token(account: Account, clientId: string): Promise<string> {
    const key = `${clientId}:${account.username}`
    const cached = this.tokens.get(key)
    if (cached) return cached
    const res = await this.http.post(
      `${env.keycloakUrl}/realms/${env.realm}/protocol/openid-connect/token`,
      {
        form: {
          grant_type: "password",
          client_id: clientId,
          username: account.username,
          password: account.password,
          scope: "openid profile email",
        },
      }
    )
    expect(res.ok(), `Keycloak sign-in for ${account.username}`).toBeTruthy()
    const token = (await res.json()).access_token as string
    this.tokens.set(key, token)
    return token
  }

  private async as(account: Account, clientId: string) {
    return { Authorization: `Bearer ${await this.token(account, clientId)}` }
  }

  // --- customer (order_service) ------------------------------------------------

  /** Place an order as the customer, as order_app does at checkout. */
  async placeOrder(
    customer: Customer,
    at: { lat: number; lng: number },
    lines: OrderLine[] = LOW_PRIORITY_ORDER,
    orderAddOns: string[] = []
  ): Promise<string> {
    const res = await this.http.post("/api/v1/order", {
      headers: {
        ...(await this.as(customer, "pizza-order-app")),
        "Idempotency-Key": `web-e2e-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      },
      data: {
        orderType: "DELIVERY",
        location: {
          latitude: at.lat,
          longitude: at.lng,
          accuracy: 10,
          address: "Web E2E test order",
          unit: null,
          accessCode: null,
        },
        items: lines.map((l) => ({
          quantity: 1,
          addOns: [],
          extras: [],
          ...l,
        })),
        addOns: orderAddOns,
        instructions: "Automated web E2E test",
      },
    })
    expect(res.status(), "POST /api/v1/order").toBe(201)
    return (await res.json()).orderId as string
  }

  /** Cancel with a PIN. The genuine safe PIN closes the incident; any other escalates it. */
  async cancelOrder(customer: Customer, orderId: string, pin: string): Promise<void> {
    const res = await this.http.post(`/api/v1/order/${orderId}/cancel`, {
      headers: await this.as(customer, "pizza-order-app"),
      data: { promoOrLoyaltyCode: pin },
    })
    expect(res.ok(), "POST /api/v1/order/{id}/cancel").toBeTruthy()
  }

  async orderStatus(customer: Customer, orderId: string): Promise<string> {
    const res = await this.http.get(`/api/v1/order-status?orderId=${orderId}`, {
      headers: await this.as(customer, "pizza-order-app"),
    })
    expect(res.ok()).toBeTruthy()
    return (await res.json()).status as string
  }

  // --- command center (read-only, as the dashboard sees it) --------------------

  async incidents(): Promise<Incident[]> {
    const res = await this.http.get("/api/v1/dispatch/incidents")
    expect(res.ok(), "GET /api/v1/dispatch/incidents").toBeTruthy()
    return res.json()
  }

  async responderUnits(): Promise<ResponderUnit[]> {
    const res = await this.http.get("/api/v1/dispatch/responders")
    expect(res.ok(), "GET /api/v1/dispatch/responders").toBeTruthy()
    return res.json()
  }

  async openIncidentFor(customer: Customer): Promise<Incident | undefined> {
    return (await this.incidents()).find(
      (i) => i.victimId === customer.username && OPEN(i)
    )
  }

  /** Wait for the incident a customer's order raised (decoded through Kafka). */
  async waitForIncident(customer: Customer, orderId: string): Promise<Incident> {
    let found: Incident | undefined
    await expect
      .poll(
        async () => {
          found = (await this.incidents()).find(
            (i) => i.victimId === customer.username && i.sourceOrderId === orderId
          )
          return found?.incidentId
        },
        { message: `incident for order ${orderId}`, timeout: 30_000 }
      )
      .toBeTruthy()
    return found!
  }

  async waitForIncidentState(
    incidentId: string,
    state: IncidentState,
    timeout = 30_000
  ): Promise<Incident> {
    let found: Incident | undefined
    await expect
      .poll(
        async () => {
          found = (await this.incidents()).find((i) => i.incidentId === incidentId)
          return found?.state
        },
        { message: `incident ${incidentId} → ${state}`, timeout }
      )
      .toBe(state)
    return found!
  }

  async waitForResponderState(
    responderId: string,
    state: ResponderUnit["state"],
    timeout = 30_000
  ): Promise<ResponderUnit> {
    let found: ResponderUnit | undefined
    await expect
      .poll(
        async () => {
          found = (await this.responderUnits()).find(
            (r) => r.responderId === responderId
          )
          return found?.state ?? "OFF_DUTY"
        },
        { message: `responder ${responderId} → ${state}`, timeout }
      )
      .toBe(state)
    return found!
  }

  /** Units other than `except` that the command center could dispatch right now. */
  async otherAvailableUnits(except: string[]): Promise<ResponderUnit[]> {
    return (await this.responderUnits()).filter(
      (r) => r.state === "AVAILABLE" && !except.includes(r.responderId)
    )
  }

  // --- responder (responder_service), for cleanup ---------------------------

  async responderDispatches(responder: Account): Promise<ResponderDispatch[]> {
    const res = await this.http.get("/api/v1/responders/dispatches", {
      headers: await this.as(responder, "responder-app"),
    })
    expect(res.ok()).toBeTruthy()
    return res.json()
  }

  async setDuty(responder: Account, onDuty: boolean, at?: { lat: number; lng: number }) {
    const res = await this.http.post("/api/v1/responders/presence", {
      headers: await this.as(responder, "responder-app"),
      data: {
        status: onDuty ? "AVAILABLE" : "OFF_DUTY",
        lat: at?.lat ?? null,
        lng: at?.lng ?? null,
      },
    })
    expect(res.ok(), "POST /api/v1/responders/presence").toBeTruthy()
  }

  /** Walk one of the responder's dispatches through to RESOLVED, as the portal would. */
  async resolveDispatch(responder: Account, incidentId: string): Promise<void> {
    const headers = await this.as(responder, "responder-app")
    const path = `/api/v1/responders/dispatches/${incidentId}`
    const current = (await this.responderDispatches(responder)).find((d) => d.incidentId === incidentId)
    const order = ["DISPATCHED", "ACCEPTED", "EN_ROUTE", "ON_SCENE"]
    let step = current ? order.indexOf(current.status) : -1
    if (step < 0) return // already finished, declined or reassigned
    if (step === 0) {
      await this.http.post(`${path}/accept`, { headers, data: { lat: null, lng: null } })
      step = 1
    }
    for (const status of order.slice(step + 1).concat("RESOLVED")) {
      await this.http.patch(`${path}/status`, { headers, data: { status, lat: null, lng: null } })
    }
  }

  /**
   * Leave the platform as the test found it: close each customer's open
   * incident with their genuine safe PIN, finish anything a responder still
   * holds, then take the responders off duty. Safe to call when there is
   * nothing to clean up.
   */
  async cleanUp(opts: { customers?: Customer[]; responders?: Account[] }) {
    for (const customer of opts.customers ?? []) {
      const open = await this.openIncidentFor(customer)
      if (open) {
        await this.cancelOrder(customer, open.sourceOrderId, customer.safePin)
        await this.waitForIncidentState(open.incidentId, "RESOLVED")
      }
    }
    for (const responder of opts.responders ?? []) {
      const held = (await this.responderDispatches(responder)).filter((d) =>
        ["DISPATCHED", "ACCEPTED", "EN_ROUTE", "ON_SCENE"].includes(d.status)
      )
      for (const d of held) await this.resolveDispatch(responder, d.incidentId)
      await this.setDuty(responder, false)
    }
  }
}
