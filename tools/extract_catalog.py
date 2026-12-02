"""Extract the bloodyAD command surface from source into a JSON catalog.

Reads the real cli_modules/*.py with ast (no import, so no badldap needed) and
emits gui/src/data/commands.json: one entry per command with its params, types,
defaults, choices and docstrings. Re-run after upstream changes.

Usage: python -I tools/extract_catalog.py
"""
import ast, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / "bloodyAD" / "bloodyAD"
OUT = ROOT / "gui" / "src" / "data" / "commands.json"

FAMILIES = ["get", "add", "set", "remove"]


def annotation_kind(ann):
    """Classify an annotation node into the form widget it needs."""
    if ann is None:
        return "text"
    src = ast.unparse(ann)
    if src == "bool":
        return "bool"
    if src == "int":
        return "int"
    if src == "list":
        return "list"
    if src.startswith("Literal["):
        return "literal"
    return "text"


def literal_choices(ann):
    if not ann or not ast.unparse(ann).startswith("Literal["):
        return None
    node = ann.slice if hasattr(ann, "slice") else ann
    elts = getattr(node, "elts", [])
    out = []
    for e in elts:
        try:
            out.append(ast.literal_eval(e))
        except Exception:
            out.append(ast.unparse(e).strip("'\""))
    return out


def parse_params(fn):
    params = []
    args = fn.args
    defaults = args.defaults
    # positional (may carry defaults) + kwonly
    pos = args.args
    first_default = len(pos) - len(defaults) if defaults else len(pos)
    for i, a in enumerate(pos):
        if a.arg == "conn":
            continue
        default = defaults[i - first_default] if i >= first_default else None
        params.append(
            {
                "name": a.arg,
                "kind": annotation_kind(a.annotation),
                "choices": literal_choices(a.annotation),
                "default": ast.literal_eval(default) if default is not None else None,
                "required": default is None,
                "type_src": ast.unparse(a.annotation) if a.annotation else "str",
            }
        )
    for a, d in zip(args.kwonlyargs, args.kw_defaults):
        if a.arg == "conn":
            continue
        params.append(
            {
                "name": a.arg,
                "kind": annotation_kind(a.annotation),
                "choices": literal_choices(a.annotation),
                "default": ast.literal_eval(d) if d is not None else None,
                "required": d is None,
                "type_src": ast.unparse(a.annotation) if a.annotation else "str",
            }
        )
    return params


def parse_doc(doc):
    if not doc:
        return "", {}
    lines = doc.strip("\n").splitlines()
    summary = lines[0].strip()
    params = {}
    for line in lines:
        s = line.strip()
        if s.startswith(":param "):
            name, _, rest = s[len(":param "):].partition(":")
            params[name.strip()] = rest.strip()
    return summary, params


def family_of(modname):
    mapping = {
        "get": ("get", "Read the directory", "Enumeration and queries: pull objects, search, memberships, trusts, DNS, and what your identity can write."),
        "add": ("add", "Grant and create", "Add rights, members, records and principals: genericAll, dcsync, rbcd, shadow credentials, users, computers, DNS."),
        "set": ("set", "Change a value", "Set attributes, owners and passwords, and restore deleted objects. Most operations here are destructive."),
        "remove": ("remove", "Revoke and delete", "Remove rights, members, records, key credentials and objects."),
    }
    return mapping[modname]


def main():
    commands = []
    for mod in FAMILIES:
        path = SRC / "cli_modules" / f"{mod}.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in tree.body:
            if not isinstance(node, (ast.AsyncFunctionDef, ast.FunctionDef)):
                continue
            if node.name.startswith("_"):
                continue
            summary, pdoc = parse_doc(ast.get_docstring(node))
            params = parse_params(node)
            for p in params:
                p["doc"] = pdoc.get(p["name"], "")
            # destructive = touches directory state or emits secrets
            destructive = mod in ("remove",) or mod in ("add", "set")
            fid, ftitle, fdesc = family_of(mod)
            commands.append(
                {
                    "id": f"{mod}.{node.name}",
                    "family": fid,
                    "familyTitle": ftitle,
                    "familyDesc": fdesc,
                    "name": node.name,
                    "summary": summary,
                    "params": params,
                    "destructive": destructive,
                }
            )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(commands, indent=1), encoding="utf-8")
    print(f"wrote {len(commands)} commands to {OUT}")


if __name__ == "__main__":
    main()
