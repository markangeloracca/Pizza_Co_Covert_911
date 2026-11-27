/** Command center: switching the operator session (Keycloak dispatcher login). */

import { dispatchers } from "../../support/env"
import { expect, test } from "../../support/fixtures"

test.describe("Operator session", () => {
  test.beforeEach(async ({ cc, page }) => {
    await cc.open()
    // Start every test from the default operator.
    await page.evaluate(() => localStorage.removeItem("pizza_co_cc_operator_session"))
    await cc.open()
  })

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => localStorage.removeItem("pizza_co_cc_operator_session"))
  })

  test("switches to another dispatcher through Keycloak", async ({ cc, page }) => {
    await cc.operatorPill.click()
    const dialog = page.getByRole("heading", { name: "Command Center Operator Login" })
    await expect(dialog).toBeVisible()

    await page.getByRole("button", { name: new RegExp(dispatchers.secondary.username) }).click()
    await page.getByRole("button", { name: "Switch Operator Session" }).click()

    await expect(cc.toast(`Authenticated as ${dispatchers.secondary.fullName}`)).toBeVisible()
    await expect(cc.toast("Keycloak OIDC JWT")).toBeVisible()
    await expect(cc.operatorPill).toContainText(dispatchers.secondary.fullName)

    // The choice survives a reload.
    await page.reload()
    await expect(cc.operatorPill).toContainText(dispatchers.secondary.username)
  })

  test("a wrong password does not switch the operator", async ({ cc, page }) => {
    await cc.operatorPill.click()
    await page.getByRole("button", { name: new RegExp(dispatchers.secondary.username) }).click()
    await page.locator('input[type="password"]').fill("wrong-password")
    await page.getByRole("button", { name: "Switch Operator Session" }).click()

    await expect(cc.toast(/Invalid dispatcher credentials/)).toBeVisible()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect(cc.operatorPill).toContainText(dispatchers.primary.username)
  })
})
