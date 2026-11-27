/**
 * The customer cancels their order. To the caller both PINs look identical;
 * to the command center they are opposites:
 *   genuine safe PIN → the incident closes and the unit is stood down
 *   any other PIN    → duress: the incident escalates to P1 and stays open
 */

import { customers, places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"
import type { CommandCenter } from "../../pages/CommandCenter"
import type { ResponderPortal } from "../../pages/ResponderPortal"
import type { Backend } from "../../support/backend"
import { requireExclusiveMatch } from "./guards"

const responder = responders.alpha
const customer = customers.cancel
const place = places.chinook

test.describe("Order cancellation", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ customers: [customer], responders: [responder] })
  })

  type JourneyFixtures = {
    backend: Backend
    openCc: () => Promise<CommandCenter>
    openPortal: () => Promise<ResponderPortal>
  }

  async function dispatchAnOrder({ backend, openCc, openPortal }: JourneyFixtures) {
    await requireExclusiveMatch(backend, place, [responder.username])
    const cc = await openCc()
    const portal = await openPortal()
    await portal.signInAndWait(responder)
    await portal.useDemoLocation(place.demo)
    await portal.goOnDuty()
    await backend.waitForResponderState(responder.username, "AVAILABLE")

    const orderId = await backend.placeOrder(customer, place)
    const { incidentId } = await backend.waitForIncident(customer, orderId)
    await portal.expectDispatch(incidentId, "DISPATCHED")
    await portal.accept(incidentId)
    await cc.expectRowState(incidentId, "ACCEPTED")
    return { cc, portal, orderId, incidentId }
  }

  test("cancelling with the genuine safe PIN closes the incident and frees the unit @smoke", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    const { cc, orderId, incidentId: id } = await dispatchAnOrder({ backend, openCc, openPortal })

    await backend.cancelOrder(customer, orderId, customer.safePin)

    await backend.waitForIncidentState(id, "RESOLVED")
    await backend.waitForResponderState(responder.username, "AVAILABLE")
    await expect(cc.row(id)).toBeHidden()
    await cc.filter("Resolved")
    await cc.expectRowState(id, "RESOLVED")
  })

  test("the responder is told their unit was stood down after a safe-PIN cancel", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    // KNOWN BUG. On a verified cancel, command_center_service closes the
    // incident and marks the unit AVAILABLE (handleVerifiedCancellation), but
    // publishes nothing, so responder_service and the portal never hear of it.
    // The responder keeps working a cancelled call while the command center
    // can already dispatch them another one. Remove test.fail() once fixed.
    test.fail(true, "Command center does not notify responder_service when a call is cancelled with the safe PIN")

    const { portal, orderId, incidentId: id } = await dispatchAnOrder({ backend, openCc, openPortal })
    await backend.cancelOrder(customer, orderId, customer.safePin)
    await backend.waitForIncidentState(id, "RESOLVED")

    await expect(portal.activeDispatches.locator(`[data-incident-id="${id}"]`)).toHaveCount(0, { timeout: 20_000 })
    await expect(portal.dutyPanel.getByRole("button", { name: "Go off duty" })).toBeEnabled()
  })

  test("cancelling with any other PIN raises a duress escalation instead", async ({ backend, openCc, openPortal }) => {
    const { cc, portal, orderId, incidentId: id } = await dispatchAnOrder({ backend, openCc, openPortal })

    await backend.cancelOrder(customer, orderId, "0000")

    await test.step("the dashboard escalates it to P1 duress, at the top of the queue", async () => {
      await expect(cc.row(id)).toContainText("DURESS PIN 9999")
      await expect(cc.toast(/DURESS PIN 9999 Escalation/)).toBeVisible()
      await expect(cc.rows.first()).toHaveAttribute("data-incident-id", id)
      const incident = (await backend.incidents()).find((i) => i.incidentId === id)!
      expect(incident.state).not.toBe("RESOLVED")
      expect(incident.priorityLevel).toBe("PRIORITY_1_CRITICAL_IMMEDIATE")
      expect(incident.tacticalFlags).toContain("COERCION_DURESS_ALERT")
    })

    await test.step("the responder keeps the dispatch, now marked critical", async () => {
      await expect(portal.dispatchCard(id)).toContainText("P1 · Critical")
      await expect(portal.dispatchCard(id)).toHaveAttribute("data-status", /ACCEPTED|EN_ROUTE|ON_SCENE/)
    })

    // Close it out properly so the escalation does not linger.
    await portal.enRoute(id)
    await portal.onScene(id)
    await portal.resolve(id)
    await backend.waitForIncidentState(id, "RESOLVED")
  })
})
