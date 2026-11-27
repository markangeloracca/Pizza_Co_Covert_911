/** Responder portal: signing in and out. */

import { customers, responders } from "../../support/env"
import { expect, test } from "../../support/fixtures"

const responder = responders.alpha

test.describe("Responder sign-in", () => {
  test.afterEach(async ({ backend }) => {
    await backend.cleanUp({ responders: [responder] })
  })

  test("the sign-in button stays disabled until both fields are filled", async ({ portal, page }) => {
    await portal.open()
    await expect(portal.loginHeading).toBeVisible()
    const submit = page.getByRole("button", { name: "Sign in" })
    await expect(submit).toBeDisabled()
    await page.getByLabel("Username").fill(responder.username)
    await expect(submit).toBeDisabled()
    await page.getByLabel("Password").fill("x")
    await expect(submit).toBeEnabled()
  })

  test("a wrong password is refused and the password is cleared @smoke", async ({ portal, page }) => {
    await portal.signIn({ username: responder.username, password: "not-the-password" })
    await expect(portal.loginError).toHaveText("Incorrect username or password.")
    await expect(page.getByLabel("Password")).toHaveValue("")
    await expect(portal.loginHeading).toBeVisible()
  })

  test("a customer account cannot sign in to the responder portal", async ({ portal }) => {
    // Customers are valid Keycloak users, but they lack ROLE_RESPONDER.
    await portal.signIn(customers.lifecycle)
    await expect(portal.loginError).toBeVisible()
    await expect(portal.loginHeading).toBeVisible()
  })

  test("a responder signs in, sees their unit, and the live feed connects @smoke", async ({ portal, page }) => {
    await portal.signInAndWait(responder)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(responder.fullName)
    await expect(portal.dutyStatus).toHaveText("Off duty")
    await expect(portal.activeDispatches).toContainText("Go on duty to receive distress-alert dispatches.")
  })

  test("the session survives a page reload", async ({ portal, page }) => {
    await portal.signInAndWait(responder)
    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(responder.fullName)
    await expect(portal.loginHeading).toBeHidden()
  })

  test("signing out returns to the sign-in screen and ends the session", async ({ portal, page }) => {
    await portal.signInAndWait(responder)
    await portal.signOut()
    await page.reload()
    await expect(portal.loginHeading).toBeVisible()
  })
})
