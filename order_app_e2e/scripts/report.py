#!/usr/bin/env python3
"""
Build a human-readable HTML report (and optionally a PDF) for an order_app_e2e run.

Maestro writes one report format per run; run.sh asks it for JUnit (for CI). This script
reads that JUnit file plus Maestro's per-flow artifacts and lays them out as a report a
person can read and share:

  - a summary: result, pass rate, duration, device, app and test account
  - a table of every journey with its status, tags and duration
  - one section per journey: what it checks (from the flow file's header comment),
    checkpoint screenshots (takeScreenshot: checkpoint-*), the failure with its
    screenshot, and the step log

The HTML is a single self-contained file (screenshots are embedded), so it can be emailed
or attached as is. The PDF is printed from it with headless Chrome or Chromium.

Usage:
    python3 scripts/report.py                     # HTML for the latest run
    python3 scripts/report.py --pdf               # HTML + PDF
    python3 scripts/report.py --run-dir reports/artifacts/2026-11-26_144445 --pdf

Standard library only (Python 3.9+). Secrets the flows receive (the test password and
safe PIN) never appear in the report: typed values matching them are masked.
"""

from __future__ import annotations

import argparse
import base64
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
REPORTS = HERE / "reports"

# Variables whose values must never be shown, even where a step typed them.
SECRET_VARS = ("PASSWORD", "SAFE_PIN")
# Variables worth showing in the run summary.
SHOWN_VARS = ("APP_ID", "APP_URL", "USERNAME")
# Housekeeping steps that only add noise to the step log.
HIDDEN_COMMANDS = {"defineVariablesCommand", "applyConfigurationCommand"}
# How deep into subflows the step log goes (0 = the flow's own steps).
DEFAULT_STEP_DEPTH = 1
# Simulator screenshots are 1206x2622 PNGs (~1 MB). Embedded at this height as JPEG they stay
# sharp in the report at a fraction of the size.
EMBED_MAX_PX = 1100
EMBED_JPEG_QUALITY = 72


# --------------------------------------------------------------------------- reading
def latest_run_dir() -> Path | None:
    root = REPORTS / "artifacts"
    runs = sorted((d for d in root.glob("*") if d.is_dir()), key=lambda d: d.stat().st_mtime) if root.exists() else []
    return runs[-1] if runs else None


def read_junit(path: Path) -> dict:
    tree = ET.parse(path)
    suite = tree.getroot().find("testsuite")
    if suite is None:
        raise SystemExit(f"No <testsuite> in {path}")
    cases = []
    for tc in suite.findall("testcase"):
        failure = tc.find("failure")
        error = tc.find("error")
        problem = failure if failure is not None else error
        props = {p.get("name"): p.get("value") for p in tc.findall("properties/property")}
        cases.append({
            "id": tc.get("id") or tc.get("name"),
            "name": tc.get("name"),
            "file": tc.get("file"),
            "time": float(tc.get("time") or 0),
            "timestamp": tc.get("timestamp"),
            "status": tc.get("status") or ("ERROR" if problem is not None else "SUCCESS"),
            "failure": (problem.get("message") or (problem.text or "")).strip() if problem is not None else None,
            "tags": [t.strip() for t in (props.get("tags") or "").split(",") if t.strip()],
        })
    return {
        "device": suite.get("device") or "",
        "tests": int(suite.get("tests") or len(cases)),
        "failures": int(suite.get("failures") or 0),
        "time": float(suite.get("time") or 0),
        "timestamp": suite.get("timestamp") or "",
        "cases": cases,
    }


def flow_description(flow_file: Path) -> str:
    """The leading comment block of a flow file, as plain text."""
    if not flow_file.exists():
        return ""
    lines = []
    for line in flow_file.read_text(encoding="utf-8").splitlines():
        if line.startswith("#"):
            lines.append(line.lstrip("#").strip())
        elif lines or line.strip():
            break
    text = " ".join(l for l in lines if l)
    text = re.sub(r"^Journey(?: \([^)]*\))?:\s*", "", text)
    return text[:1].upper() + text[1:]


def humanize(name: str) -> str:
    name = re.sub(r"^\d+_", "", name)
    return name.replace("_", " ").replace("-", " ").strip().capitalize()


def checkpoint_caption(path: Path) -> str:
    return humanize(path.stem.removeprefix("checkpoint-"))


def load_commands(flow_dir: Path) -> list[dict]:
    path = flow_dir / "commands.json"
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return []
    return data if isinstance(data, list) else data.get("commands", [])


def run_variables(commands: list[dict]) -> dict:
    for entry in commands:
        evaluated = (entry.get("metadata") or {}).get("evaluatedCommand") or {}
        env = (evaluated.get("defineVariablesCommand") or {}).get("env")
        if env:
            return env
    return {}


# --------------------------------------------------------------------------- step text
def _selector(sel: dict | None) -> str:
    if not sel:
        return ""
    parts = []
    if sel.get("idRegex"):
        parts.append(f"#{sel['idRegex']}")
    if sel.get("textRegex"):
        parts.append(f"“{sel['textRegex']}”")
    if sel.get("index") is not None:
        parts.append(f"[{sel['index']}]")
    if sel.get("enabled") is not None:
        parts.append("enabled" if sel["enabled"] else "disabled")
    if sel.get("checked") is not None:
        parts.append("checked" if sel["checked"] else "unchecked")
    return " ".join(parts) or "element"


def describe(kind: str, body: dict, secrets: set[str]) -> str:
    b = body or {}
    if kind == "runFlowCommand":
        cond = b.get("condition") or {}
        if b.get("sourceDescription"):
            return f"Run {b['sourceDescription']}"
        if cond.get("visible"):
            return f"If {_selector(cond['visible'])} is visible"
        if cond.get("notVisible"):
            return f"If {_selector(cond['notVisible'])} is not visible"
        if cond.get("scriptCondition"):
            return "Conditional steps"
        return "Run steps"
    if kind == "tapOnElement":
        return f"Tap {_selector(b.get('selector'))}"
    if kind == "tapOnPoint" or kind == "tapOnPointV2Command":
        return f"Tap at {b.get('point') or ''}".strip()
    if kind == "assertConditionCommand":
        cond = b.get("condition") or {}
        if cond.get("visible"):
            return f"Expect {_selector(cond['visible'])} visible"
        if cond.get("notVisible"):
            return f"Expect {_selector(cond['notVisible'])} not visible"
        return "Expect condition"
    if kind == "inputTextCommand":
        text = b.get("text") or ""
        shown = "••••" if text in secrets else text
        return f"Type “{shown}”"
    if kind == "eraseTextCommand":
        return f"Erase {b.get('charactersToErase') or ''} characters".replace("  ", " ")
    if kind == "scrollUntilVisibleCommand":
        return f"Scroll until {_selector(b.get('selector'))} is visible"
    if kind == "takeScreenshotCommand":
        return f"Screenshot: {checkpoint_caption(Path(b.get('path') or 'screenshot'))}"
    if kind == "openLinkCommand":
        return f"Open {b.get('link') or 'link'}"
    if kind == "launchAppCommand":
        return "Launch the app"
    if kind == "stopAppCommand":
        return "Stop the app"
    if kind == "backPressCommand":
        return "Press back"
    if kind == "hideKeyboardCommand":
        return "Hide the keyboard"
    if kind == "waitForAnimationToEndCommand":
        return "Wait for animations to settle"
    return humanize(re.sub(r"Command$", "", kind).replace("On", " on "))


def steps_for(commands: list[dict], max_depth: int, secrets: set[str]) -> list[dict]:
    rows = []
    for entry in commands:
        command = entry.get("command") or {}
        if not command:
            continue
        kind = next(iter(command))
        meta = entry.get("metadata") or {}
        depth = int(meta.get("depth") or 0)
        if kind in HIDDEN_COMMANDS or depth > max_depth:
            continue
        evaluated = (meta.get("evaluatedCommand") or {}).get(kind) or command[kind]
        error = meta.get("error")
        if isinstance(error, dict):
            error = error.get("message") or json.dumps(error)
        rows.append({
            "text": describe(kind, evaluated, secrets),
            "status": meta.get("status") or "",
            "duration": meta.get("duration"),
            "depth": depth,
            "error": error,
        })
    return rows


# --------------------------------------------------------------------------- html
_SCRATCH = Path(tempfile.mkdtemp(prefix="order_app_e2e_report_"))


def _shrink(path: Path) -> Path | None:
    """A downscaled JPEG copy of a screenshot, made with macOS `sips`; None if unavailable."""
    sips = shutil.which("sips")
    if not sips:
        return None
    out = _SCRATCH / (path.parent.parent.name + "-" + path.stem + ".jpg")
    result = subprocess.run(
        [sips, "-Z", str(EMBED_MAX_PX), "-s", "format", "jpeg", "-s", "formatOptions", str(EMBED_JPEG_QUALITY),
         str(path), "--out", str(out)],
        capture_output=True,
    )
    return out if result.returncode == 0 and out.exists() else None


def img_data_uri(path: Path) -> str:
    source = _shrink(path) or path
    mime = "image/jpeg" if source.suffix.lower() in (".jpg", ".jpeg") else "image/png"
    return f"data:{mime};base64," + base64.b64encode(source.read_bytes()).decode("ascii")


def fmt_seconds(s: float) -> str:
    s = int(round(s))
    return f"{s // 60}m {s % 60:02d}s" if s >= 60 else f"{s}s"


def fmt_ms(ms) -> str:
    if ms is None:
        return ""
    return f"{ms / 1000:.1f}s" if ms >= 1000 else f"{ms} ms"


STATUS_CLASS = {"SUCCESS": "pass", "COMPLETED": "pass", "FAILURE": "fail", "FAILED": "fail", "ERROR": "fail",
                "SKIPPED": "skip", "WARNED": "warn"}
STATUS_LABEL = {"SUCCESS": "Passed", "FAILURE": "Failed", "ERROR": "Error", "SKIPPED": "Skipped"}

CSS = """
:root { --ink:#1f2328; --muted:#59636e; --line:#d1d9e0; --soft:#f6f8fa; --pass:#1a7f37; --pass-bg:#dafbe1;
        --fail:#cf222e; --fail-bg:#ffebe9; --skip:#59636e; --skip-bg:#eff2f5; --accent:#2f6cc0; }
* { box-sizing: border-box; }
body { margin:0; font:14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; color:var(--ink); background:#fff; }
main { max-width: 1080px; margin: 0 auto; padding: 32px 28px 64px; }
header.report { border-bottom: 1px solid var(--line); padding-bottom: 20px; margin-bottom: 24px; }
h1 { font-size: 26px; margin: 0 0 4px; letter-spacing: -0.01em; }
h2 { font-size: 19px; margin: 0; }
h3 { font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 22px 0 10px; }
.sub { color: var(--muted); margin: 0; }
.verdict { display:inline-flex; align-items:center; gap:8px; font-weight:700; font-size:15px; padding:6px 12px; border-radius:999px; margin-top:14px; }
.verdict.pass { color:var(--pass); background:var(--pass-bg); } .verdict.fail { color:var(--fail); background:var(--fail-bg); }
.kpis { display:grid; grid-template-columns: repeat(4, 1fr); gap:12px; margin: 20px 0 6px; }
.kpi { border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
.kpi .v { font-size:24px; font-weight:700; font-variant-numeric: tabular-nums; }
.kpi .l { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.05em; }
.bar { height:8px; border-radius:999px; background:var(--fail-bg); overflow:hidden; margin-top:10px; }
.bar > span { display:block; height:100%; background:var(--pass); }
dl.meta { display:grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 16px 0 0; font-size:13px; }
dl.meta dt { color:var(--muted); } dl.meta dd { margin:0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:12.5px; word-break: break-all; }
table { width:100%; border-collapse: collapse; font-size:13.5px; }
th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align: top; }
th { font-size:12px; color:var(--muted); font-weight:600; text-transform:uppercase; letter-spacing:.04em; background:var(--soft); }
td.num, th.num { text-align:right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.badge { display:inline-block; font-size:12px; font-weight:700; padding:2px 9px; border-radius:999px; white-space:nowrap; }
.badge.pass { color:var(--pass); background:var(--pass-bg); } .badge.fail { color:var(--fail); background:var(--fail-bg); }
.badge.skip, .badge.warn { color:var(--skip); background:var(--skip-bg); }
.tag { display:inline-block; font-size:11.5px; color:var(--accent); background:#ddf4ff; border-radius:6px; padding:1px 7px; margin: 0 4px 2px 0; }
section.flow { border:1px solid var(--line); border-radius:12px; padding:18px 20px; margin: 22px 0; }
section.flow.fail { border-color: #ffcecb; box-shadow: inset 4px 0 0 var(--fail); }
section.flow > .head { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.desc { margin: 8px 0 0; color: var(--ink); }
.facts { color:var(--muted); font-size:12.5px; margin-top:6px; }
.failure { background: var(--fail-bg); border:1px solid #ffcecb; color:#82071e; border-radius:8px; padding:10px 12px; margin-top:14px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:12.5px; white-space: pre-wrap; }
.gallery { display:grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap:14px; }
figure { margin:0; } figure img { width:100%; border:1px solid var(--line); border-radius:12px; display:block; background:var(--soft); }
figcaption { font-size:12px; color:var(--muted); margin-top:6px; text-align:center; }
figure.failed img { border-color: var(--fail); box-shadow: 0 0 0 2px var(--fail-bg); }
details > summary { cursor:pointer; color:var(--accent); font-weight:600; font-size:13px; margin-top: 18px; }
table.steps td { padding:5px 10px; font-size:12.5px; } table.steps .st { width: 82px; }
table.steps tr.d1 td.text { padding-left: 26px; color: var(--muted); }
table.steps tr.fail td { background: var(--fail-bg); }
.empty { color: var(--muted); font-style: italic; font-size: 13px; }
footer { color:var(--muted); font-size:12px; margin-top:40px; border-top:1px solid var(--line); padding-top:14px; }
@media print {
  @page { size: A4; margin: 14mm 12mm; }
  main { max-width:none; padding:0; }
  body { font-size: 11.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  section.flow { break-inside: auto; page-break-before: always; }
  section.flow .head, .gallery, figure { break-inside: avoid; }
  .summary-table { break-inside: avoid; }
  details > summary { display:none; }
  .gallery { grid-template-columns: repeat(4, 1fr); }
  a { color: inherit; text-decoration: none; }
}
"""


def render(junit: dict, run_dir: Path | None, variables: dict, flows: list[dict], for_print: bool) -> str:
    e = html.escape
    total = junit["tests"]
    failed = sum(1 for f in flows if STATUS_CLASS.get(f["status"]) == "fail")
    passed = sum(1 for f in flows if STATUS_CLASS.get(f["status"]) == "pass")
    rate = (passed / total * 100) if total else 0
    ok = failed == 0 and total > 0
    started = junit["timestamp"]
    try:
        started_h = datetime.fromisoformat(started).strftime("%d %b %Y, %H:%M:%S")
    except ValueError:
        started_h = started

    out = [f"<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
           f"<title>Order app E2E report · {e(started_h)}</title><style>{CSS}</style></head><body><main>"]

    out.append("<header class='report'>")
    out.append("<h1>Order app end-to-end report</h1>")
    out.append(f"<p class='sub'>Maestro functional tests of <b>order_app</b> against the live Pizza Co. platform · {e(started_h)}</p>")
    out.append(f"<div class='verdict {'pass' if ok else 'fail'}'>{'✔ All journeys passed' if ok else f'✘ {failed} of {total} journeys failed'}</div>")
    out.append("<div class='kpis'>"
               f"<div class='kpi'><div class='v'>{total}</div><div class='l'>Journeys</div></div>"
               f"<div class='kpi'><div class='v' style='color:var(--pass)'>{passed}</div><div class='l'>Passed</div></div>"
               f"<div class='kpi'><div class='v' style='color:{'var(--fail)' if failed else 'inherit'}'>{failed}</div><div class='l'>Failed</div></div>"
               f"<div class='kpi'><div class='v'>{fmt_seconds(junit['time'])}</div><div class='l'>Duration</div></div>"
               "</div>")
    out.append(f"<div class='bar' title='{rate:.0f}% passed'><span style='width:{rate:.1f}%'></span></div>")
    out.append("<dl class='meta'>")
    if junit["device"]:
        out.append(f"<dt>Device</dt><dd>{e(junit['device'])}</dd>")
    for key in SHOWN_VARS:
        if variables.get(key):
            label = {"APP_ID": "App", "APP_URL": "Metro URL", "USERNAME": "Test account"}[key]
            out.append(f"<dt>{label}</dt><dd>{e(variables[key])}</dd>")
    if run_dir:
        out.append(f"<dt>Artifacts</dt><dd>{e(str(run_dir.relative_to(HERE)) if run_dir.is_relative_to(HERE) else str(run_dir))}</dd>")
    out.append("</dl></header>")

    # summary table
    out.append("<h3>Journeys</h3><table class='summary-table'><thead><tr><th>#</th><th>Journey</th><th>Tags</th><th>Status</th><th class='num'>Duration</th></tr></thead><tbody>")
    for i, f in enumerate(flows, 1):
        cls = STATUS_CLASS.get(f["status"], "skip")
        out.append(f"<tr><td class='num'>{i}</td><td><a href='#{e(f['id'])}'>{e(f['title'])}</a></td>"
                   f"<td>{''.join(f'<span class=tag>{e(t)}</span>' for t in f['tags'])}</td>"
                   f"<td><span class='badge {cls}'>{e(STATUS_LABEL.get(f['status'], f['status'].title()))}</span></td>"
                   f"<td class='num'>{fmt_seconds(f['time'])}</td></tr>")
    out.append("</tbody></table>")

    # flow sections
    for i, f in enumerate(flows, 1):
        cls = STATUS_CLASS.get(f["status"], "skip")
        out.append(f"<section class='flow {cls}' id='{e(f['id'])}'><div class='head'><h2>{i}. {e(f['title'])}</h2>"
                   f"<span class='badge {cls}'>{e(STATUS_LABEL.get(f['status'], f['status'].title()))}</span></div>")
        if f["description"]:
            out.append(f"<p class='desc'>{e(f['description'])}</p>")
        facts = [fmt_seconds(f["time"]), f"<code>{e(f['file'] or '')}</code>"]
        if f["tags"]:
            facts.append("tags: " + ", ".join(e(t) for t in f["tags"]))
        out.append(f"<div class='facts'>{' · '.join(facts)}</div>")
        if f["failure"]:
            out.append(f"<div class='failure'>{e(f['failure'])}</div>")

        out.append("<h3>Checkpoints</h3>")
        shots = f["checkpoints"] + f["failure_shots"]
        if shots:
            out.append("<div class='gallery'>")
            for shot in f["checkpoints"]:
                out.append(f"<figure><img src='{img_data_uri(shot)}' alt='{e(checkpoint_caption(shot))}'><figcaption>{e(checkpoint_caption(shot))}</figcaption></figure>")
            for shot in f["failure_shots"]:
                out.append(f"<figure class='failed'><img src='{img_data_uri(shot)}' alt='Failure'><figcaption>At failure</figcaption></figure>")
            out.append("</div>")
        else:
            out.append("<p class='empty'>No screenshots were captured for this journey.</p>")

        if f["steps"]:
            out.append(f"<details{' open' if for_print or cls == 'fail' else ''}><summary>Step log ({len(f['steps'])} steps)</summary>")
            if for_print:
                out.append("<h3>Step log</h3>")
            out.append("<table class='steps'><thead><tr><th class='st'>Status</th><th>Step</th><th class='num'>Time</th></tr></thead><tbody>")
            for s in f["steps"]:
                scls = STATUS_CLASS.get(s["status"], "skip")
                row_cls = f"d{min(s['depth'], 1)}" + (" fail" if scls == "fail" else "")
                err = f"<div class='failure' style='margin-top:4px'>{e(str(s['error']))}</div>" if s["error"] else ""
                out.append(f"<tr class='{row_cls}'><td class='st'><span class='badge {scls}'>{e(s['status'].title() or '—')}</span></td>"
                           f"<td class='text'>{e(s['text'])}{err}</td><td class='num'>{fmt_ms(s['duration'])}</td></tr>")
            out.append("</tbody></table></details>")
        out.append("</section>")

    out.append(f"<footer>Generated {datetime.now().strftime('%d %b %Y, %H:%M')} by order_app_e2e/scripts/report.py from "
               "reports/junit.xml and Maestro's run artifacts. Test credentials are masked.</footer>")
    out.append("</main></body></html>")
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
        found = shutil.which(name)
        if found:
            return found
    # Playwright's bundled Chromium (installed for web_e2e), newest first.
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
           f"--print-to-pdf={pdf_path}", "--virtual-time-budget=10000", html_path.resolve().as_uri()]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if not pdf_path.exists() or pdf_path.stat().st_size == 0:
        sys.stderr.write(result.stderr[-2000:])
        raise SystemExit("Chrome did not produce a PDF.")


# --------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--junit", type=Path, default=REPORTS / "junit.xml", help="JUnit file from the run (default: reports/junit.xml)")
    ap.add_argument("--run-dir", type=Path, help="Maestro artifacts folder of the run (default: newest under reports/artifacts)")
    ap.add_argument("--out", type=Path, default=REPORTS / "html" / "index.html", help="HTML output (default: reports/html/index.html)")
    ap.add_argument("--pdf", nargs="?", const=REPORTS / "order_app_e2e_report.pdf", type=Path, metavar="PATH",
                    help="also write a PDF (default path: reports/order_app_e2e_report.pdf)")
    ap.add_argument("--step-depth", type=int, default=DEFAULT_STEP_DEPTH, help="how deep into subflows the step log goes (default 1)")
    args = ap.parse_args()

    if not args.junit.exists():
        raise SystemExit(f"{args.junit} not found. Run ./scripts/run.sh first.")
    junit = read_junit(args.junit)
    run_dir = args.run_dir or latest_run_dir()

    flows, variables = [], {}
    for case in junit["cases"]:
        flow_dir = run_dir / case["name"] if run_dir else None
        commands = load_commands(flow_dir) if flow_dir else []
        variables = variables or run_variables(commands)
        secrets = {v for k, v in run_variables(commands).items() if k in SECRET_VARS and v}
        shots_dir = flow_dir / "takeScreenshot" if flow_dir else None
        checkpoints = sorted(shots_dir.glob("checkpoint-*.png"), key=lambda p: p.stat().st_mtime) if shots_dir and shots_dir.exists() else []
        fail_dir = flow_dir / "screenshots" if flow_dir else None
        failure_shots = sorted(fail_dir.glob("*.png"))[-1:] if fail_dir and fail_dir.exists() and case["status"] != "SUCCESS" else []
        flows.append({
            **case,
            "title": humanize(case["name"]),
            "description": flow_description(HERE / (case["file"] or "")),
            "checkpoints": checkpoints,
            "failure_shots": failure_shots,
            "steps": steps_for(commands, args.step_depth, secrets),
        })
    variables = {k: v for k, v in variables.items() if k not in SECRET_VARS}

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(render(junit, run_dir, variables, flows, for_print=False), encoding="utf-8")
    print(f"HTML report: {args.out}")

    if args.pdf:
        print_html = args.out.with_name("print.html")
        print_html.write_text(render(junit, run_dir, variables, flows, for_print=True), encoding="utf-8")
        args.pdf.parent.mkdir(parents=True, exist_ok=True)
        print_pdf(print_html, args.pdf)
        print_html.unlink(missing_ok=True)
        print(f"PDF report:  {args.pdf}")
    shutil.rmtree(_SCRATCH, ignore_errors=True)


if __name__ == "__main__":
    main()
