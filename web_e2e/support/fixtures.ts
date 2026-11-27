/**
 * Test fixtures shared by every spec.
 *
 *   backend      gateway client for seeding orders, reading state, cleaning up
 *   cc           the command center dashboard on the test's own page
 *   portal       the responder portal on the test's own page
 *   openCc()     a command center in a separate browser context
 *   openPortal() a responder portal in a separate browser context, so a
 *                journey can run a dispatcher and one or more responders side
 *                by side, as separate devices
 */

import { test as base, expect } from "@playwright/test"
import { CommandCenter } from "../pages/CommandCenter"
import { ResponderPortal } from "../pages/ResponderPortal"
import { Backend } from "./backend"

interface Fixtures {
  cc: CommandCenter
  portal: ResponderPortal
  openCc: () => Promise<CommandCenter>
  openPortal: () => Promise<ResponderPortal>
}

interface WorkerFixtures {
  backend: Backend
}

export const test = base.extend<Fixtures, WorkerFixtures>({
  backend: [
    async ({}, use) => {
      const backend = await Backend.create()
      await use(backend)
      await backend.dispose()
    },
    { scope: "worker" },
  ],

  cc: async ({ page }, use) => {
    await use(new CommandCenter(page))
  },

  portal: async ({ page }, use) => {
    await use(new ResponderPortal(page))
  },

  openCc: async ({ browser }, use) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = []
    await use(async () => {
      const context = await browser.newContext()
      contexts.push(context)
      const cc = new CommandCenter(await context.newPage())
      await cc.open()
      return cc
    })
    for (const c of contexts) await c.close()
  },

  openPortal: async ({ browser }, use) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = []
    await use(async () => {
      const context = await browser.newContext()
      contexts.push(context)
      return new ResponderPortal(await context.newPage())
    })
    for (const c of contexts) await c.close()
  },
})

export { expect }
