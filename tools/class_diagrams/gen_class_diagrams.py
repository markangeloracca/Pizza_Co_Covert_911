#!/usr/bin/env python3
"""
Generate letter-size (8.5" x 11") UML class diagrams for each backend microservice, straight from
its Java source.

A whole service does not fit legibly on one sheet, so each service is laid out as a short set of
pages, each sized and checked to print on US Letter (portrait or landscape) with text no smaller
than about 6 pt:

    page 1   Overview: every top-level type as a name-only box, grouped by package, with all
             relationships (types nested in a holder such as KafkaEvents are folded into it).
    page 2+  One page per package with full members. A package too big for one sheet is split
             into parts. Types from other packages that a page refers to are drawn as small grey
             "context" boxes so every connector still has both ends.

For each page of each service, under _project_artifacts/architecture_artifacts/class_diagrams/<service>/:
    <service>_class_diagram_pNN_<part>.puml   PlantUML source; `scale max` keeps any export within
                                              the printable area of the chosen letter orientation
    <service>_class_diagram_pNN_<part>.mmd    Mermaid source with the same content and direction
    <service>_class_diagram_pNN_<part>.svg    an 8.5in x 11in (or 11in x 8.5in) page with the diagram
    <service>_class_diagram_pNN_<part>.png    the same page at 300 dpi (2550 x 3300 or 3300 x 2550)
and <service>_class_diagram.pdf with all of that service's pages. Under class_diagrams/,
pizza_co_class_diagrams.pdf combines every service; its first page links to each service and page.

Connectors use only horizontal and vertical segments: PlantUML with `skinparam linetype ortho`,
Mermaid with step curves. Each page is laid out top-to-bottom and left-to-right and the one that
prints larger is kept.

Needs Java (PlantUML) and Google Chrome or Chromium (page PNGs and PDFs). The PlantUML jar is
fetched into ~/.m2 with the services' Maven wrapper the first time. If MMDC points at a Mermaid CLI
(mmdc), each page's Mermaid direction is chosen by rendering it too; otherwise it follows PlantUML.

    python3 tools/class_diagrams/gen_class_diagrams.py
"""

from __future__ import annotations

import argparse
import html
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from java_model import JType, Member, Relations, parse_service, relations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "_project_artifacts" / "architecture_artifacts" / "class_diagrams"
PLANTUML_VERSION = "1.2024.8"

SERVICES = [
    ("order_service", "Order Service"),
    ("order_incident_adapter_service", "Order Incident Adapter Service"),
    ("command_center_service", "Command Center Service"),
    ("responder_service", "Responder Service"),
    ("live_location_service", "Live Location Service"),
]

# Letter at 96 px per inch (CSS and PlantUML units).
PAGE_SIZE = {"portrait": (816, 1056), "landscape": (1056, 816)}
MARGIN = 48          # 0.5 in
FOOTER = 22
PNG_SCALE = 300 / 96
# Smallest print scale accepted for a page. PlantUML member text is 14 px, so 0.58 keeps it at about
# 6 pt on paper; the overview has only bold type names and may go a little smaller.
MIN_DETAIL_SCALE = 0.58
MIN_OVERVIEW_SCALE = 0.45
MAX_SCALE = 1.25
# Neighbouring pages are joined if the joined page still prints at this scale (about 8 pt text), or no
# smaller than the denser of the two pages already prints.
MIN_MERGED_SCALE = 0.75


def printable(orientation: str) -> tuple[int, int]:
    pw, ph = PAGE_SIZE[orientation]
    return pw - 2 * MARGIN, ph - 2 * MARGIN - FOOTER


def fit(w: float, h: float) -> tuple[str, float]:
    """Best letter orientation for a w x h diagram and the scale it prints at."""
    best = ("portrait", 0.0)
    for orientation in ("portrait", "landscape"):
        aw, ah = printable(orientation)
        s = min(aw / w, ah / h, MAX_SCALE)
        if s > best[1] + 1e-9:
            best = (orientation, s)
    return best


# --------------------------------------------------------------------------- pages
@dataclass
class Page:
    service: str
    service_title: str
    kind: str                     # overview | detail
    heading: str
    slug: str
    focus: list[JType]
    context: list[JType]
    rel: Relations
    labels: dict[str, str] = field(default_factory=dict)   # overview: holder -> "N nested types"
    direction: str = "TB"
    orientation: str = "portrait"
    scale: float = 0.0
    number: int = 0
    total: int = 0
    mermaid_scale: float | None = None

    @property
    def stem(self) -> str:
        return f"{self.service}_class_diagram_p{self.number:02d}_{self.slug}"

    @property
    def title(self) -> str:
        return f"{self.service_title} — {self.heading}"


def short_package(pkg: str, base: str) -> str:
    if pkg == base:
        return "application"
    return pkg[len(base) + 1:] if pkg.startswith(base + ".") else pkg


def root_of(name: str) -> str:
    return name.split(".")[0]


def overview_page(service: str, title: str, types: list[JType], rel: Relations) -> Page:
    top = [t for t in types if t.outer is None]
    nested_count: dict[str, int] = {}
    for t in types:
        if t.outer:
            nested_count[root_of(t.name)] = nested_count.get(root_of(t.name), 0) + 1
    r = Relations()
    seen: set[tuple] = set()

    def add(bucket: list, kind: str, a: str, b: str, item: tuple) -> None:
        if a != b and (kind, a, b) not in seen:
            seen.add((kind, a, b))
            bucket.append(item)

    for c, p in rel.inherits:
        add(r.inherits, "inh", root_of(c), root_of(p), (root_of(c), root_of(p)))
    for c, p in rel.realizes:
        add(r.realizes, "real", root_of(c), root_of(p), (root_of(c), root_of(p)))
    many_of: dict[tuple[str, str], bool] = {}
    for o, t, m in rel.associations:
        key = (root_of(o), root_of(t))
        if key[0] != key[1]:
            many_of[key] = many_of.get(key, False) or m
    for (o, t), m in many_of.items():
        add(r.associations, "assoc", o, t, (o, t, m))
    for u, t in rel.uses:
        if (root_of(u), root_of(t)) not in many_of:
            add(r.uses, "uses", root_of(u), root_of(t), (root_of(u), root_of(t)))
    labels = {k: f"{v} nested type{'s' if v != 1 else ''}" for k, v in nested_count.items()}
    return Page(service, title, "overview", "Overview", "overview", top, [], r, labels)


def detail_page(service: str, title: str, focus: list[JType], by_name: dict[str, JType], rel: Relations,
                heading: str, slug: str) -> Page:
    names = {t.name for t in focus}
    r, ctx = Relations(), []

    def need(n: str) -> None:
        if n not in names and n not in ctx:
            ctx.append(n)

    for c, p in rel.inherits:
        if c in names:
            r.inherits.append((c, p))
            need(p)
    for c, p in rel.realizes:
        if c in names:
            r.realizes.append((c, p))
            need(p)
    for o, t, m in rel.associations:
        if o in names:
            r.associations.append((o, t, m))
            need(t)
    for o, i in rel.nests:
        if i in names:
            r.nests.append((o, i))
            need(o)
    for u, t in rel.uses:
        if u in names:
            r.uses.append((u, t))
            need(t)
    return Page(service, title, "detail", heading, slug, focus, [by_name[n] for n in ctx], r)


def units(types: list[JType]) -> list[list[JType]]:
    """Top-level types with their nested types, in source order."""
    out: list[list[JType]] = []
    index: dict[str, list[JType]] = {}
    for t in types:
        key = root_of(t.name)
        if key not in index:
            index[key] = []
            out.append(index[key])
        index[key].append(t)
    return out


def split(group: list[JType]) -> tuple[list[JType], list[JType]]:
    """Halve a group, at the unit boundary nearest the middle where there is one."""
    us = units(group)
    if len(us) > 1:
        total = len(group)
        best_i, best_d, acc = 1, float(total), 0
        for i in range(1, len(us)):
            acc += len(us[i - 1])
            if abs(acc - total / 2) < best_d:
                best_i, best_d = i, abs(acc - total / 2)
        return [t for u in us[:best_i] for t in u], [t for u in us[best_i:] for t in u]
    mid = max(1, len(group) // 2)
    return group[:mid], group[mid:]


# --------------------------------------------------------------------------- PlantUML
MAX_SIGNATURE = 90   # characters; longer parameter lists are shortened so a class box stays page-sized


def param_list(m: Member, full: "callable") -> str:
    """Parameters as `full(type, name)`; past MAX_SIGNATURE show types only, then elide the middle."""
    text = ", ".join(full(t, n) for t, n in m.params)
    if len(m.name) + len(text) <= MAX_SIGNATURE:
        return text
    types = [t for t, _ in m.params]
    text = ", ".join(types)
    if len(m.name) + len(text) <= MAX_SIGNATURE or len(types) <= 3:
        return text
    return ", ".join(types[:2] + [f"…{len(types) - 3} more…", types[-1]])


def puml_member(m: Member) -> str:
    mods = ("{static} " if m.static else "") + ("{abstract} " if m.abstract else "")
    if m.kind == "constant":
        return f"    {m.name}"
    if m.kind == "field":
        return f"    {mods}{m.visibility}{m.name} : {m.type}"
    params = param_list(m, lambda t, n: f"{n} : {t}")
    return f"    {mods}{m.visibility}{m.name}({params}) : {m.type}"


KEYWORD = {"class": "class", "abstract": "abstract class", "interface": "interface", "enum": "enum", "record": "class"}


def pid(name: str) -> str:
    return name.replace(".", "_")


def to_puml(page: Page, direction: str, orientation: str | None) -> str:
    lines = [
        "@startuml",
        f"title {page.title}",
        "' Generated by tools/class_diagrams/gen_class_diagrams.py from the service's Java source. Do not edit by hand.",
    ]
    if orientation:
        aw, ah = printable(orientation)
        lines.append(f"' One page of a set laid out for US Letter, {orientation}: `scale max` keeps any export")
        lines.append("' inside the printable area (0.5 in margins at 96 dpi).")
        lines.append(f"scale max {aw}*{ah}")
    lines += [
        "set separator none",
        "skinparam linetype ortho",
        "skinparam classAttributeIconSize 0",
        "skinparam shadowing false",
        "skinparam nodesep 30",
        "skinparam ranksep 50",
        "skinparam packageStyle rectangle",
        "skinparam defaultFontName Helvetica",
        "skinparam classFontStyle bold",
        "skinparam class {",
        "  BackgroundColor #FFFFFF",
        "  BorderColor #3D4B66",
        "  ArrowColor #3D4B66",
        "  BackgroundColor<<context>> #EEF1F6",
        "  BorderColor<<context>> #9AA6BD",
        "  FontColor<<context>> #5B6475",
        "}",
        "skinparam package {",
        "  BackgroundColor #F5F7FB",
        "  BorderColor #9AA6BD",
        "}",
        "hide empty members",
        "hide <<context>> stereotype",
    ]
    if page.kind == "overview":
        lines.append("hide members")
    if direction == "LR":
        lines.append("left to right direction")
    lines.append("")
    by_pkg: dict[str, list[JType]] = {}
    for t in page.focus:
        by_pkg.setdefault(t.package, []).append(t)
    for pkg in sorted(by_pkg):
        lines.append(f'package "{pkg}" {{')
        for t in by_pkg[pkg]:
            stereo = []
            if t.kind == "record":
                stereo.append("<<record>>")
            if t.name in page.labels:
                stereo.append(f"<<{page.labels[t.name]}>>")
            head = f'  {KEYWORD[t.kind]} "{t.name}" as {pid(t.name)}'
            if stereo:
                head += " " + " ".join(stereo)
            lines.append(head + " {")
            if page.kind == "detail":
                lines += ["  " + puml_member(m) for m in t.members]
            lines.append("  }")
        lines.append("}")
    for t in page.context:
        lines.append(f'{KEYWORD[t.kind]} "{t.name}" as {pid(t.name)} <<context>>')
    lines.append("")
    lines += [f"{pid(o)} +-- {pid(i)}" for o, i in page.rel.nests]
    lines += [f"{pid(p)} <|-- {pid(c)}" for c, p in page.rel.inherits]
    lines += [f"{pid(p)} <|.. {pid(c)}" for c, p in page.rel.realizes]
    lines += [f"{pid(o)} -->{' \"*\"' if m else ''} {pid(t)}" for o, t, m in page.rel.associations]
    lines += [f"{pid(u)} ..> {pid(t)}" for u, t in page.rel.uses]
    lines.append("@enduml")
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------------- Mermaid
def mmd_type(t: str) -> str:
    return t.replace("<", "~").replace(">", "~").replace("[]", "Array")


def mmd_member(m: Member) -> str:
    suffix = ("$" if m.static else "") + ("*" if m.abstract else "")
    if m.kind == "constant":
        return f"      {m.name}"
    if m.kind == "field":
        return f"      {m.visibility}{mmd_type(m.type)} {m.name}{'$' if m.static else ''}"
    params = mmd_type(param_list(m, lambda t, n: f"{t} {n}"))
    return f"      {m.visibility}{m.name}({params}){suffix} {mmd_type(m.type)}"


ANNOTATION = {"interface": "interface", "enum": "enumeration", "record": "record", "abstract": "abstract"}


def to_mmd(page: Page, base: str, direction: str) -> str:
    lines = [
        "---",
        f"title: {page.title}",
        "config:",
        "  flowchart:",
        "    curve: step",
        "  class:",
        "    curve: step",
        "    hideEmptyMembersBox: true",
        "    nodeSpacing: 25",
        "    rankSpacing: 35",
        "    padding: 4",
        "---",
        "%% Generated by tools/class_diagrams/gen_class_diagrams.py from the service's Java source. Do not edit by hand.",
        f"%% Page {page.number} of {page.total} for {page.service_title}, laid out for US Letter.",
        "%% Boxes marked <<context>> belong to another package and are shown so every connector has both ends.",
        "classDiagram",
        f"  direction {direction}",
    ]
    by_pkg: dict[str, list[JType]] = {}
    for t in page.focus:
        by_pkg.setdefault(t.package, []).append(t)
    for pkg in sorted(by_pkg):
        ns = re.sub(r"\W", "_", short_package(pkg, base))
        lines.append(f"  namespace {ns} {{")
        for t in by_pkg[pkg]:
            annotations = [ANNOTATION[t.kind]] if t.kind in ANNOTATION else []
            if t.name in page.labels:
                annotations.append(page.labels[t.name])
            body = [f"      <<{a}>>" for a in annotations]
            if page.kind == "detail":
                body += [mmd_member(m) for m in t.members]
            if body:
                lines.append(f'    class {pid(t.name)}["{t.name}"] {{')
                lines += body
                lines.append("    }")
            else:
                lines.append(f'    class {pid(t.name)}["{t.name}"]')
        lines.append("  }")
    for t in page.context:
        lines.append(f'  class {pid(t.name)}["{t.name}"] {{')
        lines.append("    <<context>>")
        lines.append("  }")
    lines += [f"  {pid(o)} .. {pid(i)}" for o, i in page.rel.nests]
    lines += [f"  {pid(p)} <|-- {pid(c)}" for c, p in page.rel.inherits]
    lines += [f"  {pid(p)} <|.. {pid(c)}" for c, p in page.rel.realizes]
    lines += [f"  {pid(o)} -->{' \"*\"' if m else ''} {pid(t)}" for o, t, m in page.rel.associations]
    lines += [f"  {pid(u)} ..> {pid(t)}" for u, t in page.rel.uses]
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------------- tools
def plantuml_jar() -> Path:
    jar = (Path.home() / f".m2/repository/net/sourceforge/plantuml/plantuml/{PLANTUML_VERSION}"
           / f"plantuml-{PLANTUML_VERSION}.jar")
    if not jar.exists():
        print(f"Fetching PlantUML {PLANTUML_VERSION} into ~/.m2 ...")
        subprocess.run([str(ROOT / "order_service/mvnw"), "-q", "dependency:get",
                        f"-Dartifact=net.sourceforge.plantuml:plantuml:{PLANTUML_VERSION}"],
                       cwd=ROOT / "order_service", check=True)
    return jar


def java_bin() -> str:
    home = os.environ.get("JAVA_HOME")
    for candidate in ([Path(home) / "bin/java"] if home else []) + [
            Path("/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home/bin/java")]:
        if candidate.exists():
            return str(candidate)
    return shutil.which("java") or "java"


def render_svgs(sources: dict[str, str]) -> dict[str, str]:
    """Render many PlantUML sources in one JVM; returns key -> SVG text."""
    with tempfile.TemporaryDirectory(prefix="classdiag-") as tmp:
        files = []
        for key, text in sources.items():
            p = Path(tmp) / f"{key}.puml"
            p.write_text(text, encoding="utf-8")
            files.append(str(p))
        subprocess.run([java_bin(), "-DPLANTUML_LIMIT_SIZE=32768", "-Djava.awt.headless=true", "-jar",
                        str(plantuml_jar()), "-tsvg", "-charset", "UTF-8", *files], check=True)
        return {key: (Path(tmp) / f"{key}.svg").read_text(encoding="utf-8") for key in sources}


VIEWBOX = re.compile(r'viewBox="([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"')


def svg_size(svg: str) -> tuple[float, float]:
    m = VIEWBOX.search(svg)
    return float(m.group(3)), float(m.group(4))


CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
]


def find_chrome() -> str:
    env = os.environ.get("CHROME_PATH")
    if env and Path(env).exists():
        return env
    for c in CHROME_CANDIDATES:
        if Path(c).exists():
            return c
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        if shutil.which(name):
            return shutil.which(name)
    raise SystemExit("No Chrome/Chromium found. Install Google Chrome, or set CHROME_PATH.")


def chrome(*args: str) -> None:
    with tempfile.TemporaryDirectory(prefix="classdiag-chrome-") as profile:
        subprocess.run([find_chrome(), "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
                        f"--user-data-dir={profile}", *args], capture_output=True, text=True, timeout=300)


def print_pdf(html_path: Path, pdf_path: Path) -> None:
    pdf_path.unlink(missing_ok=True)
    chrome("--no-pdf-header-footer", f"--print-to-pdf={pdf_path}", "--virtual-time-budget=5000",
           html_path.resolve().as_uri())
    if not pdf_path.exists() or pdf_path.stat().st_size == 0:
        raise SystemExit(f"Chrome did not produce {pdf_path}")


def screenshot_png(svg_path: Path, png_path: Path, orientation: str) -> None:
    pw, ph = PAGE_SIZE[orientation]
    png_path.unlink(missing_ok=True)
    chrome(f"--screenshot={png_path}", f"--window-size={pw},{ph}", f"--force-device-scale-factor={PNG_SCALE}",
           "--default-background-color=FFFFFFFF", svg_path.resolve().as_uri())
    if not png_path.exists():
        raise SystemExit(f"Chrome did not produce {png_path}")


def mermaid_size(mmd: str) -> tuple[float, float] | None:
    """Render with the Mermaid CLI named by MMDC, if any, and return the diagram size."""
    mmdc = os.environ.get("MMDC")
    if not mmdc:
        return None
    with tempfile.TemporaryDirectory(prefix="classdiag-mmd-") as tmp:
        src, out = Path(tmp) / "d.mmd", Path(tmp) / "d.svg"
        src.write_text(mmd, encoding="utf-8")
        cmd = [mmdc, "-i", str(src), "-o", str(out)]
        if os.environ.get("MMDC_PUPPETEER_CONFIG"):
            cmd += ["-p", os.environ["MMDC_PUPPETEER_CONFIG"]]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        if not out.exists():
            raise SystemExit(f"Mermaid could not render a page: {result.stderr[-600:]}")
        return svg_size(out.read_text(encoding="utf-8"))


# --------------------------------------------------------------------------- page composition
def page_svg(page: Page, diagram_svg: str) -> str:
    """An exact letter-size page: the diagram scaled into the margins, with a footer."""
    pw, ph = PAGE_SIZE[page.orientation]
    aw, ah = printable(page.orientation)
    vb = VIEWBOX.search(diagram_svg)
    vx, vy, w, h = (float(vb.group(i)) for i in range(1, 5))
    s = min(aw / w, ah / h, MAX_SCALE)
    dw, dh = w * s, h * s
    x, y = (pw - dw) / 2, MARGIN + (ah - dh) / 2
    body = re.sub(r"<\?xml[^>]*\?>", "", diagram_svg)
    body = re.sub(r"<\?plantuml[^>]*\?>", "", body)
    body = re.sub(r"<svg\b[^>]*>", "", body, count=1)
    body = re.sub(r"</svg>\s*$", "", body.strip())
    footer_y = ph - MARGIN + 6
    left = html.escape(f"Pizza Co · Class diagrams · {page.service_title} · {page.heading}")
    right = f"Page {page.number} of {page.total}"
    font = 'font-family="Helvetica, Arial, sans-serif" font-size="9" fill="#5B6475"'
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'width="{pw / 96:g}in" height="{ph / 96:g}in" viewBox="0 0 {pw} {ph}">\n'
        f'<rect width="{pw}" height="{ph}" fill="#FFFFFF"/>\n'
        f'<svg x="{x:.2f}" y="{y:.2f}" width="{dw:.2f}" height="{dh:.2f}" viewBox="{vx:g} {vy:g} {w:g} {h:g}" '
        f'preserveAspectRatio="xMidYMid meet">{body}</svg>\n'
        f'<line x1="{MARGIN}" y1="{footer_y - 12}" x2="{pw - MARGIN}" y2="{footer_y - 12}" '
        'stroke="#D9DEE8" stroke-width="0.75"/>\n'
        f'<text x="{MARGIN}" y="{footer_y}" {font}>{left}</text>\n'
        f'<text x="{pw - MARGIN}" y="{footer_y}" text-anchor="end" {font}>{right}</text>\n'
        "</svg>\n")


PDF_CSS = """
@page portrait { size: 8.5in 11in; margin: 0 }
@page landscape { size: 11in 8.5in; margin: 0 }
html, body { margin: 0; padding: 0 }
body { font: 11px/1.45 -apple-system, Helvetica, Arial, sans-serif; color: #1d2433 }
a { color: #1f5fbf; text-decoration: none }
.sheet { position: relative; overflow: hidden; break-after: page }
.sheet:last-child { break-after: auto }
.sheet.portrait { page: portrait; width: 8.5in; height: 11in }
.sheet.landscape { page: landscape; width: 11in; height: 8.5in }
.sheet > img { display: block; width: 100%; height: 100% }
.back { position: absolute; top: 0.2in; right: 0.5in; font-size: 10px }
"""


def write_and_print(html_path: Path, body: str, pdf_path: Path) -> None:
    html_path.write_text("<!doctype html><html lang=en><head><meta charset=utf-8><title>Class diagrams</title>"
                         f"</head><body>{body}</body></html>", encoding="utf-8")
    try:
        print_pdf(html_path, pdf_path)
    finally:
        html_path.unlink(missing_ok=True)


def service_pdf(pages: list[Page], folder: Path, pdf_path: Path) -> None:
    sheets = "".join(f'<div class="sheet {p.orientation}"><img src="{p.stem}.svg"></div>' for p in pages)
    write_and_print(folder / ".print.html", f"<style>{PDF_CSS}</style>{sheets}", pdf_path)


def combined_pdf(services: list[tuple[str, str, list[JType], list[Page]]], pdf_path: Path) -> None:
    now = datetime.now().strftime("%d %b %Y")
    css = PDF_CSS + """
.contents { padding: 0.5in 0.5in }
.contents h1 { font-size: 26px; margin: 0 0 4px } .sub { color: #5b6475 }
table.nav { border-collapse: collapse; width: 100%; margin-top: 18px }
table.nav th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .04em; color: #5b6475;
  border-bottom: 2px solid #1d2433; padding: 5px }
table.nav td { border-bottom: 1px solid #e3e7ef; padding: 6px 5px; vertical-align: top }
table.nav td.svc a { font-size: 13px; font-weight: 600 }
.pages { columns: 2; column-gap: 14px; font-size: 10px }
.pages a { display: block; margin: 0 0 1px; break-inside: avoid }
.legend { margin-top: 16px; color: #5b6475; font-size: 10px } .legend code { color: #1d2433 }
.legend td { padding: 2px 10px 2px 0; vertical-align: top }
"""
    rows, sheets = [], []
    for directory, title, types, pages in services:
        kinds = [t.kind for t in types]
        page_links = "".join(f'<a href="#{p.stem}">{p.number}. {html.escape(p.heading)}</a>' for p in pages)
        rows.append(
            f'<tr><td class="svc"><a href="#{pages[0].stem}">{html.escape(title)}</a><br>'
            f'<span class="sub"><code>{directory}/</code></span></td>'
            f"<td>{len(types)}</td><td>{kinds.count('class') + kinds.count('abstract')}</td>"
            f"<td>{kinds.count('interface')}</td><td>{kinds.count('record')}</td><td>{kinds.count('enum')}</td>"
            f'<td class="pages">{page_links}</td></tr>')
        for p in pages:
            sheets.append(f'<div class="sheet {p.orientation}" id="{p.stem}">'
                          f'<img src="{directory}/{p.stem}.svg"><a class="back" href="#contents">↑ Contents</a></div>')
    legend = (
        "<div class=legend><b>Reading the diagrams</b><table>"
        "<tr><td><code>A &lt;|-- B</code></td><td>B extends A</td>"
        "<td><code>A &lt;|.. B</code></td><td>B implements interface A</td></tr>"
        "<tr><td><code>A --&gt; B</code></td><td>A holds a field of type B (<code>*</code>: a collection)</td>"
        "<td><code>A ..&gt; B</code></td><td>a method of A takes or returns class or interface B</td></tr>"
        "<tr><td><code>A +-- B</code></td><td>B is nested in A, shown as <code>A.B</code></td>"
        "<td>grey box</td><td>a type from another package, shown so a connector has both ends</td></tr></table>"
        "Each service starts with an overview of every top-level type (names only; types nested in a holder "
        "such as <code>KafkaEvents</code> are folded into it), followed by one page per package with fields and "
        "non-private methods, split into parts where a package does not fit one sheet. Constructors and private "
        "helpers are left out, and very long parameter lists show types only.</div>")
    contents = (
        '<div class="sheet portrait" id="contents"><div class="contents"><h1>Class Diagrams</h1>'
        f'<div class="sub">Pizza Co backend microservices · generated {now}</div>'
        '<table class="nav"><thead><tr><th>Microservice</th><th>Types</th><th>Classes</th><th>Interfaces</th>'
        "<th>Records</th><th>Enums</th><th>Pages</th></tr></thead><tbody>" + "".join(rows) + "</tbody></table>"
        + legend + "</div></div>")
    write_and_print(pdf_path.parent / ".print.html", f"<style>{css}</style>{contents}{''.join(sheets)}", pdf_path)


# --------------------------------------------------------------------------- layout
def layout_pages(service: str, title: str, types: list[JType], rel: Relations) -> list[Page]:
    by_name = {t.name: t for t in types}
    base = sorted({t.package for t in types}, key=len)[0]
    order = {t.name: n for n, t in enumerate(types)}
    by_pkg: dict[str, list[JType]] = {}
    for t in types:
        by_pkg.setdefault(t.package, []).append(t)

    def make_detail(focus: list[JType]) -> Page:
        short = short_package(focus[0].package, base)
        return detail_page(service, title, focus, by_name, rel, f"package {short}", re.sub(r"\W", "_", short))

    round_pages = [overview_page(service, title, types, rel)] + [make_detail(by_pkg[p]) for p in sorted(by_pkg)]
    accepted: list[Page] = []
    while round_pages:
        candidates = {f"c{i}_{d}": (p, d) for i, p in enumerate(round_pages) for d in ("TB", "LR")}
        svgs = render_svgs({k: to_puml(p, d, None) for k, (p, d) in candidates.items()})
        next_round = []
        for i, page in enumerate(round_pages):
            best = max(((d, *fit(*svg_size(svgs[f"c{i}_{d}"]))) for d in ("TB", "LR")), key=lambda b: b[2])
            page.direction, page.orientation, page.scale = best
            minimum = MIN_OVERVIEW_SCALE if page.kind == "overview" else MIN_DETAIL_SCALE
            if page.kind == "overview" or page.scale >= minimum or len(page.focus) == 1:
                accepted.append(page)
            else:
                next_round += [make_detail(part) for part in split(page.focus)]
        round_pages = next_round

    details = sorted((p for p in accepted if p.kind == "detail"),
                     key=lambda p: (p.focus[0].package, order[p.focus[0].name]))
    details = merge_neighbours(details, make_detail)
    name_pages(details, base)
    pages = [p for p in accepted if p.kind == "overview"] + details
    for n, p in enumerate(pages, 1):
        p.number, p.total = n, len(pages)
    return pages


def merge_neighbours(details: list[Page], make_detail) -> list[Page]:
    """Join neighbouring pages (small packages, short parts) while the result still prints comfortably."""
    offset, quiet_passes = 0, 0
    while quiet_passes < 2 and len(details) > 1:
        pairs = list(range(offset, len(details) - 1, 2))
        merged = {i: make_detail(details[i].focus + details[i + 1].focus) for i in pairs}
        svgs = render_svgs({f"m{i}_{d}": to_puml(m, d, None) for i, m in merged.items() for d in ("TB", "LR")})
        result, i, changed = [], 0, False
        while i < len(details):
            m = merged.get(i)
            if m is not None:
                best = max(((d, *fit(*svg_size(svgs[f"m{i}_{d}"]))) for d in ("TB", "LR")), key=lambda b: b[2])
                # Join when the result still prints comfortably, or no smaller than the denser of the two
                # already does (a one-class page folded into a full one costs nothing in legibility).
                floor = max(MIN_DETAIL_SCALE, min(MIN_MERGED_SCALE, 0.97 * min(details[i].scale, details[i + 1].scale)))
                if best[2] >= floor:
                    m.direction, m.orientation, m.scale = best
                    result.append(m)
                    i += 2
                    changed = True
                    continue
            result.append(details[i])
            i += 1
        details = result
        quiet_passes = 0 if changed else quiet_passes + 1
        offset = 1 - offset
    return details


def name_pages(details: list[Page], base: str) -> None:
    """Headings and file slugs from the packages each page covers, with part numbers where split."""
    pages_of: dict[str, list[Page]] = {}
    for p in details:
        for pkg in dict.fromkeys(t.package for t in p.focus):
            pages_of.setdefault(pkg, []).append(p)
    for p in details:
        heads, slugs = [], []
        for pkg in dict.fromkeys(t.package for t in p.focus):
            short = short_package(pkg, base)
            group = pages_of[pkg]
            part = f" (part {group.index(p) + 1} of {len(group)})" if len(group) > 1 else ""
            heads.append(short + part)
            slugs.append(re.sub(r"\W", "_", short) + (f"_{group.index(p) + 1}" if part else ""))
        p.heading = ("packages " if len(heads) > 1 else "package ") + " + ".join(heads)
        p.slug = "_".join(slugs)


# --------------------------------------------------------------------------- main
def main() -> None:
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    combined = []
    for directory, title in SERVICES:
        types = parse_service(directory)
        rel = relations(types)
        base = sorted({t.package for t in types}, key=len)[0]
        pages = layout_pages(directory, title, types, rel)

        folder = OUT / directory
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob(f"{directory}_class_diagram*"):
            old.unlink()

        puml_text = {p.stem: to_puml(p, p.direction, p.orientation) for p in pages}
        for p in pages:
            (folder / f"{p.stem}.puml").write_text(puml_text[p.stem], encoding="utf-8")
            direction, sizes = p.direction, {}
            for d in ("TB", "LR"):
                size = mermaid_size(to_mmd(p, base, d))
                if size:
                    sizes[d] = fit(*size)
            if sizes:
                direction = max(sizes, key=lambda d: sizes[d][1])
                p.mermaid_scale = sizes[direction][1]
            (folder / f"{p.stem}.mmd").write_text(to_mmd(p, base, direction), encoding="utf-8")

        svgs = render_svgs(puml_text)
        for p in pages:
            (folder / f"{p.stem}.svg").write_text(page_svg(p, svgs[p.stem]), encoding="utf-8")
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda p: screenshot_png(folder / f"{p.stem}.svg", folder / f"{p.stem}.png",
                                                   p.orientation), pages))
        service_pdf(pages, folder, folder / f"{directory}_class_diagram.pdf")
        combined.append((directory, title, types, pages))

        print(f"{directory}: {len(pages)} letter pages")
        for p in pages:
            mermaid = f", Mermaid {p.mermaid_scale:.2f}" if p.mermaid_scale else ""
            print(f"   p{p.number:02d} {p.heading:40s} {p.orientation:9s} {p.direction}  prints at {p.scale:.2f}{mermaid}")

    small = [(d, p) for d, _, _, ps in combined for p in ps
             if p.scale < (MIN_OVERVIEW_SCALE if p.kind == "overview" else MIN_DETAIL_SCALE)]
    for d, p in small:
        print(f"WARNING: {d} page {p.number} ({p.heading}) prints at {p.scale:.2f}, below the legibility target")
    combined_pdf(combined, OUT / "pizza_co_class_diagrams.pdf")
    print(f"Combined PDF: {OUT / 'pizza_co_class_diagrams.pdf'}")


if __name__ == "__main__":
    main()
