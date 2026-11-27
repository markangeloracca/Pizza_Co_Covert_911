import { defineConfig, devices } from "@playwright/test"
import { env } from "./support/env"

/**
 * End-to-end functional tests for the two operator-facing web apps.
 *
 * Three projects:
 *   command-center  the dispatcher dashboard on its own  (:5173)
 *   responder       the responder portal on its own      (:5174)
 *   journeys        both apps plus a customer order, across the real backend
 *
 * Every test runs against the live platform (./start-all.sh): gateway,
 * Keycloak, Kafka and all services. The platform is one shared, stateful
 * system (incidents, responder duty status), so tests run one at a time.
 */
export default defineConfig({
  testDir: "./tests",
  globalSetup: "./support/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: "reports/artifacts",
  reporter: [
    ["list"],
    ["html", { outputFolder: "reports/html", open: "never" }],
    ["junit", { outputFile: "reports/junit.xml" }],
    ["./support/pdf-reporter.ts", { outputFile: "reports/e2e-report.pdf", title: "Pizza Co web apps · end-to-end test report" }],
  ],
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    // The responder portal plays an alarm on new dispatches.
    launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
  },
  projects: [
    {
      name: "command-center",
      testDir: "./tests/command-center",
      use: { baseURL: env.commandCenterUrl },
    },
    {
      name: "responder",
      testDir: "./tests/responder",
      use: { baseURL: env.responderUrl },
    },
    {
      name: "journeys",
      testDir: "./tests/journeys",
      timeout: 180_000,
    },
  ],
})
