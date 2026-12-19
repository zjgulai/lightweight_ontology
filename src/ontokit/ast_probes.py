"""Read-only AST, JSON Pointer, Markdown table, and bypass-ratchet probes.

Checker-side module ONLY (100% Python stdlib, zero ontokit.* imports).
Never executes target repository code; all source inspection uses ast.parse / text scans.
"""
from __future__ import annotations

import ast
import fnmatch
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

_ALWAYS_SKIP_DIRS = frozenset(
    {
        ".git",
        ".venv",
        "venv",
        "__pycache__",
        "node_modules",
        ".pytest_cache",
        ".mypy_cache",
        ".ruff_cache",
        ".stitch",
        ".claude",
        "runtime_data",
    }
)
_BINARY_SKIP_SUFFIXES = (".duckdb", ".duckdb.wal")

_DICT_KEY_EXPR_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)(.*)$")
_BRACKET_SEGMENT_RE = re.compile(r"\[([^\]]+)\]")
_JSON_SEG_FILTER_RE = re.compile(r"^([^\[]+)\[([A-Za-z0-9_@.-]+)=([^\]]+)\]$")


@dataclass(frozen=True)
class ProbeResult:
    found: bool
    line: int | None = None
    value: Any = None
    detail: str = ""


@dataclass(frozen=True)
class BypassScanResult:
    bypass_id: str
    actual_count: int
    max_allowed: int
    locations: tuple[str, ...] = field(default_factory=tuple)

    @property
    def breached(self) -> bool:
        return self.actual_count > self.max_allowed

    @property
    def can_tighten(self) -> bool:
        return self.actual_count < self.max_allowed


def is_real_number(val: Any) -> bool:
    """Return True for int/float while explicitly rejecting Python bool."""
    return isinstance(val, (int, float)) and not isinstance(val, bool)


def _safe_ast_literal(node: ast.AST) -> tuple[bool, Any]:
    """Safely convert a literal AST node to Python data without eval/exec."""
    if isinstance(node, ast.Constant):
        return True, node.value
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        ok, operand = _safe_ast_literal(node.operand)
        if ok and is_real_number(operand):
            return True, (+operand if isinstance(node.op, ast.UAdd) else -operand)
        return False, None
    if isinstance(node, (ast.List, ast.Tuple, ast.Set)):
        out = []
        for elt in node.elts:
            ok, val = _safe_ast_literal(elt)
            if not ok:
                return False, None
            out.append(val)
        return True, (tuple(out) if isinstance(node, ast.Tuple) else out)
    if isinstance(node, ast.Dict):
        out_dict: dict[Any, Any] = {}
        for k_node, v_node in zip(node.keys, node.values):
            if k_node is None:
                return False, None
            ok_k, kv = _safe_ast_literal(k_node)
            ok_v, vv = _safe_ast_literal(v_node)
            if not (ok_k and ok_v):
                return False, None
            out_dict[kv] = vv
        return True, out_dict
    return False, None


def strip_trailing_commas_json(text: str) -> str:
    """Remove trailing commas before '}' or ']' outside JSON string literals."""
    out: list[str] = []
    in_str = False
    escaped = False
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if in_str:
            out.append(ch)
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_str = False
            i += 1
            continue
        if ch == '"':
            in_str = True
            out.append(ch)
            i += 1
            continue
        if ch == ",":
            j = i + 1
            while j < n and text[j] in " \t\r\n":
                j += 1
            if j < n and text[j] in "}]":
                i += 1
                continue
        out.append(ch)
        i += 1
    return "".join(out)


def load_tolerant_json(file_path: Path) -> Any:
    """Parse standard multi-line JSON and JSON with trailing commas."""
    text = file_path.read_text(encoding="utf-8")
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        cleaned = strip_trailing_commas_json(text)
        return json.loads(cleaned)


def _find_top_level_assignment(tree: ast.Module, target_name: str) -> tuple[ast.AST | None, int | None]:
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == target_name:
            return node.value, getattr(node, "lineno", None)
        if isinstance(node, ast.Assign):
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and tgt.id == target_name:
                    return node.value, getattr(node, "lineno", None)
    return None, None


def _unquote(token: str) -> str:
    s = token.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in {"'", '"'}:
        return s[1:-1]
    return s


def _resolve_ast_container(node: ast.AST, segments: list[str]) -> tuple[bool, int | None, Any, str]:
    cur = node
    cur_line = getattr(node, "lineno", None)
    for seg in segments:
        seg = seg.strip()
        # Filter match on list-of-dicts: e.g. key=ceo_roas_green_min or id=foo
        if "=" in seg and not (seg.startswith(("'", '"')) and seg.endswith(("'", '"'))):
            field_name, field_val = seg.split("=", 1)
            field_name = _unquote(field_name)
            field_val = _unquote(field_val)
            if not isinstance(cur, (ast.List, ast.Tuple)):
                return False, None, None, f"expected list/tuple for selector [{seg}]"
            matched = None
            matched_line = None
            for elt in cur.elts:
                if isinstance(elt, ast.Dict):
                    for kn, vn in zip(elt.keys, elt.values):
                        if kn is None:
                            continue
                        ok_k, kv = _safe_ast_literal(kn)
                        ok_v, vv = _safe_ast_literal(vn)
                        if ok_k and ok_v and kv == field_name and str(vv) == field_val:
                            matched = elt
                            matched_line = getattr(kn, "lineno", getattr(elt, "lineno", cur_line))
                            break
                if matched is not None:
                    break
            if matched is None:
                return False, None, None, f"no dict element with {field_name}={field_val!r}"
            cur = matched
            cur_line = matched_line
            continue

        key_str = _unquote(seg)
        if isinstance(cur, ast.Dict):
            found_val = None
            found_line = None
            for kn, vn in zip(cur.keys, cur.values):
                if kn is None:
                    continue
                ok_k, kv = _safe_ast_literal(kn)
                if ok_k and str(kv) == key_str:
                    found_val = vn
                    found_line = getattr(kn, "lineno", cur_line)
                    break
            if found_val is None:
                return False, None, None, f"dict key {key_str!r} not found"
            cur = found_val
            cur_line = found_line
        elif isinstance(cur, (ast.List, ast.Tuple)):
            # Also allow shorthand PARAMETER_SCHEMA["ceo_roas_green_min"] -> match "key" or "id"
            matched = None
            matched_line = None
            for elt in cur.elts:
                if isinstance(elt, ast.Dict):
                    for kn, vn in zip(elt.keys, elt.values):
                        if kn is None:
                            continue
                        ok_k, kv = _safe_ast_literal(kn)
                        ok_v, vv = _safe_ast_literal(vn)
                        if ok_k and ok_v and kv in {"key", "id"} and str(vv) == key_str:
                            matched = elt
                            matched_line = getattr(kn, "lineno", getattr(elt, "lineno", cur_line))
                            break
                if matched is not None:
                    break
            if matched is None:
                return False, None, None, f"no list-of-dicts element with key/id={key_str!r}"
            cur = matched
            cur_line = matched_line
        else:
            return False, None, None, f"cannot index {type(cur).__name__} with [{seg}]"

    ok, literal_val = _safe_ast_literal(cur)
    return True, cur_line, (literal_val if ok else None), "ok"


def probe_ast_dict_key(file_path: Path, locator_expr: str) -> ProbeResult:
    """Probe top-level dict keys or list-of-dicts entries in Python AST."""
    if not file_path.is_file():
        return ProbeResult(False, detail=f"file not found: {file_path}")
    m = _DICT_KEY_EXPR_RE.match(locator_expr.strip())
    if not m:
        return ProbeResult(False, detail=f"invalid ast_dict_key locator_expr: {locator_expr!r}")
    var_name, rest = m.group(1), m.group(2).strip()
    segments = _BRACKET_SEGMENT_RE.findall(rest)
    if not segments and rest.startswith("."):
        segments = [part for part in rest.split(".") if part]
    if not segments:
        return ProbeResult(False, detail=f"ast_dict_key requires at least one key segment: {locator_expr!r}")

    try:
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
    except SyntaxError as exc:
        return ProbeResult(False, detail=f"syntax error parsing {file_path}: {exc}")

    val_node, _ = _find_top_level_assignment(tree, var_name)
    if val_node is None:
        return ProbeResult(False, detail=f"top-level symbol '{var_name}' not found in {file_path.name}")

    found, lineno, val, detail = _resolve_ast_container(val_node, segments)
    return ProbeResult(found=found, line=lineno, value=val, detail=detail)


def probe_ast_assign(file_path: Path, locator_expr: str) -> ProbeResult:
    """Probe top-level or Class.attr assignment in Python AST."""
    if not file_path.is_file():
        return ProbeResult(False, detail=f"file not found: {file_path}")
    try:
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
    except SyntaxError as exc:
        return ProbeResult(False, detail=f"syntax error parsing {file_path}: {exc}")

    expr = locator_expr.strip()
    if "." in expr:
        cls_name, attr_name = expr.split(".", 1)
        for node in tree.body:
            if isinstance(node, ast.ClassDef) and node.name == cls_name:
                for sub in node.body:
                    if isinstance(sub, ast.AnnAssign) and isinstance(sub.target, ast.Name) and sub.target.id == attr_name:
                        ok, v = _safe_ast_literal(sub.value) if sub.value is not None else (False, None)
                        return ProbeResult(True, line=sub.lineno, value=(v if ok else None), detail="ok")
                    if isinstance(sub, ast.Assign):
                        for tgt in sub.targets:
                            if isinstance(tgt, ast.Name) and tgt.id == attr_name:
                                ok, v = _safe_ast_literal(sub.value)
                                return ProbeResult(True, line=sub.lineno, value=(v if ok else None), detail="ok")
        return ProbeResult(False, detail=f"class assignment '{expr}' not found in {file_path.name}")

    val_node, lineno = _find_top_level_assignment(tree, expr)
    if val_node is None and lineno is None:
        return ProbeResult(False, detail=f"assignment '{expr}' not found in {file_path.name}")
    ok, v = _safe_ast_literal(val_node) if val_node is not None else (False, None)
    return ProbeResult(True, line=lineno, value=(v if ok else None), detail="ok")


def probe_ast_func(file_path: Path, locator_expr: str) -> ProbeResult:
    """Probe function, async function, class, or Class.method definition in Python AST."""
    if not file_path.is_file():
        return ProbeResult(False, detail=f"file not found: {file_path}")
    try:
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
    except SyntaxError as exc:
        return ProbeResult(False, detail=f"syntax error parsing {file_path}: {exc}")

    expr = locator_expr.strip()
    if "." in expr:
        cls_name, method_name = expr.split(".", 1)
        for node in tree.body:
            if isinstance(node, ast.ClassDef) and node.name == cls_name:
                for sub in node.body:
                    if isinstance(sub, (ast.FunctionDef, ast.AsyncFunctionDef)) and sub.name == method_name:
                        return ProbeResult(True, line=sub.lineno, detail="ok")
        return ProbeResult(False, detail=f"method '{expr}' not found in {file_path.name}")

    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and node.name == expr:
            return ProbeResult(True, line=node.lineno, detail="ok")
    return ProbeResult(False, detail=f"function/class '{expr}' not found in {file_path.name}")


def probe_json_pointer(file_path: Path, locator_expr: str) -> ProbeResult:
    """Probe JSON file using RFC 6901 pointer or array filter /arr[id=foo]."""
    if not file_path.is_file():
        return ProbeResult(False, detail=f"file not found: {file_path}")
    try:
        data = load_tolerant_json(file_path)
    except Exception as exc:
        return ProbeResult(False, detail=f"JSON parse error in {file_path.name}: {exc}")

    pointer = locator_expr.strip()
    if pointer in {"", "/"}:
        return ProbeResult(True, line=1, value=data, detail="ok")
    parts = [p for p in pointer.lstrip("/").split("/") if p != ""]
    cur: Any = data
    for raw_part in parts:
        part = raw_part.replace("~1", "/").replace("~0", "~")
        fm = _JSON_SEG_FILTER_RE.match(part)
        if fm:
            arr_key, f_key, f_val = fm.group(1), fm.group(2), fm.group(3)
            if not isinstance(cur, dict) or arr_key not in cur or not isinstance(cur[arr_key], list):
                return ProbeResult(False, detail=f"array '{arr_key}' not found at '{raw_part}'")
            found_elt = next(
                (elt for elt in cur[arr_key] if isinstance(elt, dict) and str(elt.get(f_key)) == f_val),
                None,
            )
            if found_elt is None:
                return ProbeResult(False, detail=f"no element with {f_key}={f_val!r} in '{arr_key}'")
            cur = found_elt
            continue
        if isinstance(cur, dict):
            if part not in cur:
                return ProbeResult(False, detail=f"key '{part}' not found in JSON object")
            cur = cur[part]
        elif isinstance(cur, list):
            if not part.isdigit():
                return ProbeResult(False, detail=f"expected numeric index for JSON array, got '{part}'")
            idx = int(part)
            if idx < 0 or idx >= len(cur):
                return ProbeResult(False, detail=f"index {idx} out of bounds (len={len(cur)})")
            cur = cur[idx]
        else:
            return ProbeResult(False, detail=f"cannot traverse {type(cur).__name__} with '{part}'")

    return ProbeResult(True, line=None, value=cur, detail="ok")


def probe_markdown_table_row(file_path: Path, locator_expr: str) -> ProbeResult:
    """Find a markdown table row whose first cell equals locator_expr (or C-id)."""
    if not file_path.is_file():
        return ProbeResult(False, detail=f"file not found: {file_path}")
    key = locator_expr.strip()
    if key.startswith("CONFLICTS#"):
        key = key.split("#", 1)[1]
    pat = re.compile(rf"^\|\s*`?{re.escape(key)}`?\s*\|")
    for idx, line in enumerate(file_path.read_text(encoding="utf-8").splitlines(), 1):
        if pat.match(line):
            return ProbeResult(True, line=idx, value=line, detail="ok")
    return ProbeResult(False, detail=f"markdown table row for '{key}' not found in {file_path.name}")


def probe_regex_anchor(file_path: Path, locator_expr: str) -> ProbeResult:
    """Find first line matching regex locator_expr in a text file."""
    if not file_path.is_file():
        return ProbeResult(False, detail=f"file not found: {file_path}")
    try:
        rx = re.compile(locator_expr)
    except re.error as exc:
        return ProbeResult(False, detail=f"invalid regex '{locator_expr}': {exc}")
    for idx, line in enumerate(file_path.read_text(encoding="utf-8").splitlines(), 1):
        if rx.search(line):
            return ProbeResult(True, line=idx, value=line.strip(), detail="ok")
    return ProbeResult(False, detail=f"regex '{locator_expr}' not found in {file_path.name}")


def run_code_binding_probe(repo_root: Path, binding: dict[str, Any]) -> ProbeResult:
    """Dispatch a CodeBinding probe to the matching locator implementation."""
    target = repo_root / binding["path"]
    kind = binding["locator_kind"]
    expr = binding["locator_expr"]
    if kind == "ast_dict_key":
        return probe_ast_dict_key(target, expr)
    if kind == "ast_assign":
        return probe_ast_assign(target, expr)
    if kind == "ast_func":
        return probe_ast_func(target, expr)
    if kind == "json_pointer":
        return probe_json_pointer(target, expr)
    if kind == "markdown_table_row":
        return probe_markdown_table_row(target, expr)
    if kind == "regex_anchor":
        return probe_regex_anchor(target, expr)
    return ProbeResult(False, detail=f"unsupported locator_kind: {kind!r}")


def _glob_to_regex(pat: str) -> re.Pattern[str]:
    """Translate POSIX glob (supporting **/ , /**, *, ?, [...]) into an anchored regex."""
    norm = pat.strip().lstrip("./")
    i = 0
    n = len(norm)
    out: list[str] = ["^"]
    while i < n:
        if norm[i : i + 3] == "**/":
            out.append("(?:.+/)?")
            i += 3
        elif norm[i : i + 3] == "/**":
            out.append("(?:/.*)?")
            i += 3
        elif norm[i : i + 2] == "**":
            out.append(".*")
            i += 2
        elif norm[i] == "*":
            out.append("[^/]*")
            i += 1
        elif norm[i] == "?":
            out.append("[^/]")
            i += 1
        elif norm[i] == "[":
            j = norm.find("]", i + 1)
            if j == -1:
                out.append(re.escape("["))
                i += 1
            else:
                out.append(norm[i : j + 1])
                i = j + 1
        else:
            out.append(re.escape(norm[i]))
            i += 1
    out.append("$")
    return re.compile("".join(out))


def _is_excluded(rel_posix: str, exclude_paths: list[str]) -> bool:
    for ex in exclude_paths:
        norm = ex.strip().lstrip("./")
        if not norm:
            continue
        if norm.endswith("/"):
            if rel_posix.startswith(norm) or f"/{norm}" in f"/{rel_posix}" or rel_posix + "/" == norm:
                return True
        elif "**" in norm:
            dir_prefix = norm.split("**", 1)[0].rstrip("/")
            if dir_prefix and (rel_posix == dir_prefix or rel_posix.startswith(dir_prefix + "/")):
                return True
            if _glob_to_regex(norm).match(rel_posix):
                return True
        elif fnmatch.fnmatch(rel_posix, norm) or rel_posix == norm or rel_posix.startswith(norm + "/"):
            return True
    return False


def iter_bypass_candidate_files(repo_root: Path, file_glob: str, exclude_paths: list[str]) -> list[Path]:
    """Enumerate matching files while pruning heavy directories (.git, .venv, tmp, *.duckdb, etc.)."""
    norm_glob = file_glob.strip().lstrip("./")
    if not any(ch in norm_glob for ch in "*?["):
        candidate = repo_root / norm_glob
        if candidate.is_file() and not candidate.name.endswith(_BINARY_SKIP_SUFFIXES):
            if not _is_excluded(norm_glob, exclude_paths):
                return [candidate]
        return []

    glob_rx = _glob_to_regex(norm_glob)
    matched: list[Path] = []
    root_resolved = repo_root.resolve()
    for dirpath, dirnames, filenames in os.walk(root_resolved):
        cur_dir = Path(dirpath)
        rel_dir = "" if cur_dir == root_resolved else cur_dir.relative_to(root_resolved).as_posix()
        kept_dirs: list[str] = []
        for d in sorted(dirnames):
            if d in _ALWAYS_SKIP_DIRS or d.endswith(".egg-info"):
                continue
            cand_rel = f"{rel_dir}/{d}" if rel_dir else d
            if _is_excluded(cand_rel, exclude_paths) or _is_excluded(cand_rel + "/", exclude_paths):
                continue
            kept_dirs.append(d)
        dirnames[:] = kept_dirs

        for fname in sorted(filenames):
            if fname.endswith(_BINARY_SKIP_SUFFIXES):
                continue
            rel_file = f"{rel_dir}/{fname}" if rel_dir else fname
            if _is_excluded(rel_file, exclude_paths):
                continue
            if glob_rx.match(rel_file):
                matched.append(repo_root / rel_file)
    return matched


def _match_ast_literal(node_val: Any, target_val: Any, raw_pattern: str) -> bool:
    if isinstance(node_val, bool) or isinstance(target_val, bool):
        return type(node_val) is type(target_val) and node_val == target_val
    if is_real_number(node_val) and is_real_number(target_val):
        if "." in raw_pattern:
            return isinstance(node_val, float) and node_val == float(target_val)
        return float(node_val) == float(target_val)
    return type(node_val) is type(target_val) and node_val == target_val


def scan_forbidden_bypass(repo_root: Path, bypass: dict[str, Any]) -> BypassScanResult:
    """Scan repo_root for forbidden hardcoded bypass occurrences."""
    file_glob = bypass["file_glob"]
    pattern_kind = bypass["pattern_kind"]
    pattern = bypass["pattern"]
    exclude_paths = list(bypass.get("exclude_paths") or [])
    locations: list[str] = []

    rx = re.compile(pattern) if pattern_kind in {"regex", "ast_func_def"} else None
    target_literal: Any = None
    if pattern_kind == "ast_literal":
        try:
            target_literal = ast.literal_eval(pattern)
        except Exception:
            target_literal = pattern

    matched_files = iter_bypass_candidate_files(repo_root, file_glob, exclude_paths)
    for path in matched_files:
        rel = path.relative_to(repo_root).as_posix()
        text = path.read_text(encoding="utf-8", errors="ignore")
        if pattern_kind == "regex":
            assert rx is not None
            for idx, line in enumerate(text.splitlines(), 1):
                if rx.search(line):
                    locations.append(f"{rel}:{idx}")
        elif pattern_kind == "ast_literal":
            try:
                tree = ast.parse(text, filename=rel)
            except SyntaxError:
                continue
            for node in ast.walk(tree):
                if isinstance(node, ast.Constant) and _match_ast_literal(node.value, target_literal, pattern):
                    locations.append(f"{rel}:{getattr(node, 'lineno', 1)}")
        elif pattern_kind == "ast_func_def":
            assert rx is not None
            try:
                tree = ast.parse(text, filename=rel)
            except SyntaxError:
                continue
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and rx.fullmatch(node.name):
                    locations.append(f"{rel}:{getattr(node, 'lineno', 1)}")

    return BypassScanResult(
        bypass_id=bypass["id"],
        actual_count=len(locations),
        max_allowed=int(bypass["max_allowed_occurrences"]),
        locations=tuple(locations),
    )
