/** Command center: the dashboard shell, live connection, queue filters and search. */

import { places, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

test.describe("Dispatcher dashboard", () => {
  test.beforeEach(async ({ cc }) => {
    await cc.open()
  })

  test("loads with a live Socket.IO connection to the command center @smoke", async ({ cc }) => {
    await expect(cc.connection).toContainText("Socket.IO Live")
    await expect(cc.rail).toBeVisible()
    await expect(cc.filterChip("Active Queue")).toHaveAttribute("aria-pressed", "true")
  })

  test("shows the same incidents the command center holds", async ({ cc, backend }) => {
    await cc.filter("Resolved")
    const resolvedInApi = (await backend.incidents()).filter((i) => i.state === "RESOLVED").length
    await expect(cc.rows).toHaveCount(resolvedInApi)
  })

  test("each status filter shows only matching incidents", async ({ cc }) => {
    // Rows that leave the queue animate out (framer-motion), so they stay in the DOM for a
    // moment after the filter changes. Poll until the list has settled instead of reading it once.
    const states = () => cc.rows.evaluateAll((rows) => rows.map((r) => r.getAttribute("data-state")))

    await cc.filter("Resolved")
    await expect.poll(async () => (await states()).filter((s) => s !== "RESOLVED")).toEqual([])

    await cc.filter("Active Queue")
    await expect.poll(async () => (await states()).filter((s) => s === "RESOLVED")).toEqual([])
  })

  test("search narrows the queue and clearing it restores the list", async ({ cc, backend, page }) => {
    await cc.filter("Resolved")
    const any = (await backend.incidents()).find((i) => i.state === "RESOLVED")
    test.skip(!any, "No resolved incidents to search")

    const before = await cc.rows.count()
    await cc.search(any!.incidentId)
    await expect(cc.rows).toHaveCount(1)
    await expect(cc.row(any!.incidentId)).toBeVisible()

    await cc.search("no-incident-matches-this")
    await expect(cc.rows).toHaveCount(0)

    await page.getByRole("button", { name: "Clear search" }).click()
    await expect(cc.rows).toHaveCount(before)
  })

  test("keyboard: / focuses search and A toggles the archive", async ({ cc, page }) => {
    await page.locator("body").click({ position: { x: 900, y: 450 } })
    await page.keyboard.press("/")
    await expect(cc.searchBox).toBeFocused()

    await cc.searchBox.blur()
    await page.keyboard.press("a")
    await expect(cc.archive).toBeVisible()
    await page.keyboard.press("a")
    await expect(cc.archive).toBeHidden()
  })

  test("the queue panel collapses to a pill and expands again", async ({ cc, page }) => {
    await page.getByRole("button", { name: "Hide incident queue panel" }).click()
    await expect(cc.searchBox).toBeHidden()
    await page.getByRole("button", { name: /Tactical Queue \(\d+\)/ }).click()
    await expect(cc.searchBox).toBeVisible()
  })
})

test.describe("Responder fleet drawer", () => {
  const responder = responders.alpha

  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ responders: [responder] })
  })

  test("a responder going on duty appears in the fleet live, then leaves it", async ({ cc, backend }) => {
    await cc.open()
    await backend.setDuty(responder, true, places.downtown)

    await cc.openFleet()
    await expect(cc.fleetUnit(responder.username)).toHaveAttribute("data-state", "AVAILABLE")
    await expect(cc.page.getByRole("button", { name: /Units Ready/ })).toContainText(/[1-9]\d*\/\d+ Units Ready/)

    await backend.setDuty(responder, false)
    await expect(cc.fleetUnit(responder.username)).toHaveAttribute("data-state", "OFF_DUTY")
  })
})
