#!/usr/bin/env python3
"""
Combine the JaCoCo coverage and Surefire unit test results of the five backend
microservices into one HTML page and one PDF.

Page 1 is a navigator: one row per service with its test count and coverage,
each linking to that service's section. Each section has the coverage summary,
coverage by package and by class, and every unit test with its result.

Input (written by `./mvnw test` in each service, see each pom.xml):
    <service>/target/site/jacoco/jacoco.xml
    <service>/target/surefire-reports/TEST-*.xml

Usually run through ../../coverage-report.sh, which runs the tests first:
    python3 tools/coverage/jacoco_pdf.py                      # HTML + PDF in reports/coverage/
    python3 tools/coverage/jacoco_pdf.py --out some/dir --no-pdf
"""

from __future__ import annotations

import argparse
import html
import os
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

SERVICES = [
    ("order_service", "Order Service"),
    ("order_incident_adapter_service", "Order Incident Adapter Service"),
    ("command_center_service", "Command Center Service"),
    ("responder_service", "Responder Service"),
    ("live_location_service", "Live Location Service"),
]

COUNTERS = ["INSTRUCTION", "BRANCH", "LINE", "METHOD", "CLASS"]
COUNTER_LABEL = {"INSTRUCTION": "Instructions", "BRANCH": "Branches", "LINE": "Lines", "METHOD": "Methods", "CLASS": "Classes"}


# --------------------------------------------------------------------------- model
@dataclass
class Counter:
    missed: int = 0
    covered: int = 0

    @property
    def total(self) -> int:
        return self.missed + self.covered

    @property
    def pct(self) -> float | None:
        return None if self.total == 0 else 100.0 * self.covered / self.total

    def add(self, other: "Counter") -> None:
        self.missed += other.missed
        self.covered += other.covered


def counters_of(el: ET.Element) -> dict[str, Counter]:
    out = {c: Counter() for c in COUNTERS}
    for c in el.findall("counter"):
        if c.get("type") in out:
            out[c.get("type")] = Counter(int(c.get("missed", 0)), int(c.get("covered", 0)))
    return out


@dataclass
class Row:
    name: str
    counters: dict[str, Counter]


@dataclass
class TestCase:
    name: str
    time: float
    status: str  # PASSED, FAILED, ERROR, SKIPPED
    message: str = ""


@dataclass
class TestClass:
    name: str
    cases: list[TestCase] = field(default_factory=list)


@dataclass
class Service:
    directory: str
    title: str
    found: bool = False
    totals: dict[str, Counter] = field(default_factory=dict)
    packages: list[Row] = field(default_factory=list)
    classes: list[Row] = field(default_factory=list)
    test_classes: list[TestClass] = field(default_factory=list)
    html_report: Path | None = None

    def count(self, status: str) -> int:
        return sum(1 for tc in self.test_classes for c in tc.cases if c.status == status)

    @property
    def tests(self) -> int:
        return sum(len(tc.cases) for tc in self.test_classes)

    @property
    def anchor(self) -> str:
        return self.directory.replace("_", "-")


# --------------------------------------------------------------------------- parsing
def load_service(directory: str, title: str) -> Service:
    svc = Service(directory, title)
    base = ROOT / directory / "target"
    xml_path = base / "site/jacoco/jacoco.xml"
    if xml_path.exists():
        svc.found = True
        svc.html_report = base / "site/jacoco/index.html"
        report = ET.parse(xml_path).getroot()
        svc.totals = counters_of(report)
        for pkg in report.findall("package"):
            pkg_name = pkg.get("name", "").replace("/", ".")
            svc.packages.append(Row(pkg_name, counters_of(pkg)))
            for cls in pkg.findall("class"):
                name = cls.get("name", "").replace("/", ".")
                svc.classes.append(Row(name, counters_of(cls)))
        svc.packages.sort(key=lambda r: r.name)
        svc.classes.sort(key=lambda r: r.name)

    by_class: dict[str, TestClass] = {}
    for f in sorted((base / "surefire-reports").glob("TEST-*.xml")):
        suite = ET.parse(f).getroot()
        for case in suite.iter("testcase"):
            cls = case.get("classname") or suite.get("name", "")
            status, message = "PASSED", ""
            for tag, label in (("failure", "FAILED"), ("error", "ERROR"), ("skipped", "SKIPPED")):
                hit = case.find(tag)
                if hit is not None:
                    status, message = label, (hit.get("message") or "").strip()
                    break
            by_class.setdefault(cls, TestClass(cls)).cases.append(
                TestCase(case.get("name", ""), float(case.get("time") or 0), status, message))
    svc.test_classes = [by_class[k] for k in sorted(by_class)]
    return svc


# --------------------------------------------------------------------------- html
def esc(s: object) -> str:
    return html.escape(str(s))


def pct_text(c: Counter) -> str:
    return "n/a" if c.pct is None else f"{c.pct:.0f}%"


def tone(p: float | None) -> str:
    if p is None:
        return "na"
    return "good" if p >= 80 else "fair" if p >= 50 else "poor"


def bar(c: Counter, wide: bool = False) -> str:
    p = c.pct
    width = 0 if p is None else p
    return (f'<span class="bar{" wide" if wide else ""}"><span class="fill {tone(p)}" style="width:{width:.1f}%"></span></span>'
            f'<span class="pct {tone(p)}">{pct_text(c)}</span>')


def short(name: str, prefix: str) -> str:
    return name[len(prefix) + 1:] if prefix and name.startswith(prefix + ".") else name


def common_prefix(names: list[str]) -> str:
    if not names:
        return ""
    parts = [n.split(".") for n in names]
    out = []
    for group in zip(*parts):
        if len(set(group)) != 1:
            break
        out.append(group[0])
    # Keep at least the last segment of a class name visible.
    return ".".join(out[: min(len(out), min(len(p) for p in parts) - 1)])


def coverage_table(rows: list[Row], first_col: str, prefix: str) -> str:
    head = "".join(f"<th>{COUNTER_LABEL[c]}</th>" for c in ["INSTRUCTION", "BRANCH", "LINE", "METHOD"])
    body = []
    for r in rows:
        cells = []
        for c in ["INSTRUCTION", "BRANCH", "LINE", "METHOD"]:
            k = r.counters[c]
            cells.append(f'<td class="cov">{bar(k)}<span class="frac">{k.covered}/{k.total}</span></td>')
        body.append(f'<tr><td class="name">{esc(short(r.name, prefix) or r.name)}</td>{"".join(cells)}</tr>')
    return (f'<table class="cov-table"><thead><tr><th>{esc(first_col)}</th>{head}</tr></thead>'
            f'<tbody>{"".join(body)}</tbody></table>')


def tests_table(svc: Service, prefix: str) -> str:
    out = []
    for tc in svc.test_classes:
        failed = sum(1 for c in tc.cases if c.status in ("FAILED", "ERROR"))
        badge = f'<span class="badge {"bad" if failed else "ok"}">{len(tc.cases) - failed}/{len(tc.cases)} passed</span>'
        rows = []
        for c in tc.cases:
            msg = f'<div class="msg">{esc(c.message[:400])}</div>' if c.message else ""
            rows.append(f'<tr><td class="status {c.status.lower()}">{c.status}</td>'
                        f'<td class="tname">{esc(c.name)}{msg}</td><td class="time">{c.time:.3f}s</td></tr>')
        out.append(f'<div class="tclass"><h4>{esc(short(tc.name, prefix) or tc.name)} {badge}</h4>'
                   f'<table class="t-table"><tbody>{"".join(rows)}</tbody></table></div>')
    return "".join(out) or '<p class="muted">No test results found.</p>'


def tiles(totals: dict[str, Counter], tests: int, passed: int, failed: int, skipped: int) -> str:
    t = [f'<div class="tile"><div class="k">Unit tests</div><div class="v">{tests}</div>'
         f'<div class="s"><span class="ok-t">{passed} passed</span>'
         f'{f" · <span class=bad-t>{failed} failed</span>" if failed else ""}'
         f'{f" · {skipped} skipped" if skipped else ""}</div></div>']
    for c in ["INSTRUCTION", "BRANCH", "LINE", "METHOD"]:
        k = totals.get(c, Counter())
        t.append(f'<div class="tile"><div class="k">{COUNTER_LABEL[c]}</div>'
                 f'<div class="v {tone(k.pct)}">{pct_text(k)}</div><div class="s">{k.covered} of {k.total} covered</div></div>')
    return f'<div class="tiles">{"".join(t)}</div>'


CSS = """
@page { size: A4; margin: 14mm 12mm 14mm 12mm; }
* { box-sizing: border-box; }
body { font: 10.5px/1.45 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #1d2433; margin: 0; }
a { color: #1f5fbf; text-decoration: none; }
h1 { font-size: 24px; margin: 0 0 4px; }
h2 { font-size: 18px; margin: 0 0 2px; }
h3 { font-size: 13px; margin: 18px 0 6px; border-bottom: 1px solid #d9dee8; padding-bottom: 3px; }
h4 { font-size: 11px; margin: 10px 0 3px; font-family: ui-monospace, Menlo, monospace; }
.muted, .sub { color: #5b6475; }
.cover { page-break-after: always; }
.cover .sub { margin-bottom: 18px; }
.nav { width: 100%; border-collapse: collapse; margin-top: 10px; }
.nav th { text-align: left; font-size: 9.5px; text-transform: uppercase; letter-spacing: .04em; color: #5b6475;
          border-bottom: 2px solid #1d2433; padding: 6px 6px; }
.nav td { border-bottom: 1px solid #e3e7ef; padding: 9px 6px; vertical-align: middle; }
.nav td.svc a { font-size: 13px; font-weight: 600; }
.nav td.svc .links { font-size: 9.5px; margin-top: 2px; }
.nav td.svc .links a { margin-right: 10px; font-weight: 400; }
.nav tr.total td { font-weight: 600; border-top: 2px solid #1d2433; border-bottom: none; }
.legend { margin-top: 14px; font-size: 9.5px; color: #5b6475; }
section.svc { page-break-before: always; }
.back { float: right; font-size: 9.5px; }
.tiles { display: flex; gap: 8px; margin: 10px 0 4px; }
.tile { flex: 1; border: 1px solid #d9dee8; border-radius: 6px; padding: 7px 9px; }
.tile .k { font-size: 9px; text-transform: uppercase; letter-spacing: .04em; color: #5b6475; }
.tile .v { font-size: 20px; font-weight: 700; }
.tile .s { font-size: 9px; color: #5b6475; }
table { border-collapse: collapse; width: 100%; }
.cov-table th { text-align: left; font-size: 9px; color: #5b6475; border-bottom: 1px solid #1d2433; padding: 3px 4px; }
.cov-table td { border-bottom: 1px solid #eef1f6; padding: 3px 4px; vertical-align: middle; }
.cov-table tr, .t-table tr { page-break-inside: avoid; }
td.name { font-family: ui-monospace, Menlo, monospace; font-size: 9.5px; word-break: break-all; }
td.cov { white-space: nowrap; width: 16%; }
.bar { display: inline-block; width: 46px; height: 7px; background: #e6e9f0; border-radius: 4px; overflow: hidden;
       vertical-align: middle; margin-right: 4px; }
.bar.wide { width: 90px; }
.fill { display: block; height: 100%; }
.fill.good { background: #2e8b57; } .fill.fair { background: #d49a1a; } .fill.poor { background: #c8443a; }
.pct { display: inline-block; width: 30px; font-weight: 600; font-size: 9.5px; }
.good { color: #23744a; } .fair { color: #9a6c07; } .poor { color: #b0352c; } .na { color: #8a92a3; }
.frac { color: #8a92a3; font-size: 8.5px; }
.tclass { page-break-inside: avoid; }
.t-table td { border-bottom: 1px solid #eef1f6; padding: 2px 4px; vertical-align: top; }
td.status { width: 58px; font-weight: 700; font-size: 8.5px; }
td.status.passed { color: #23744a; } td.status.failed, td.status.error { color: #b0352c; } td.status.skipped { color: #8a92a3; }
td.tname { font-family: ui-monospace, Menlo, monospace; font-size: 9px; word-break: break-word; }
td.time { width: 50px; text-align: right; color: #8a92a3; font-size: 9px; }
.msg { color: #b0352c; font-family: -apple-system, Helvetica, sans-serif; margin-top: 1px; }
.badge { font-family: -apple-system, Helvetica, sans-serif; font-size: 8.5px; font-weight: 600; padding: 1px 6px;
         border-radius: 8px; margin-left: 6px; vertical-align: 1px; }
.badge.ok { background: #e3f3ea; color: #23744a; } .badge.bad { background: #fbe5e3; color: #b0352c; }
.ok-t { color: #23744a; } .bad-t { color: #b0352c; font-weight: 600; }
.missing { border: 1px solid #f0c2bd; background: #fdf1f0; padding: 10px; border-radius: 6px; }
footer { margin-top: 18px; font-size: 8.5px; color: #8a92a3; }
"""


def git_info() -> str:
    try:
        branch = subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        dirty = subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        return f"branch <b>{esc(branch)}</b> at {esc(sha)}{' with uncommitted changes' if dirty else ''}"
    except OSError:
        return ""


def render(services: list[Service], html_links: bool) -> str:
    now = datetime.now().strftime("%d %b %Y, %H:%M")
    out = [f"<!doctype html><html lang=en><head><meta charset=utf-8><title>Unit Test Coverage: Backend Microservices</title>"
           f"<style>{CSS}</style></head><body>"]

    # ---- page 1: navigator
    total = {c: Counter() for c in COUNTERS}
    nav_rows = []
    for s in services:
        for c in COUNTERS:
            total[c].add(s.totals.get(c, Counter()))
        failed = s.count("FAILED") + s.count("ERROR")
        tests_cell = (f'{s.tests} <span class="muted">({s.count("PASSED")} passed'
                      f'{f", <span class=bad-t>{failed} failed</span>" if failed else ""})</span>') if s.found or s.tests else "—"
        cov = "".join(f'<td>{bar(s.totals.get(c, Counter()), wide=True)}</td>' for c in ["LINE", "BRANCH", "METHOD"]) \
            if s.found else '<td colspan=3 class="poor">No JaCoCo report found. Run ./mvnw test in this service.</td>'
        nav_rows.append(
            f'<tr><td class="svc"><a href="#{s.anchor}">{esc(s.title)}</a>'
            f'<div class="links"><a href="#{s.anchor}-coverage">Coverage by class</a>'
            f'<a href="#{s.anchor}-tests">Unit tests</a></div></td>'
            f'<td>{tests_cell}</td>{cov}</tr>')
    all_tests = sum(s.tests for s in services)
    all_failed = sum(s.count("FAILED") + s.count("ERROR") for s in services)
    nav_rows.append(
        f'<tr class="total"><td>All five services</td>'
        f'<td>{all_tests} <span class="muted">({all_tests - all_failed - sum(s.count("SKIPPED") for s in services)} passed'
        f'{f", {all_failed} failed" if all_failed else ""})</span></td>'
        + "".join(f'<td>{bar(total[c], wide=True)}</td>' for c in ["LINE", "BRANCH", "METHOD"]) + "</tr>")
    out.append(
        '<div class="cover" id="navigator"><h1>Unit Test Coverage</h1>'
        f'<div class="sub">Pizza Co backend microservices · JaCoCo + Surefire · generated {now} · {git_info()}</div>'
        '<h3>Navigator</h3><p class="muted">Select a service to jump to its unit test results and coverage.</p>'
        '<table class="nav"><thead><tr><th>Microservice</th><th>Unit tests</th><th>Line coverage</th>'
        '<th>Branch coverage</th><th>Method coverage</th></tr></thead><tbody>'
        + "".join(nav_rows) + '</tbody></table>'
        '<div class="legend">Coverage bars: <span class="good">green ≥ 80%</span>, <span class="fair">amber 50–79%</span>, '
        '<span class="poor">red &lt; 50%</span>. Coverage is measured by the JaCoCo agent during <code>./mvnw test</code> '
        '(unit tests only; no integration tests run).</div></div>')

    # ---- one section per service
    for s in services:
        out.append(f'<section class="svc" id="{s.anchor}"><a class="back" href="#navigator">↑ Back to navigator</a>'
                   f'<h2>{esc(s.title)}</h2><div class="sub"><code>{esc(s.directory)}/</code>')
        if s.html_report and html_links:
            out.append(f' · <a href="{s.html_report.resolve().as_uri()}">JaCoCo HTML report</a>')
        out.append("</div>")
        if not s.found:
            out.append('<div class="missing">No JaCoCo report found at '
                       f'<code>{esc(s.directory)}/target/site/jacoco/jacoco.xml</code>. Run <code>./mvnw test</code> in this service.</div>')
        failed = s.count("FAILED") + s.count("ERROR")
        out.append(tiles(s.totals, s.tests, s.count("PASSED"), failed, s.count("SKIPPED")))
        if s.found:
            pkg_prefix = common_prefix([c.name for c in s.classes])
            out.append('<h3>Coverage by package</h3>' + coverage_table(s.packages, "Package", ""))
            out.append(f'<h3 id="{s.anchor}-coverage">Coverage by class</h3>'
                       f'<p class="muted">Class names are relative to <code>{esc(pkg_prefix)}</code>.</p>'
                       + coverage_table(s.classes, "Class", pkg_prefix))
        test_prefix = common_prefix([t.name for t in s.test_classes])
        out.append(f'<h3 id="{s.anchor}-tests">Unit tests</h3>'
                   + (f'<p class="muted">Test classes are relative to <code>{esc(test_prefix)}</code>.</p>' if test_prefix else "")
                   + tests_table(s, test_prefix))
        out.append("</section>")

    out.append(f"<footer>Generated {now} by tools/coverage/jacoco_pdf.py from each service's "
               "target/site/jacoco/jacoco.xml and target/surefire-reports/.</footer></body></html>")
    return "\n".join(out)


# --------------------------------------------------------------------------- pdf
CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
]


def find_chrome() -> str | None:
    env = os.environ.get("CHROME_PATH")
    if env and Path(env).exists():
        return env
    for c in CHROME_CANDIDATES:
        if Path(c).exists():
            return c
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        if shutil.which(name):
            return shutil.which(name)
    cache = Path.home() / "Library/Caches/ms-playwright"
    if not cache.exists():
        cache = Path.home() / ".cache/ms-playwright"
    for build in sorted(cache.glob("chromium-*"), reverse=True):
        for exe in list(build.glob("chrome-mac*/*.app/Contents/MacOS/*")) + list(build.glob("chrome-linux*/chrome")):
            if exe.is_file():
                return str(exe)
    return None


def print_pdf(html_path: Path, pdf_path: Path) -> None:
    chrome = find_chrome()
    if not chrome:
        raise SystemExit("No Chrome/Chromium found for PDF output. Install Google Chrome, or set CHROME_PATH.")
    pdf_path.unlink(missing_ok=True)
    cmd = [chrome, "--headless=new", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer",
           f"--print-to-pdf={pdf_path}", "--virtual-time-budget=5000", html_path.resolve().as_uri()]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if not pdf_path.exists() or pdf_path.stat().st_size == 0:
        sys.stderr.write(result.stderr[-2000:])
        raise SystemExit("Chrome did not produce a PDF.")


# --------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=ROOT / "reports/coverage", help="output directory (default: reports/coverage)")
    ap.add_argument("--no-pdf", action="store_true", help="write the HTML only")
    args = ap.parse_args()

    services = [load_service(d, t) for d, t in SERVICES]
    args.out.mkdir(parents=True, exist_ok=True)

    # Keep a copy of each service's JaCoCo HTML report next to the combined one.
    for s in services:
        if s.html_report and s.html_report.exists():
            dest = args.out / "html" / s.directory
            shutil.rmtree(dest, ignore_errors=True)
            shutil.copytree(s.html_report.parent, dest)
            s.html_report = dest / "index.html"

    html_path = args.out / "unit-test-coverage.html"
    html_path.write_text(render(services, html_links=True), encoding="utf-8")
    print(f"HTML report: {html_path}")

    if not args.no_pdf:
        # The PDF must not link to file:// paths on this machine, so print a copy without them.
        print_html = args.out / ".print.html"
        print_html.write_text(render(services, html_links=False), encoding="utf-8")
        pdf_path = args.out / "unit-test-coverage.pdf"
        print_pdf(print_html, pdf_path)
        print_html.unlink(missing_ok=True)
        print(f"PDF report:  {pdf_path}")

    missing = [s.title for s in services if not s.found]
    failed = sum(s.count("FAILED") + s.count("ERROR") for s in services)
    if missing:
        print("No coverage data for: " + ", ".join(missing), file=sys.stderr)
    if failed:
        print(f"{failed} unit test(s) failed; see the report.", file=sys.stderr)


if __name__ == "__main__":
    main()
