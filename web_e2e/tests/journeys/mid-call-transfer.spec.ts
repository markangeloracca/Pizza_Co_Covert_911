/**
 * GitHub #46: a responder who asks for a transfer mid-call (vehicle broke
 * down, medical issue…) is on duty but cannot take work. The command center
 * must know that, not reset them to AVAILABLE straight away.
 *
 * "Request Transfer" is a DECLINED status sent while EN_ROUTE.
 */

import { customers, places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

const near = responders.alpha // on the order's location, will request the transfer
const far = responders.bravo // ~5 km away, takes the incident over
const customer = customers.reassign
const REASON = "Vehicle or equipment issue"

test.describe("Mid-call transfer request (#46)", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ customers: [customer], responders: [near, far] })
  })

  test("the unit becomes UNAVAILABLE with its reason, is not dispatched or assignable, and recovers when ready", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    const others = await backend.otherAvailableUnits([near.username, far.username])
    test.skip(others.length > 0, `Other units on duty (${others.map((o) => o.responderId).join(", ")}) could take the re-match.`)

    const cc = await openCc()
    const nearPortal = await openPortal()
    const farPortal = await openPortal()
    await nearPortal.signInAndWait(near)
    await nearPortal.useDemoLocation(places.chinook.demo)
    await nearPortal.goOnDuty()
    await farPortal.signInAndWait(far)
    await farPortal.useDemoLocation(places.downtown.demo)
    await farPortal.goOnDuty()
    await backend.waitForResponderState(near.username, "AVAILABLE")
    await backend.waitForResponderState(far.username, "AVAILABLE")

    const orderId = await backend.placeOrder(customer, places.chinook)
    const { incidentId: id } = await backend.waitForIncident(customer, orderId)
    await nearPortal.expectDispatch(id, "DISPATCHED")
    await nearPortal.accept(id)
    await nearPortal.enRoute(id)

    await test.step("the responder requests a transfer while en route", async () => {
      await nearPortal.requestTransfer(id, REASON)
      await expect(nearPortal.midCallIssue).toContainText(REASON)
    })

    await test.step("the incident goes to the next unit", async () => {
      await farPortal.expectDispatch(id, "DISPATCHED")
      await cc.expectRowState(id, "DISPATCHED")
    })

    await test.step("the command center marks the unit UNAVAILABLE with the reason, not AVAILABLE", async () => {
      const unit = await backend.waitForResponderState(near.username, "UNAVAILABLE")
      expect(unit.unavailableReason).toBe(REASON)
      expect(unit.unavailableUntil).toBeTruthy()

      await cc.openFleet()
      const card = cc.fleetUnit(near.username)
      await expect(card).toHaveAttribute("data-state", "UNAVAILABLE")
      await expect(card).toContainText(REASON)
      await cc.page.getByRole("button", { name: "Close Responder Fleet drawer" }).click()
    })

    await test.step("its 15-second heartbeats do not quietly make it AVAILABLE again", async () => {
      await nearPortal.page.waitForTimeout(20_000)
      const unit = (await backend.responderUnits()).find((r) => r.responderId === near.username)
      expect(unit?.state).toBe("UNAVAILABLE")
    })

    await test.step("the dispatcher cannot assign it by hand", async () => {
      await cc.openIncident(id)
      await expect(cc.dispatchUnit(near.username).getByRole("button", { name: /Unavailable/ })).toBeDisabled()
      await cc.closeIncident()
    })

    await test.step("a new incident nearby is not offered to it", async () => {
      const second = customers.dispatcher
      try {
        const secondOrder = await backend.placeOrder(second, places.chinook)
        const incident = await backend.waitForIncident(second, secondOrder)
        await expect
          .poll(async () => (await backend.incidents()).find((i) => i.incidentId === incident.incidentId)?.state)
          .toMatch(/AWAITING_RESPONDER|NEEDS_REVIEW/)
        const after = (await backend.incidents()).find((i) => i.incidentId === incident.incidentId)!
        expect(after.assignedResponderId).not.toBe(near.username)
      } finally {
        await backend.cleanUp({ customers: [second] })
      }
    })

    await test.step("once the responder says they are ready, the unit is AVAILABLE again", async () => {
      await nearPortal.clearMidCallIssue()
      const unit = await backend.waitForResponderState(near.username, "AVAILABLE")
      expect(unit.unavailableReason ?? null).toBeNull()
    })
  })
})
