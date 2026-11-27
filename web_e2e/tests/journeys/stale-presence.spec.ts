/**
 * GitHub #42: a responder whose app closes without going off duty (tab
 * closed, crash, network loss) must not stay AVAILABLE forever. The command
 * center stops trusting a unit it has not heard from within the presence
 * timeout, and does not dispatch to it.
 *
 * Closing the browser context without signing out is exactly "the tab was
 * closed": no OFF_DUTY is ever sent.
 */

import { customers, env, places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

const silent = responders.alpha // closes the app without signing off
const steady = responders.bravo // keeps the app open the whole time
const customer = customers.lifecycle

test.describe("Responder that disappears without going off duty (#42)", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ customers: [customer], responders: [silent, steady] })
  })

  test("is taken off duty after the presence timeout and is never dispatched, while a live unit stays on duty", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    const timeoutMs = env.presenceTimeoutSeconds * 1000
    test.setTimeout(timeoutMs + 120_000)

    const others = await backend.otherAvailableUnits([silent.username, steady.username])
    test.skip(others.length > 0, `Other units on duty (${others.map((o) => o.responderId).join(", ")}) could take the order.`)

    const cc = await openCc()
    const silentPortal = await openPortal()
    const steadyPortal = await openPortal()

    await silentPortal.signInAndWait(silent)
    await silentPortal.useDemoLocation(places.chinook.demo)
    await silentPortal.goOnDuty()
    await steadyPortal.signInAndWait(steady)
    await steadyPortal.useDemoLocation(places.downtown.demo)
    await steadyPortal.goOnDuty()
    await backend.waitForResponderState(silent.username, "AVAILABLE")
    await backend.waitForResponderState(steady.username, "AVAILABLE")

    await test.step("the silent responder's app closes without signing off", async () => {
      await silentPortal.page.context().close()
    })

    await test.step("within the presence timeout the command center takes it off duty", async () => {
      await backend.waitForResponderState(silent.username, "OFF_DUTY", timeoutMs + 30_000)
      await cc.openFleet()
      await expect(cc.fleetUnit(silent.username)).toHaveAttribute("data-state", "OFF_DUTY")
      await cc.page.getByRole("button", { name: "Close Responder Fleet drawer" }).click()
    })

    await test.step("the responder still sending heartbeats is untouched", async () => {
      const unit = (await backend.responderUnits()).find((r) => r.responderId === steady.username)
      expect(unit?.state).toBe("AVAILABLE")
    })

    await test.step("an order right where the silent unit was goes to the live unit instead", async () => {
      const orderId = await backend.placeOrder(customer, places.chinook)
      const { incidentId: id } = await backend.waitForIncident(customer, orderId)
      await steadyPortal.expectDispatch(id, "DISPATCHED")
      const incident = (await backend.incidents()).find((i) => i.incidentId === id)!
      expect(incident.assignedResponderId).toBe(steady.username)
    })
  })

  test("a unit that goes silent while holding a call has the call withdrawn from its own inbox too", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    const timeoutMs = env.presenceTimeoutSeconds * 1000
    test.setTimeout(timeoutMs + 120_000)

    const others = await backend.otherAvailableUnits([silent.username, steady.username])
    test.skip(others.length > 0, `Other units on duty (${others.map((o) => o.responderId).join(", ")}) could take the order.`)

    const cc = await openCc()
    const silentPortal = await openPortal()
    await silentPortal.signInAndWait(silent)
    await silentPortal.useDemoLocation(places.chinook.demo)
    await silentPortal.goOnDuty()
    await backend.waitForResponderState(silent.username, "AVAILABLE")

    const orderId = await backend.placeOrder(customer, places.chinook)
    const { incidentId: id } = await backend.waitForIncident(customer, orderId)
    await silentPortal.expectDispatch(id, "DISPATCHED")

    await test.step("the app closes without signing off while the offer is open", async () => {
      await silentPortal.page.context().close()
    })

    await test.step("after the presence timeout the unit is off duty and the call is withdrawn from it", async () => {
      await backend.waitForResponderState(silent.username, "OFF_DUTY", timeoutMs + 30_000)
      await expect
        .poll(async () => (await backend.responderDispatches(silent)).find((d) => d.incidentId === id)?.status)
        .toBe("WITHDRAWN")
      const incident = (await backend.incidents()).find((i) => i.incidentId === id)!
      expect(incident.assignedResponderId).toBeNull()
      await cc.expectRowState(id, "NEEDS_REVIEW")
    })

    await test.step("signing back in shows no active call", async () => {
      const back = await openPortal()
      await back.signInAndWait(silent)
      await expect(back.activeDispatches.locator(`[data-incident-id="${id}"]`)).toHaveCount(0)
    })
  })
})
