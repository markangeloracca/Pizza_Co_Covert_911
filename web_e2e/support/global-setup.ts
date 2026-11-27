/**
 * Preflight: fail fast, with a useful message, when the platform is not up.
 * A half-started stack otherwise surfaces as dozens of confusing timeouts.
 */

import { chromium } from "@playwright/test"
import { env } from "./env"

const START = "Run ./start-all.sh from the repo root."

async function check(name: string, url: string) {
  let detail: string
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) })
    if (res.ok) {
      console.log(`✓ ${name}`)
      return
    }
    detail = `HTTP ${res.status}`
  } catch (err) {
    detail = err instanceof Error ? err.message : String(err)
  }
  throw new Error(`${name} is not ready at ${url} (${detail}). ${START}`)
}

/**
 * Open the app in a real browser and require that React rendered something.
 * This catches what an HTTP check cannot: Vite answers 200 for the page even
 * when one imported module fails to build (for example a dependency missing
 * from node_modules), and the app then renders nothing at all.
 */
async function renders(name: string, url: string, dir: string) {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const problems: string[] = []
    page.on("pageerror", (e) => problems.push(e.message))
    page.on("response", (r) => {
      if (r.status() >= 500 && r.url().startsWith(url)) problems.push(`${r.status()} ${r.url()}`)
    })
    await page.goto(url)
    const rendered = await page
      .waitForFunction(() => (document.getElementById("root")?.childElementCount ?? 0) > 0, null, {
        timeout: 20_000,
      })
      .then(() => true)
      .catch(() => false)
    if (!rendered) {
      throw new Error(
        `${name} at ${url} loads but renders nothing.\n  ${problems.join("\n  ") || "(no error reported)"}\n` +
          `If a module failed to build, its node_modules are probably stale: cd ${dir} && npm ci, then restart it.`
      )
    }
    console.log(`✓ ${name} renders`)
  } finally {
    await browser.close()
  }
}

export default async function globalSetup() {
  await check("API gateway", `${env.gatewayUrl}/api/v1/dispatch/incidents`)
  await check("Keycloak realm", `${env.keycloakUrl}/realms/${env.realm}/.well-known/openid-configuration`)
  await renders("Command center web app", env.commandCenterUrl, "command_center_web_app")
  await renders("Responder web app", env.responderUrl, "responder_web_app")
}
