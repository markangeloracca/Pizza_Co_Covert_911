/** Page object for command_center_web_app (the dispatcher dashboard). */

import { expect, type Locator, type Page } from "@playwright/test"
import { env } from "../support/env"

export type QueueFilter =
  | "Active Queue"
  | "P1 Critical"
  | "Needs Review"
  | "Awaiting Unit"
  | "Resolved"

export class CommandCenter {
  constructor(readonly page: Page) {}

  async open() {
    await this.page.goto(env.commandCenterUrl)
    await expect(this.connection).toHaveAttribute("data-socket", "live", { timeout: 30_000 })
  }

  /** The top-right pill: Socket.IO Live / REST Connected / Backend Offline. */
  get connection() {
    return this.page.getByTestId("cc-connection")
  }

  get rail() {
    return this.page.getByRole("complementary", { name: "Command Center Navigation Rail" })
  }

  // --- incident queue ------------------------------------------------------------

  get searchBox() {
    return this.page.getByRole("combobox")
  }

  filterChip(name: QueueFilter): Locator {
    return this.page
      .getByRole("navigation", { name: "Filter incidents by status" })
      .getByRole("button", { name: new RegExp(`^${name}`) })
  }

  async filter(name: QueueFilter) {
    await this.filterChip(name).click()
    await expect(this.filterChip(name)).toHaveAttribute("aria-pressed", "true")
  }

  get rows() {
    return this.page.getByTestId("incident-row")
  }

  row(incidentId: string): Locator {
    return this.page.locator(`[data-testid="incident-row"][data-incident-id="${incidentId}"]`)
  }

  async expectRowState(incidentId: string, state: string, timeout = 30_000) {
    await expect(this.row(incidentId)).toHaveAttribute("data-state", state, { timeout })
  }

  async search(text: string) {
    await this.searchBox.fill(text)
  }

  // --- incident dialog -----------------------------------------------------------

  get dialog() {
    return this.page.getByRole("dialog").filter({ has: this.page.locator("#incident-dialog-title") })
  }

  async openIncident(incidentId: string) {
    await this.row(incidentId).click()
    await expect(this.dialog).toBeVisible()
    await expect(this.dialog.getByText(incidentId, { exact: true })).toBeVisible()
  }

  async closeIncident() {
    await this.dialog.getByRole("button", { name: "Close incident dialog" }).click()
    await expect(this.dialog).toBeHidden()
  }

  dispatchUnit(responderId: string): Locator {
    return this.dialog.locator(`[data-testid="dispatch-unit"][data-responder-id="${responderId}"]`)
  }

  /** Manually dispatch (or reassign) a unit from the open incident dialog. */
  async assignUnit(responderId: string) {
    const unit = this.dispatchUnit(responderId)
    await unit.getByRole("button", { name: "Assign Unit" }).click()
    await expect(unit.getByRole("button", { name: "Assigned" })).toBeVisible()
  }

  // --- fleet drawer ------------------------------------------------------------------

  get fleetDrawer() {
    return this.page.getByRole("dialog", { name: "Responder Fleet Telemetry Drawer" })
      .or(this.page.getByLabel("Responder Fleet Telemetry Drawer"))
  }

  async openFleet() {
    await this.page.getByRole("button", { name: /Units Ready/ }).click()
    await expect(this.fleetDrawer).toBeVisible()
  }

  fleetUnit(responderId: string): Locator {
    return this.page.locator(`[data-testid="fleet-unit"][data-responder-id="${responderId}"]`)
  }

  // --- archive -------------------------------------------------------------------------

  get archive() {
    return this.page.getByRole("dialog").filter({ has: this.page.locator("#incident-archive-title") })
  }

  async openArchive() {
    await this.rail.getByTitle(/^Incident Archive/).click()
    await expect(this.archive).toBeVisible()
  }

  // --- operator session --------------------------------------------------------------

  get operatorPill() {
    return this.page.getByTestId("cc-operator-pill")
  }

  // --- toasts ----------------------------------------------------------------------------

  toast(text: string | RegExp): Locator {
    return this.page.locator("[data-sonner-toast]").filter({ hasText: text })
  }
}
