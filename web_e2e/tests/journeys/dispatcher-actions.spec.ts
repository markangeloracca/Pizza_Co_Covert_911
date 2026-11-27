/**
 * What a dispatcher does by hand: work an incident nobody can take yet,
 * override its triage, and reassign a dispatch to a different unit.
 */

import { customers, places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"
import { requireExclusiveMatch } from "./guards"

const customer = customers.dispatcher
const alpha = responders.alpha
const bravo = responders.bravo

test.describe("Dispatcher actions", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ customers: [customer], responders: [alpha, bravo] })
  })

  test("an incident waits for a unit, the dispatcher re-triages it, and it is dispatched when a unit comes on duty", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    const others = await backend.otherAvailableUnits([])
    test.skip(others.length > 0, `Units already on duty (${others.map((o) => o.responderId).join(", ")}) would take it.`)

    const cc = await openCc()
    const orderId = await backend.placeOrder(customer, places.chinook)
    const { incidentId: id } = await backend.waitForIncident(customer, orderId)

    await test.step("with nobody on duty the incident waits", async () => {
      await cc.expectRowState(id, "AWAITING_RESPONDER")
      await cc.filter("Awaiting Unit")
      await expect(cc.row(id)).toBeVisible()
      await cc.filter("Active Queue")
    })

    await test.step("the dispatcher escalates it to P1 with a note", async () => {
      await cc.openIncident(id)
      await cc.dialog.getByLabel("Priority Level").selectOption("PRIORITY_1_CRITICAL_IMMEDIATE")
      await cc.dialog.getByLabel("Append Operator Note").fill("E2E: escalated by dispatcher")
      await cc.dialog.getByRole("button", { name: "Save Triage Classification" }).click()
      await expect(cc.toast(`Triage classification updated for ${id}`)).toBeVisible()
      await expect
        .poll(async () => (await backend.incidents()).find((i) => i.incidentId === id)?.priorityLevel)
        .toBe("PRIORITY_1_CRITICAL_IMMEDIATE")
      await cc.closeIncident()
      await cc.filter("P1 Critical")
      await expect(cc.row(id)).toBeVisible()
      await cc.filter("Active Queue")
    })

    await test.step("a unit coming on duty is matched to it straight away", async () => {
      const portal = await openPortal()
      await portal.signInAndWait(alpha)
      await portal.useDemoLocation(places.chinook.demo)
      await portal.goOnDuty()
      await portal.expectDispatch(id, "DISPATCHED")
      await expect(portal.dispatchCard(id)).toContainText("P1 · Critical")
      await cc.expectRowState(id, "DISPATCHED")
    })
  })

  test("the dispatcher reassigns a dispatch to a different unit", async ({ backend, openCc, openPortal }) => {
    await requireExclusiveMatch(backend, places.chinook, [alpha.username, bravo.username])

    const cc = await openCc()
    const nearPortal = await openPortal()
    const otherPortal = await openPortal()

    await nearPortal.signInAndWait(bravo)
    await nearPortal.useDemoLocation(places.chinook.demo)
    await nearPortal.goOnDuty()
    await otherPortal.signInAndWait(alpha)
    await otherPortal.useDemoLocation(places.airport.demo)
    await otherPortal.goOnDuty()
    await backend.waitForResponderState(bravo.username, "AVAILABLE")
    await backend.waitForResponderState(alpha.username, "AVAILABLE")

    const orderId = await backend.placeOrder(customer, places.chinook)
    const { incidentId: id } = await backend.waitForIncident(customer, orderId)
    await nearPortal.expectDispatch(id, "DISPATCHED")

    await test.step("the dispatcher assigns the other unit from the incident dialog", async () => {
      await cc.openIncident(id)
      await cc.assignUnit(alpha.username)
      await expect(cc.toast(new RegExp(`Dispatched .* to ${id}`))).toBeVisible()
    })

    await test.step("the new unit is alerted and the old one is told it was reassigned", async () => {
      await otherPortal.expectDispatch(id, "DISPATCHED")
      await expect(nearPortal.page.getByRole("alert").filter({ hasText: "reassigned" })).toBeVisible()
      await expect(nearPortal.activeDispatches.locator(`[data-incident-id="${id}"]`)).toHaveCount(0)
      await expect
        .poll(async () => (await backend.incidents()).find((i) => i.incidentId === id)?.assignedResponderId)
        .toBe(alpha.username)
    })

    await test.step("the dashboard shows the old unit free again, matching its own app", async () => {
      await expect(cc.dispatchUnit(bravo.username)).toContainText("State: AVAILABLE")
      await expect(cc.dispatchUnit(alpha.username)).toContainText("State: RESERVED")
      await cc.closeIncident()
      await cc.openFleet()
      await expect(cc.fleetUnit(bravo.username)).toHaveAttribute("data-state", "AVAILABLE")
      await expect(cc.fleetUnit(alpha.username)).toHaveAttribute("data-state", "RESERVED")
      const units = await backend.responderUnits()
      const old = units.find((u) => u.responderId === bravo.username)
      expect(old?.state).toBe("AVAILABLE")
      expect(old?.assignedIncidentId ?? null).toBeNull()
      await expect(nearPortal.activeDispatches.locator("[data-incident-id]")).toHaveCount(0)
    })
  })
})
