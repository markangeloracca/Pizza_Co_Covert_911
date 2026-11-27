/**
 * A responder declines, and the command center re-matches at once to the next
 * nearest unit, who never gets offered the same incident twice.
 */

import { customers, places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

const near = responders.alpha // on the order's location
const far = responders.bravo // ~5 km away
const customer = customers.reassign

test.describe("Decline and reassignment", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ customers: [customer], responders: [near, far] })
  })

  test("a declined dispatch goes to the next nearest unit", async ({ backend, openCc, openPortal }) => {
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

    // Nearest unit first.
    await nearPortal.expectDispatch(id, "DISPATCHED")
    await expect(farPortal.dispatchCard(id)).toHaveCount(0)

    await test.step("the near unit declines with a reason", async () => {
      await nearPortal.decline(id, "Too far / unable to reach in time")
      await expect(nearPortal.activeDispatches.locator(`[data-incident-id="${id}"]`)).toHaveCount(0)
      await expect(nearPortal.dutyStatus).toHaveText("On duty — receiving dispatches")
    })

    await test.step("the command center re-matches to the far unit", async () => {
      await farPortal.expectDispatch(id, "DISPATCHED")
      await expect(farPortal.newDispatchBanner).toBeVisible()
      await cc.expectRowState(id, "DISPATCHED")

      const incident = (await backend.incidents()).find((i) => i.incidentId === id)!
      expect(incident.assignedResponderId).toBe(far.username)
      expect(incident.declinedResponderIds).toContain(near.username)
      await backend.waitForResponderState(near.username, "AVAILABLE")
    })

    await test.step("the dashboard shows the new assignment", async () => {
      await cc.openIncident(id)
      await expect(cc.dispatchUnit(far.username).getByRole("button", { name: "Assigned" })).toBeVisible()
      await expect(cc.dispatchUnit(near.username).getByRole("button", { name: "Assign Unit" })).toBeVisible()
    })

    await farPortal.accept(id)
    await cc.expectRowState(id, "ACCEPTED")
  })
})
