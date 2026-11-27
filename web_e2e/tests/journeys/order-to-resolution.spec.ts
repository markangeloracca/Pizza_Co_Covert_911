/**
 * The system's critical path, across every part of it.
 *
 *   customer orders (order_app's POST /order)
 *     → orders.placed → adapter decodes → incidents.decoded
 *     → command center creates the incident and dispatches the nearest unit
 *     → dashboard shows it live (Socket.IO)
 *     → responder portal raises the alarm (live feed)
 *   responder accepts → en route → on scene → resolves
 *     → dispatches.status-changed → dashboard and the customer's order follow
 */

import { customers, places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"
import { requireExclusiveMatch } from "./guards"

const responder = responders.alpha
const customer = customers.lifecycle
const place = places.chinook

test.describe("Order to resolution", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ customers: [customer], responders: [responder] })
  })

  test("a covert order is dispatched, worked and resolved, and every screen follows @smoke", async ({
    backend,
    openCc,
    openPortal,
  }) => {
    await requireExclusiveMatch(backend, place, [responder.username])

    // A dispatcher is watching the dashboard; a responder is on duty nearby.
    const cc = await openCc()
    const portal = await openPortal()
    await portal.signInAndWait(responder)
    await portal.useDemoLocation(place.demo)
    await portal.goOnDuty()
    await backend.waitForResponderState(responder.username, "AVAILABLE")

    // The customer orders a pizza: Cheese Classic, Personal, Thin.
    const orderId = await backend.placeOrder(customer, place)
    const incident = await backend.waitForIncident(customer, orderId)
    const id = incident.incidentId

    // Decoded by the adapter: medical, P3, suspect fled.
    expect(incident.incidentCategory).toBe("MEDICAL_EMERGENCY")
    expect(incident.priorityLevel).toBe("PRIORITY_3_LOW")

    await test.step("the dashboard shows the new incident live, dispatched to the nearest unit", async () => {
      await expect(cc.row(id)).toBeVisible()
      await expect(cc.row(id)).toContainText(customer.fullName)
      await cc.expectRowState(id, "DISPATCHED")
      await cc.openIncident(id)
      await expect(cc.dispatchUnit(responder.username).getByRole("button", { name: "Assigned" })).toBeVisible()
      await cc.closeIncident()
    })

    await test.step("the responder is alerted with the decoded situation", async () => {
      await portal.expectDispatch(id, "DISPATCHED")
      await expect(portal.newDispatchBanner).toBeVisible()
      const card = portal.dispatchCard(id)
      await expect(card).toContainText("Medical emergency")
      await expect(card).toContainText("P3 · Low")
      await expect(card).toContainText(customer.fullName)
      // Going off duty is blocked while a dispatch is pending.
      await expect(portal.dutyPanel.getByRole("button", { name: "Go off duty" })).toBeDisabled()
    })

    await expect.poll(() => backend.orderStatus(customer, orderId)).toBe("PREPARING_IN_KITCHEN")

    await test.step("accept", async () => {
      await portal.accept(id)
      await expect(portal.dutyStatus).toHaveText("Busy — on an active dispatch")
      await cc.expectRowState(id, "ACCEPTED")
      await backend.waitForResponderState(responder.username, "BUSY")
      await expect.poll(() => backend.orderStatus(customer, orderId)).toBe("IN_THE_OVEN")
    })

    await test.step("en route", async () => {
      await portal.enRoute(id)
      await cc.expectRowState(id, "EN_ROUTE")
      await expect.poll(() => backend.orderStatus(customer, orderId)).toBe("OUT_FOR_DELIVERY")
    })

    await test.step("on scene", async () => {
      await portal.onScene(id)
      await cc.expectRowState(id, "ON_SCENE")
    })

    await test.step("resolve", async () => {
      await portal.resolve(id)
      await expect(portal.history).toBeVisible()
      await backend.waitForIncidentState(id, "RESOLVED")
      await backend.waitForResponderState(responder.username, "AVAILABLE")
      await expect.poll(() => backend.orderStatus(customer, orderId)).toBe("DELIVERED")

      // Gone from the active queue, listed under Resolved.
      await expect(cc.row(id)).toBeHidden()
      await cc.filter("Resolved")
      await cc.expectRowState(id, "RESOLVED")
    })
  })
})
