/** Responder portal: the password-gated investigation archive. */

import { env, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

test.describe("Investigation archive", () => {
  test.beforeEach(async ({ portal }) => {
    await portal.signInAndWait(responders.alpha)
    await portal.openArchive()
  })

  test("stays locked with a wrong investigation password", async ({ page }) => {
    await page.getByLabel("Investigation password").fill("wrong-password")
    await page.getByRole("button", { name: "Unlock" }).click()
    await expect(page.getByRole("alert")).toBeVisible()
    await expect(page.getByRole("button", { name: /^Incidents \(/ })).toBeHidden()
  })

  test("unlocks with the investigation password and shows incident and shift reports", async ({ page, portal }) => {
    // A shift is archived when it ends (sign-in to sign-out), so complete one first.
    await page.getByRole("button", { name: "Back to dispatches" }).click()
    await portal.signOut()
    await portal.signInAndWait(responders.alpha)
    await portal.openArchive()

    await page.getByLabel("Investigation password").fill(env.archivePassword)
    await page.getByRole("button", { name: "Unlock" }).click()

    const incidentsTab = page.getByRole("button", { name: /^Incidents \(\d+\)$/ })
    const shiftsTab = page.getByRole("button", { name: /^Shift reports \(\d+\)$/ })
    await expect(incidentsTab).toBeVisible()
    await shiftsTab.click()
    await expect(shiftsTab).not.toHaveText("Shift reports (0)")

    await page.getByRole("button", { name: "Lock archive" }).click()
    await expect(page.getByLabel("Investigation password")).toBeVisible()
  })

  test("returns to the dispatch screen", async ({ page, portal }) => {
    await page.getByRole("button", { name: "Back to dispatches" }).click()
    await expect(portal.dutyPanel).toBeVisible()
  })
})
