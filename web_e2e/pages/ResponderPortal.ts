/** Page object for responder_web_app (the field responder portal). */

import { expect, type Locator, type Page } from "@playwright/test"
import { env, type Account } from "../support/env"

export type DispatchStatus =
  | "DISPATCHED"
  | "ACCEPTED"
  | "EN_ROUTE"
  | "ON_SCENE"
  | "RESOLVED"
  | "DECLINED"
  | "REASSIGNED"
  | "WITHDRAWN"

export class ResponderPortal {
  constructor(readonly page: Page) {}

  // --- sign-in ---------------------------------------------------------------

  async open() {
    await this.page.goto(env.responderUrl)
  }

  get loginHeading() {
    return this.page.getByRole("heading", { name: "Sign in to start your shift" })
  }

  get loginError() {
    return this.page.getByRole("alert")
  }

  async signIn(account: Account) {
    await this.open()
    await this.page.getByLabel("Username").fill(account.username)
    await this.page.getByLabel("Password").fill(account.password)
    await this.page.getByRole("button", { name: "Sign in" }).click()
  }

  /** Sign in and wait for the dashboard and its live feed. */
  async signInAndWait(account: Account & { fullName: string }) {
    await this.signIn(account)
    await expect(this.page.getByRole("heading", { level: 1, name: account.fullName })).toBeVisible()
    await expect(this.connection).toHaveText(/Socket\.IO Live/, { timeout: 30_000 })
  }

  get connection() {
    return this.page.getByRole("status").filter({ hasText: "Socket.IO" })
  }

  get signOutButton() {
    return this.page.getByRole("button", { name: "Sign out" })
  }

  async signOut() {
    await this.signOutButton.click()
    await expect(this.loginHeading).toBeVisible()
  }

  // --- duty ------------------------------------------------------------------

  get dutyPanel() {
    return this.page.getByRole("region", { name: "Duty status" })
  }

  get dutyStatus() {
    return this.dutyPanel.locator("p.text-lg")
  }

  /** Use one of the portal's fixed demo locations instead of device GPS. */
  async useDemoLocation(label: string) {
    await this.dutyPanel.getByLabel("Location").selectOption({ label: `Demo: ${label}` })
    await expect(this.dutyPanel.getByText(/^-?\d+\.\d{5}, -?\d+\.\d{5}$/)).toBeVisible()
  }

  async goOnDuty() {
    await this.dutyPanel.getByRole("button", { name: "Go on duty" }).click()
    await expect(this.dutyStatus).toHaveText("On duty — receiving dispatches")
  }

  async goOffDuty() {
    await this.dutyPanel.getByRole("button", { name: "Go off duty" }).click()
    await expect(this.dutyStatus).toHaveText("Off duty")
  }

  // --- dispatches --------------------------------------------------------------

  dispatchCard(incidentId: string): Locator {
    return this.page.locator(`[data-testid="dispatch-card"][data-incident-id="${incidentId}"]`)
  }

  get activeDispatches() {
    return this.page.getByRole("region", { name: "Active dispatches" })
  }

  get newDispatchBanner() {
    return this.page.getByRole("alert").filter({ hasText: "New distress-alert dispatch" })
  }

  async expectDispatch(incidentId: string, status: DispatchStatus, timeout = 30_000) {
    await expect(this.dispatchCard(incidentId)).toHaveAttribute("data-status", status, { timeout })
  }

  /** Press the card's next lifecycle button and wait for the new status. */
  async advance(incidentId: string, button: RegExp | string, next: DispatchStatus) {
    const card = this.dispatchCard(incidentId)
    await card.getByRole("button", { name: button }).click()
    await this.expectDispatch(incidentId, next)
  }

  async accept(incidentId: string) {
    await this.advance(incidentId, "Accept dispatch", "ACCEPTED")
  }

  async enRoute(incidentId: string) {
    await this.advance(incidentId, /en route/, "EN_ROUTE")
  }

  async onScene(incidentId: string) {
    await this.advance(incidentId, "Arrived on scene", "ON_SCENE")
  }

  /** Resolving needs a second tap to confirm. The card then leaves the active list. */
  async resolve(incidentId: string) {
    const card = this.dispatchCard(incidentId)
    await card.getByRole("button", { name: "Resolve incident" }).click()
    await card.getByRole("button", { name: "Tap again to confirm" }).click()
    await expect(this.activeDispatches.locator(`[data-incident-id="${incidentId}"]`)).toHaveCount(0)
  }

  async decline(incidentId: string, reason: string) {
    const card = this.dispatchCard(incidentId)
    await card.getByRole("button", { name: "Decline", exact: true }).click()
    await card.getByLabel("Why are you declining?").selectOption(reason)
    await card.getByRole("button", { name: "Confirm decline" }).click()
  }

  /**
   * Hand an en-route dispatch off because of a problem on the responder's
   * side (vehicle, medical, safety). On the wire this is a DECLINED status.
   */
  async requestTransfer(incidentId: string, reason: string) {
    const card = this.dispatchCard(incidentId)
    await card.getByRole("button", { name: "Request Transfer" }).click()
    await card.getByLabel("Why do you need this transferred?").selectOption(reason)
    await card.getByRole("button", { name: "Confirm transfer request" }).click()
    await expect(this.activeDispatches.locator(`[data-incident-id="${incidentId}"]`)).toHaveCount(0)
  }

  /** The duty panel's "unavailable" notice shown after a transfer request. */
  get midCallIssue() {
    return this.dutyPanel.getByText(/^Unavailable — /)
  }

  async clearMidCallIssue() {
    await this.dutyPanel.getByRole("button", { name: /Issue resolved/ }).click()
    await expect(this.dutyStatus).toHaveText("On duty — receiving dispatches")
  }

  get history() {
    return this.page.getByRole("region", { name: "Earlier dispatches" })
  }

  // --- archive -----------------------------------------------------------------

  async openArchive() {
    await this.page.getByRole("button", { name: "Open investigation archive" }).click()
    await expect(this.page.getByRole("heading", { name: "Investigation archive" })).toBeVisible()
  }
}
