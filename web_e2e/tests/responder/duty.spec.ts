/**
 * Responder portal: going on and off duty.
 *
 * Duty status is a real presence update: responder_service publishes it on
 * responders.presence-updated and the command center builds its fleet from it,
 * so each step is checked against the command center as well as the screen.
 */

import { places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

const responder = responders.alpha

test.describe("Responder duty status", () => {
  test.beforeEach(async ({ portal }) => {
    await portal.signInAndWait(responder)
  })

  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ responders: [responder] })
  })

  test("going on duty at a location makes the unit available to the command center @smoke", async ({
    portal,
    backend,
  }) => {
    await portal.useDemoLocation(places.downtown.demo)
    await portal.goOnDuty()
    await expect(portal.activeDispatches).toContainText("Standing by.")

    const unit = await backend.waitForResponderState(responder.username, "AVAILABLE")
    expect(unit.lat).toBeCloseTo(places.downtown.lat, 3)
    expect(unit.lng).toBeCloseTo(places.downtown.lng, 3)
  })

  test("changing location while on duty moves the unit", async ({ portal, backend }) => {
    await portal.useDemoLocation(places.downtown.demo)
    await portal.goOnDuty()
    await backend.waitForResponderState(responder.username, "AVAILABLE")

    await portal.useDemoLocation(places.airport.demo)
    await expect
      .poll(async () => {
        const unit = (await backend.responderUnits()).find((r) => r.responderId === responder.username)
        return unit?.lat?.toFixed(3)
      })
      .toBe(places.airport.lat.toFixed(3))
  })

  test("going off duty removes the unit from the available pool", async ({ portal, backend }) => {
    await portal.useDemoLocation(places.downtown.demo)
    await portal.goOnDuty()
    await backend.waitForResponderState(responder.username, "AVAILABLE")

    await portal.goOffDuty()
    await backend.waitForResponderState(responder.username, "OFF_DUTY")
    await expect(portal.activeDispatches).toContainText("Go on duty to receive distress-alert dispatches.")
  })

  test("signing out while on duty takes the unit off duty", async ({ portal, backend }) => {
    await portal.useDemoLocation(places.downtown.demo)
    await portal.goOnDuty()
    await backend.waitForResponderState(responder.username, "AVAILABLE")

    await portal.signOut()
    await backend.waitForResponderState(responder.username, "OFF_DUTY")
  })
})
