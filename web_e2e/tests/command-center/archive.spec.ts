/** Command center: the incident archive and after-action review. */

import { expect, test } from "../../support/fixtures"

const SAMPLES = ["inc-arch-901", "inc-arch-902", "inc-arch-903"]

test.describe("Incident archive", () => {
  test.beforeEach(async ({ cc }) => {
    await cc.open()
    await cc.openArchive()
  })

  test("lists resolved incidents from the command center", async ({ cc, backend }) => {
    const resolved = (await backend.incidents()).filter((i) => i.state === "RESOLVED")
    test.skip(resolved.length === 0, "No resolved incidents yet")
    await expect(cc.archive.locator(`[data-testid="archive-row"][data-incident-id="${resolved[0].incidentId}"]`)).toBeVisible()
  })

  test("loads the sample archive and opens a case for review", async ({ cc, page }) => {
    // Samples are client-side only: nothing is written to the command center.
    await cc.archive.getByTitle(/Populate sample/).click()
    await expect(cc.toast("Loaded 3 sample archived incidents")).toBeVisible()
    for (const id of SAMPLES) {
      await expect(cc.archive.locator(`[data-testid="archive-row"][data-incident-id="${id}"]`)).toBeVisible()
    }

    await cc.archive.locator('[data-testid="archive-row"][data-incident-id="inc-arch-902"]').getByRole("button").first().click()
    await expect(cc.archive.locator('[data-testid="archive-row"][data-incident-id="inc-arch-902"]')).toHaveAttribute(
      "aria-selected",
      "true"
    )
    await expect(cc.archive.getByText("inc-arch-902").first()).toBeVisible()

    await page.getByRole("button", { name: "Close Incident Archive" }).click()
    await expect(cc.archive).toBeHidden()
  })
})
