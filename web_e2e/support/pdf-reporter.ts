/**
 * Writes the run as a printable PDF (reports/e2e-report.pdf), next to the
 * HTML and JUnit reports.
 *
 * Page 1 is a summary: totals, a table of projects and spec files linking to
 * their sections, and every failed or flaky test linked to its entry. Each
 * test then shows its status, duration, retries, its test.step() outline,
 * the error for a failure, and the failure screenshot.
 *
 * The PDF is printed with Playwright's own Chromium, so it needs nothing
 * beyond `npx playwright install chromium`. Set E2E_PDF=0 to skip it.
 *
 * Options (playwright.config.ts): { outputFile, title }.
 */

import fs from "node:fs"
import path from "node:path"
import { chromium } from "@playwright/test"
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from "@playwright/test/reporter"

type Options = { outputFile?: string; title?: string }
type Outcome = "passed" | "failed" | "flaky" | "skipped"

const LABEL: Record<Outcome, string> = { passed: "Passed", failed: "Failed", flaky: "Flaky", skipped: "Skipped" }

export default class PdfReporter implements Reporter {
  private config!: FullConfig
  private baseDir = process.cwd()
  private root!: Suite
  private started = new Date()
  private readonly outputFile: string
  private readonly title: string

  constructor(options: Options = {}) {
    this.outputFile = options.outputFile ?? "reports/e2e-report.pdf"
    this.title = options.title ?? "End-to-end test report"
  }

  printsToStdio() {
    return false
  }

  onBegin(config: FullConfig, suite: Suite) {
    this.config = config
    // Paths are relative to the folder holding playwright.config.ts (rootDir is testDir).
    this.baseDir = config.configFile ? path.dirname(config.configFile) : process.cwd()
    this.root = suite
    this.started = new Date()
  }

  async onEnd(result: FullResult) {
    if (process.env.E2E_PDF === "0") return
    const tests = this.root.allTests()
    if (tests.length === 0 || tests.every((t) => t.results.length === 0)) return

    const out = path.resolve(this.baseDir, this.outputFile)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    const html = this.render(result)

    let browser
    try {
      browser = await chromium.launch()
      const page = await browser.newPage()
      await page.setContent(html, { waitUntil: "load" })
      await page.pdf({
        path: out,
        format: "Letter",
        printBackground: true,
        margin: { top: "0.55in", bottom: "0.6in", left: "0.5in", right: "0.5in" },
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate: `<div style="width:100%;font:8px -apple-system,Helvetica,Arial,sans-serif;color:#777;padding:0 0.5in;display:flex;justify-content:space-between">
          <span>${esc(this.title)} · ${esc(stamp(this.started))}</span>
          <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      })
      console.log(`\n  PDF report: ${path.relative(process.cwd(), out)}`)
    } catch (e) {
      console.error(`\n  PDF report was not written: ${(e as Error).message.split("\n")[0]}`)
    } finally {
      await browser?.close()
    }
  }

  // ---------------------------------------------------------------- HTML

  private render(result: FullResult): string {
    const projects = this.root.suites.filter((p) => p.allTests().length > 0)
    const all = this.root.allTests()
    const counts = tally(all)
    const failing = all.filter((t) => ["failed", "flaky"].includes(outcome(t)))
    const ids = new Map(all.map((t, i) => [t, `t${i}`]))

    const summaryRows = projects
      .map((p, pi) => {
        const files = groupByFile(p, this.config.rootDir)
        const c = tally(p.allTests())
        const head = `<tr class="proj"><td><a href="#p${pi}">${esc(p.title || "tests")}</a></td>${cells(c)}</tr>`
        const rows = files
          .map(([file, ts], fi) => `<tr><td class="file"><a href="#p${pi}f${fi}">${esc(file)}</a></td>${cells(tally(ts))}</tr>`)
          .join("")
        return head + rows
      })
      .join("")

    const failList = failing.length
      ? `<h2>Failed and flaky tests</h2><ul class="fails">${failing
          .map((t) => `<li>${badge(outcome(t))} <a href="#${ids.get(t)}">${esc(titlePath(t))}</a></li>`)
          .join("")}</ul>`
      : `<p class="allgood">No failed or flaky tests.</p>`

    const sections = projects
      .map((p, pi) => {
        const files = groupByFile(p, this.config.rootDir)
        return `<section class="project" id="p${pi}"><h1>Project: ${esc(p.title || "tests")}</h1>
          <p class="back"><a href="#top">↑ Summary</a></p>
          ${files
            .map(
              ([file, ts], fi) => `<div class="specfile" id="p${pi}f${fi}"><h2>${esc(file)}</h2>
              ${ts.map((t) => this.renderTest(t, ids.get(t)!)).join("")}</div>`,
            )
            .join("")}</section>`
      })
      .join("")

    const status = result.status === "passed" ? "passed" : result.status === "interrupted" ? "skipped" : "failed"
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(this.title)}</title><style>${CSS}</style></head>
<body><section id="top" class="summary">
  <h1>${esc(this.title)}</h1>
  <p class="meta">Run ${esc(stamp(this.started))} · ${fmtMs(result.duration)} · Playwright ${esc(this.config.version)} ·
     ${this.config.workers} worker${this.config.workers === 1 ? "" : "s"} · overall ${badge(status as Outcome, result.status.toUpperCase())}</p>
  <div class="tiles">
    <div class="tile"><b>${all.length}</b><span>tests</span></div>
    <div class="tile passed"><b>${counts.passed}</b><span>passed</span></div>
    <div class="tile failed"><b>${counts.failed}</b><span>failed</span></div>
    <div class="tile flaky"><b>${counts.flaky}</b><span>flaky</span></div>
    <div class="tile skipped"><b>${counts.skipped}</b><span>skipped</span></div>
  </div>
  <h2>Projects and spec files</h2>
  <table class="sum"><thead><tr><th>Project / file</th><th>Tests</th><th>Passed</th><th>Failed</th><th>Flaky</th><th>Skipped</th><th>Time</th></tr></thead>
  <tbody>${summaryRows}</tbody></table>
  ${failList}
  <p class="note">Screenshots, videos and traces for failures are in <code>reports/artifacts/</code>; the interactive report is <code>npm run report</code>.</p>
</section>${sections}</body></html>`
  }

  private renderTest(t: TestCase, id: string): string {
    const o = outcome(t)
    const last = t.results[t.results.length - 1]
    const total = t.results.reduce((s, r) => s + r.duration, 0)
    const tags = t.tags.length ? `<span class="tags">${t.tags.map(esc).join(" ")}</span>` : ""
    const retries = t.results.length > 1 ? ` · ${t.results.length} attempts` : ""
    const describe = t.parent && t.parent.type === "describe" ? describePath(t.parent) : ""

    const notes = t.annotations
      .filter((a) => a.description || a.type !== "tag")
      .map((a) => `<div class="annot"><b>${esc(a.type)}</b>${a.description ? `: ${esc(a.description)}` : ""}</div>`)
      .join("")

    const steps = last ? stepOutline(last.steps) : ""
    const failure = o === "failed" || o === "flaky" ? this.renderFailure(t, o) : ""

    return `<article class="test ${o}" id="${id}">
      <div class="thead">${badge(o)}<span class="tname">${esc(t.title)}</span></div>
      <div class="tmeta">${describe ? `${esc(describe)} · ` : ""}${fmtMs(total)}${retries} ${tags}</div>
      ${notes}${steps ? `<ol class="steps">${steps}</ol>` : ""}${failure}</article>`
  }

  private renderFailure(t: TestCase, o: Outcome): string {
    // For a flaky test show the failed attempt; for a failure, the last one.
    const r = o === "flaky" ? t.results.find((x) => x.status !== "passed" && x.status !== "skipped")! : t.results[t.results.length - 1]
    const errors = r.errors
      .map((e) => stripAnsi([e.message ?? e.value ?? "", e.snippet ? `\n${e.snippet}` : ""].join("")))
      .filter(Boolean)
      .map((m) => `<pre class="err">${esc(clip(m, 2500))}</pre>`)
      .join("")
    const shots = r.attachments
      .filter((a) => a.contentType.startsWith("image/") && (a.path || a.body))
      .slice(0, 2)
      .map((a) => {
        const data = a.body ?? (a.path && fs.existsSync(a.path) ? fs.readFileSync(a.path) : undefined)
        return data ? `<figure><img src="data:${a.contentType};base64,${data.toString("base64")}"><figcaption>${esc(a.name)}</figcaption></figure>` : ""
      })
      .join("")
    const files = r.attachments
      .filter((a) => a.path && !a.contentType.startsWith("image/"))
      .map((a) => `<li>${esc(a.name)}: <code>${esc(path.relative(this.baseDir, a.path!))}</code></li>`)
      .join("")
    return `<div class="failure"><div class="fhead">Attempt ${r.retry + 1} · ${esc(r.status)}</div>${errors}${shots}${
      files ? `<ul class="attach">${files}</ul>` : ""
    }</div>`
  }
}

// ---------------------------------------------------------------- helpers

function outcome(t: TestCase): Outcome {
  const o = t.outcome()
  return o === "expected" ? "passed" : o === "unexpected" ? "failed" : o
}

function tally(tests: TestCase[]) {
  const c = { passed: 0, failed: 0, flaky: 0, skipped: 0, ms: 0 }
  for (const t of tests) {
    c[outcome(t)]++
    c.ms += t.results.reduce((s, r) => s + r.duration, 0)
  }
  return c
}

function cells(c: ReturnType<typeof tally>) {
  const n = c.passed + c.failed + c.flaky + c.skipped
  const z = (v: number, cls: string) => `<td class="${v ? cls : "zero"}">${v}</td>`
  return `<td>${n}</td>${z(c.passed, "passed")}${z(c.failed, "failed")}${z(c.flaky, "flaky")}${z(c.skipped, "skipped")}<td>${fmtMs(c.ms)}</td>`
}

function groupByFile(project: Suite, rootDir: string): [string, TestCase[]][] {
  const map = new Map<string, TestCase[]>()
  for (const t of project.allTests()) {
    const f = path.relative(rootDir, t.location.file)
    if (!map.has(f)) map.set(f, [])
    map.get(f)!.push(t)
  }
  return [...map.entries()]
}

function describePath(s: Suite): string {
  const parts: string[] = []
  for (let cur: Suite | undefined = s; cur && cur.type === "describe"; cur = cur.parent) parts.unshift(cur.title)
  return parts.join(" › ")
}

function titlePath(t: TestCase): string {
  return t.titlePath().filter(Boolean).join(" › ")
}

function stepOutline(steps: TestStep[], depth = 0): string {
  return steps
    .filter((s) => s.category === "test.step")
    .map((s) => {
      const nested = depth < 1 ? stepOutline(s.steps, depth + 1) : ""
      return `<li class="${s.error ? "bad" : "ok"}"><span class="mark">${s.error ? "✗" : "✓"}</span>${esc(s.title)}<span class="dur">${fmtMs(
        s.duration,
      )}</span>${nested ? `<ol>${nested}</ol>` : ""}</li>`
    })
    .join("")
}

function badge(o: Outcome, text = LABEL[o]) {
  return `<span class="badge ${o}">${esc(text)}</span>`
}

function fmtMs(ms: number) {
  if (ms < 1000) return `${Math.round(ms)} ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)} s`
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`
}

function stamp(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function clip(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n)}\n…` : s
}

function stripAnsi(s: string) {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\u001b\[[0-9;]*m/g, "")
}

function esc(s: string) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
}

const CSS = `
* { box-sizing: border-box; }
body { font: 10px/1.45 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #1d232b; margin: 0; }
a { color: #1f5fbf; text-decoration: none; }
code { font: 9px Menlo, Consolas, monospace; background: #f1f3f5; padding: 0 3px; border-radius: 2px; }
h1 { font-size: 18px; margin: 0 0 4px; }
h2 { font-size: 12.5px; margin: 16px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #d8dde3; }
.summary { break-after: page; }
.meta { color: #59636e; margin: 0 0 12px; }
.tiles { display: flex; gap: 8px; margin-bottom: 6px; }
.tile { flex: 1; border: 1px solid #d8dde3; border-radius: 5px; padding: 7px 10px; }
.tile b { display: block; font-size: 20px; }
.tile span { color: #59636e; }
.tile.passed b { color: #1a7f37; } .tile.failed b { color: #cf222e; } .tile.flaky b { color: #9a6700; } .tile.skipped b { color: #6e7781; }
table.sum { width: 100%; border-collapse: collapse; }
table.sum th, table.sum td { padding: 3px 6px; border-bottom: 1px solid #eceff2; text-align: right; }
table.sum th:first-child, table.sum td:first-child { text-align: left; }
table.sum th { background: #f6f8fa; font-weight: 600; }
tr.proj td { font-weight: 600; background: #fafbfc; }
td.file { padding-left: 18px !important; }
td.passed { color: #1a7f37; } td.failed { color: #cf222e; font-weight: 600; } td.flaky { color: #9a6700; font-weight: 600; } td.skipped { color: #6e7781; } td.zero { color: #b8bfc6; }
ul.fails { padding-left: 16px; } ul.fails li { margin: 2px 0; }
.allgood { color: #1a7f37; font-weight: 600; margin-top: 14px; }
.note { color: #59636e; margin-top: 14px; }
.badge { display: inline-block; font-size: 8.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .03em;
         padding: 1px 6px; border-radius: 9px; color: #fff; vertical-align: 1px; }
.badge.passed { background: #1a7f37; } .badge.failed { background: #cf222e; } .badge.flaky { background: #bf8700; } .badge.skipped { background: #8c959f; }
.project { break-before: page; }
.back { margin: 0 0 4px; font-size: 9px; }
.specfile h2 { font: 600 11px Menlo, Consolas, monospace; }
.test { border: 1px solid #e1e5ea; border-left: 4px solid #1a7f37; border-radius: 4px; padding: 6px 9px; margin: 0 0 7px; break-inside: avoid; }
.test.failed { border-left-color: #cf222e; } .test.flaky { border-left-color: #bf8700; } .test.skipped { border-left-color: #8c959f; }
.thead { display: flex; gap: 6px; align-items: baseline; }
.tname { font-weight: 600; font-size: 10.5px; }
.tmeta { color: #6e7781; font-size: 9px; margin: 1px 0 2px; }
.tags { color: #8250df; }
.annot { font-size: 9px; color: #59636e; }
ol.steps { margin: 4px 0 0; padding-left: 0; list-style: none; }
ol.steps ol { list-style: none; padding-left: 14px; margin: 0; }
ol.steps li { margin: 1px 0; }
.mark { display: inline-block; width: 12px; font-weight: 700; }
li.ok > .mark { color: #1a7f37; } li.bad > .mark { color: #cf222e; } li.bad { color: #cf222e; }
.dur { color: #8c959f; margin-left: 6px; font-size: 8.5px; }
.failure { margin-top: 6px; break-inside: auto; }
.test.failed, .test.flaky { break-inside: auto; }
.fhead { font-weight: 600; color: #cf222e; margin-bottom: 3px; }
pre.err { font: 8.5px/1.4 Menlo, Consolas, monospace; white-space: pre-wrap; word-break: break-word; background: #fff5f5;
          border: 1px solid #f5c2c7; border-radius: 3px; padding: 6px; margin: 0 0 6px; }
figure { margin: 4px 0 6px; break-inside: avoid; }
figure img { max-width: 100%; max-height: 4.2in; border: 1px solid #d8dde3; }
figcaption { color: #6e7781; font-size: 8.5px; }
ul.attach { margin: 2px 0 0; padding-left: 16px; font-size: 9px; }
`
