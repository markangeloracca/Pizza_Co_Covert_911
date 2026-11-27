"""
Reads a service's Java source into a small model of its types (classes, interfaces, records, enums,
with fields and non-private methods) and the relationships between them. Used by
gen_class_diagrams.py; it has no dependencies beyond the standard library.

The parser is deliberately simple: comments, strings and annotations are stripped, then braces are
matched to find type bodies and member declarations. It handles the code style used in this repo
(including records, nested types, anonymous-class field initialisers and text blocks).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

COLLECTIONS = {"List", "Set", "Map", "Collection", "Deque", "Queue", "Iterable", "Optional", "Stream",
               "ArrayList", "LinkedHashSet", "HashMap", "ConcurrentHashMap", "CopyOnWriteArrayList", "ArrayDeque"}
MODIFIERS = {"public", "private", "protected", "static", "final", "abstract", "synchronized", "default",
             "transient", "volatile", "native", "strictfp", "sealed", "non-sealed"}


# --------------------------------------------------------------------------- model
@dataclass
class Member:
    kind: str            # field | method | constant
    name: str
    type: str = ""       # field type or method return type
    params: list[tuple[str, str]] = field(default_factory=list)
    visibility: str = "~"
    static: bool = False
    abstract: bool = False


@dataclass
class JType:
    name: str            # display name, Outer.Inner for nested
    simple: str
    kind: str            # class | interface | enum | record | abstract
    package: str
    outer: str | None = None
    extends: list[str] = field(default_factory=list)
    implements: list[str] = field(default_factory=list)
    members: list[Member] = field(default_factory=list)

    @property
    def id(self) -> str:
        return self.name.replace(".", "_")


# --------------------------------------------------------------------------- parsing
def strip_noise(src: str) -> str:
    """Remove comments, text blocks, string and char literals (keeping the quotes empty)."""
    out, i, n = [], 0, len(src)
    while i < n:
        if src.startswith('"""', i):
            j = src.find('"""', i + 3)
            out.append('""')
            i = n if j < 0 else j + 3
        elif src.startswith("//", i):
            j = src.find("\n", i)
            i = n if j < 0 else j
        elif src.startswith("/*", i):
            j = src.find("*/", i + 2)
            i = n if j < 0 else j + 2
        elif src[i] in "\"'":
            q, j = src[i], i + 1
            while j < n and src[j] != q:
                j += 2 if src[j] == "\\" else 1
            out.append(q + q)
            i = j + 1
        else:
            out.append(src[i])
            i += 1
    return "".join(out)


def strip_annotations(src: str) -> str:
    out, i, n = [], 0, len(src)
    while i < n:
        if src[i] == "@" and i + 1 < n and (src[i + 1].isalpha()) and not src.startswith("@interface", i):
            j = i + 1
            while j < n and (src[j].isalnum() or src[j] in "._"):
                j += 1
            k = j
            while k < n and src[k] in " \t\r\n":
                k += 1
            if k < n and src[k] == "(":
                depth = 0
                while k < n:
                    if src[k] == "(":
                        depth += 1
                    elif src[k] == ")":
                        depth -= 1
                        if depth == 0:
                            k += 1
                            break
                    k += 1
                j = k
            i = j
        else:
            out.append(src[i])
            i += 1
    return "".join(out)


def split_top(text: str, sep: str = ",") -> list[str]:
    """Split on sep outside (), <>, [], {}."""
    parts, depth, cur = [], 0, []
    for ch in text:
        if ch in "(<[{":
            depth += 1
        elif ch in ")>]}":
            depth -= 1
        if ch == sep and depth == 0:
            parts.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
    if "".join(cur).strip():
        parts.append("".join(cur).strip())
    return parts


def match_close(text: str, start: int, open_ch: str = "{", close_ch: str = "}") -> int:
    depth = 0
    for i in range(start, len(text)):
        if text[i] == open_ch:
            depth += 1
        elif text[i] == close_ch:
            depth -= 1
            if depth == 0:
                return i
    return len(text) - 1


TYPE_HEADER = re.compile(
    r"^(?P<mods>(?:\w+\s+)*?)(?P<kind>class|interface|enum|record)\s+(?P<name>\w+)\s*(?P<generics><[^{(]*?>)?\s*"
    r"(?P<components>\([^{]*\))?\s*(?:extends\s+(?P<extends>[^{]+?))?\s*(?:implements\s+(?P<implements>[^{]+?))?\s*"
    r"(?:permits\s+[^{]+)?$", re.S)


def clean_type(t: str) -> str:
    t = re.sub(r"\s+", " ", t.strip())
    t = re.sub(r"\s*([<>,])\s*", r"\1", t).replace(",", ", ")
    return t


def visibility(mods: set[str], in_interface: bool) -> str:
    if "public" in mods or in_interface:
        return "+"
    if "private" in mods:
        return "-"
    if "protected" in mods:
        return "#"
    return "~"


def parse_params(text: str) -> list[tuple[str, str]]:
    params = []
    for p in split_top(text):
        words = [w for w in p.replace("...", "[] ").split() if w not in MODIFIERS]
        if len(words) >= 2:
            params.append((clean_type(" ".join(words[:-1])), words[-1]))
    return params


def parse_body(body: str, owner: JType, package: str, types: list[JType]) -> None:
    in_interface = owner.kind == "interface"
    i, n = 0, len(body)
    if owner.kind == "enum":
        # constants run to the first top-level ';' (or the end)
        depth, j = 0, 0
        while j < n:
            c = body[j]
            if c in "({":
                depth += 1
            elif c in ")}":
                depth -= 1
            elif c == ";" and depth == 0:
                break
            j += 1
        for const in split_top(body[:j]):
            m = re.match(r"(\w+)", const)
            if m:
                owner.members.append(Member("constant", m.group(1), visibility="+", static=True))
        i = j + 1
    start = i
    while i < n:
        c = body[i]
        if c == ";":
            decl = body[start:i].strip()
            if decl:
                parse_declaration(decl, owner, in_interface)
            i += 1
            start = i
        elif c == "{":
            header = body[start:i].strip()
            end = match_close(body, i)
            words = header.split()
            if TYPE_HEADER.match(header) and not re.search(r"=|\bnew\b", header):
                parse_type(header, body[i + 1:end], package, types, outer=owner)
                i = end + 1
                start = i
            elif _top_level_equals(header):
                # field initialised with an anonymous class, lambda or array: runs to its ';'
                j = end + 1
                while j < n and body[j] != ";":
                    if body[j] == "{":
                        j = match_close(body, j)
                    j += 1
                parse_declaration(body[start:j].strip(), owner, in_interface)
                i = j + 1
                start = i
            else:
                if header and "(" in header:
                    parse_declaration(header, owner, in_interface, has_body=True)
                i = end + 1
                start = i
            del words
        else:
            i += 1


def _top_level_equals(text: str) -> bool:
    depth = 0
    for ch in text:
        if ch in "(<[":
            depth += 1
        elif ch in ")>]":
            depth -= 1
        elif ch == "=" and depth == 0:
            return True
    return False


def parse_declaration(decl: str, owner: JType, in_interface: bool, has_body: bool = False) -> None:
    decl = re.sub(r"\s+", " ", decl).strip()
    if not decl or decl.startswith(("static {", "{")) or decl == "static":
        return
    if _top_level_equals(decl):
        decl = decl[: _eq_index(decl)].strip()
        is_field = True
    else:
        is_field = "(" not in decl
    # pull modifiers
    words = decl.split(" ")
    mods = set()
    while words and words[0] in MODIFIERS:
        mods.add(words.pop(0))
    rest = " ".join(words)
    if is_field:
        parts = rest.rsplit(" ", 1)
        if len(parts) != 2:
            return
        ftype, name = parts
        if not re.match(r"^\w+$", name):
            return
        is_static = "static" in mods or (in_interface and True)
        owner.members.append(Member("field", name, clean_type(ftype), visibility=visibility(mods, in_interface),
                                    static=is_static))
        return
    m = re.match(r"^(?:<[^()]*?>\s*)?(?P<ret>.*?)\s*\b(?P<name>\w+)\s*\((?P<params>.*)\)\s*(?:throws .*)?$", rest)
    if not m:
        return
    ret, name = m.group("ret").strip(), m.group("name")
    params_text = m.group("params")
    # the parameter list ends at the matching ')' of the first '('
    open_idx = rest.index("(")
    close_idx = match_close(rest, open_idx, "(", ")")
    params_text = rest[open_idx + 1:close_idx]
    if not ret or name == owner.simple:   # constructor
        return
    vis = visibility(mods, in_interface)
    if vis == "-":
        return
    abstract = "abstract" in mods or (in_interface and not has_body and "default" not in mods and "static" not in mods)
    owner.members.append(Member("method", name, clean_type(ret), parse_params(params_text), vis,
                                static="static" in mods, abstract=abstract))


def _eq_index(text: str) -> int:
    depth = 0
    for i, ch in enumerate(text):
        if ch in "(<[":
            depth += 1
        elif ch in ")>]":
            depth -= 1
        elif ch == "=" and depth == 0:
            return i
    return len(text)


def parse_type(header: str, body: str, package: str, types: list[JType], outer: JType | None = None) -> None:
    m = TYPE_HEADER.match(re.sub(r"\s+", " ", header).strip())
    if not m:
        return
    mods = set(m.group("mods").split())
    kind = m.group("kind")
    if kind == "class" and "abstract" in mods:
        kind = "abstract"
    simple = m.group("name")
    name = f"{outer.name}.{simple}" if outer else simple
    t = JType(name, simple, kind, package, outer.name if outer else None)
    ext = m.group("extends")
    impl = m.group("implements")
    if ext:
        target = t.implements if kind == "interface" else t.extends
        target += [clean_type(x) for x in split_top(ext)]
    if impl:
        t.implements += [clean_type(x) for x in split_top(impl)]
    if kind == "record" and m.group("components"):
        for ptype, pname in parse_params(m.group("components")[1:-1]):
            t.members.append(Member("field", pname, ptype, visibility="-"))
    types.append(t)
    parse_body(body, t, package, types)


def parse_file(path: Path, types: list[JType]) -> None:
    src = strip_annotations(strip_noise(path.read_text(encoding="utf-8")))
    pm = re.search(r"\bpackage\s+([\w.]+)\s*;", src)
    package = pm.group(1) if pm else ""
    src = re.sub(r"^\s*(package|import)\s+[^;]+;", "", src, flags=re.M)
    i = 0
    while True:
        brace = src.find("{", i)
        if brace < 0:
            break
        header = src[i:brace].strip()
        end = match_close(src, brace)
        parse_type(header, src[brace + 1:end], package, types)
        i = end + 1


def parse_service(directory: str) -> list[JType]:
    types: list[JType] = []
    for path in sorted((ROOT / directory / "src/main/java").rglob("*.java")):
        parse_file(path, types)
    return types


# --------------------------------------------------------------------------- relationships
def base_names(type_text: str) -> list[str]:
    """Every identifier in a type expression, outermost first (Map<String, List<Incident>> -> Map, String, List, Incident)."""
    return re.findall(r"[A-Za-z_][\w.]*", type_text)


@dataclass
class Relations:
    inherits: list[tuple[str, str]] = field(default_factory=list)      # (child, parent)
    realizes: list[tuple[str, str]] = field(default_factory=list)      # (impl, interface)
    associations: list[tuple[str, str, bool]] = field(default_factory=list)  # (owner, target, many)
    nests: list[tuple[str, str]] = field(default_factory=list)         # (outer, inner)
    uses: list[tuple[str, str]] = field(default_factory=list)          # (user, used)


def resolve(name: str, owner: JType, by_name: dict[str, JType], by_simple: dict[str, list[JType]]) -> JType | None:
    if name in by_name:
        return by_name[name]
    last = name.split(".")[-1]
    candidates = by_simple.get(last, [])
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]
    for c in candidates:   # prefer a sibling nested type, then one in the same package
        if c.outer and c.outer == (owner.outer or owner.name):
            return c
    for c in candidates:
        if c.package == owner.package:
            return c
    return candidates[0]


def relations(types: list[JType]) -> Relations:
    by_name = {t.name: t for t in types}
    by_simple: dict[str, list[JType]] = {}
    for t in types:
        by_simple.setdefault(t.simple, []).append(t)
    rel = Relations()
    for t in types:
        if t.outer:
            rel.nests.append((t.outer, t.name))
        for e in t.extends:
            target = resolve(re.sub(r"<.*", "", e), t, by_name, by_simple)
            if target:
                rel.inherits.append((t.name, target.name))
        for i in t.implements:
            target = resolve(re.sub(r"<.*", "", i), t, by_name, by_simple)
            if target:
                (rel.inherits if target.kind != "interface" else rel.realizes).append((t.name, target.name))
        linked: set[str] = set()
        for m in t.members:
            if m.kind != "field":
                continue
            names = base_names(m.type)
            many = bool(names) and names[0] in COLLECTIONS and names[0] != "Optional" or m.type.endswith("[]")
            for n in names:
                target = resolve(n, t, by_name, by_simple)
                if target and target.name != t.name and target.name not in linked:
                    if target.outer == t.name:      # a nested type used in its own holder: nesting says it
                        continue
                    linked.add(target.name)
                    rel.associations.append((t.name, target.name, many))
        used: set[str] = set()
        for m in t.members:
            if m.kind != "method":
                continue
            for text in [m.type] + [p[0] for p in m.params]:
                for n in base_names(text):
                    target = resolve(n, t, by_name, by_simple)
                    # Records and enums are data passed around everywhere; drawing every such use buries the
                    # structure, so "uses" is kept for behaviour types only (services, exceptions, interfaces).
                    if (target and target.kind in ("class", "abstract", "interface")
                            and target.name != t.name and target.name not in linked and target.name not in used
                            and target.outer != t.name and t.outer != target.name):
                        used.add(target.name)
                        rel.uses.append((t.name, target.name))
    parents = {(a, b) for a, b in rel.inherits + rel.realizes}
    rel.uses = [(a, b) for a, b in rel.uses if (a, b) not in parents]
    rel.associations = [(a, b, m) for a, b, m in rel.associations if (a, b) not in parents]
    return rel


