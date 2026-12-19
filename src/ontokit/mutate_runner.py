"""K7-compliant mutation self-proof runner using real independent_checker.

Never fakes exit codes with sys.exit stubs; every operator mutates an isolated temporary copy
of the domain/lockfile/sandbox repo and invokes independent_checker.check_domain directly.
"""
from __future__ import annotations

import copy
import json
import re
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from ontokit.ast_probes import iter_bypass_candidate_files, scan_forbidden_bypass
from ontokit.independent_checker import CheckReport, check_domain

_SANDBOX_SKIP_SUFFIXES = (".duckdb", ".duckdb.wal")
_CLEAN_REL_PATH_RE = re.compile(r"^[A-Za-z0-9_./-]+$")


@dataclass(frozen=True)
class MutationCaseResult:
    operator_id: str
    caught: bool
    exit_code: int
    matched_codes: tuple[str, ...]
    detail: str


@dataclass(frozen=True)
class MutationSuiteReport:
    exit_code: int  # 0=all caught, 1=escaped or error, 2=precondition unmet
    results: tuple[MutationCaseResult, ...]
    detail: str = ""

    def format_lines(self) -> list[str]:
        caught_n = sum(1 for r in self.results if r.caught)
        total_n = len(self.results)
        header = (
            f"MUTATE-TEST: PASS ({caught_n}/{total_n} caught)"
            if self.exit_code == 0
            else f"MUTATE-TEST: {'PRECONDITION_UNMET' if self.exit_code == 2 else 'FAIL'} ({caught_n}/{total_n} caught)"
        )
        lines = [header]
        if self.detail:
            lines.append(f" {self.detail}")
        for r in self.results:
            tag = "CAUGHT" if r.caught else "ESCAPED"
            lines.append(f" [{tag}] {r.operator_id}: exit={r.exit_code} codes={list(r.matched_codes)} {r.detail}")
        return lines


def _copy_domain_to(src_domain: Path, dst_domain: Path) -> None:
    dst_domain.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src_domain / "domain.yaml", dst_domain / "domain.yaml")
    if (src_domain / "dist").is_dir():
        shutil.copytree(src_domain / "dist", dst_domain / "dist")


def _ensure_json_pointer_stub(root_obj: dict[str, Any], pointer: str) -> None:
    """Populate minimal nested dict/list structure so probe_json_pointer succeeds."""
    clean = pointer.strip()
    if clean in {"", "/"}:
        return
    parts = [p.replace("~1", "/").replace("~0", "~") for p in clean.lstrip("/").split("/") if p != ""]
    filter_re = re.compile(r"^([^\[]+)\[([A-Za-z0-9_@.-]+)=([^\]]+)\]$")
    cur: Any = root_obj
    for idx, part in enumerate(parts):
        is_last = idx == len(parts) - 1
        fm = filter_re.match(part)
        if fm:
            arr_key, f_key, f_val = fm.group(1), fm.group(2), fm.group(3)
            if not isinstance(cur, dict):
                return
            arr = cur.setdefault(arr_key, [])
            if not isinstance(arr, list):
                return
            matched = next(
                (elt for elt in arr if isinstance(elt, dict) and str(elt.get(f_key)) == f_val),
                None,
            )
            if matched is None:
                matched = {f_key: f_val}
                arr.append(matched)
            cur = matched
            continue
        if not isinstance(cur, dict):
            return
        if is_last:
            cur.setdefault(part, "sandbox_stub")
        else:
            nxt = cur.get(part)
            if not isinstance(nxt, dict):
                nxt = {}
                cur[part] = nxt
            cur = nxt


def _synthesize_sandbox_hub(raw: dict[str, Any], sandbox_root: Path) -> Path:
    """Create a minimal read-only sandbox SAGE_HUB so M1/M2/M6 run with zero baseline errors offline."""
    for tr in raw.get("manifest", {}).get("target_repos", []):
        (sandbox_root / tr["repo"]).mkdir(parents=True, exist_ok=True)

    # 1. Collect all CONFLICTS.md rows from policy conflict_bindings AND markdown_table_row bindings
    conflicts_header = [
        "# Sandbox Conflicts Table",
        "| # | 冲突点 | 口径 A | 口径 B | 性质判定 | 卡片现状 |",
        "|---|---|---|---|---|---|",
    ]
    conflict_rows: dict[str, dict[str, Any]] = {}
    conflict_targets: set[Path] = {sandbox_root / "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md"}
    for pol in raw.get("policies", []):
        cb = pol.get("conflict_binding")
        if not cb:
            continue
        cid = cb["conflict_id"]
        token = cb["upstream_raw_source_ref"].strip().split()[0]
        ref_clean = re.sub(r":\d+(?:-\d+)?$", "", token)
        if cid.startswith("CONFLICTS#"):
            c_num = cid.split("#", 1)[1]
            row_info = conflict_rows.setdefault(c_num, {"keywords": [], "pending": False})
            for kw in cb["expected_topic_keywords"]:
                if kw not in row_info["keywords"]:
                    row_info["keywords"].append(kw)
            if cb["resolution_state"] == "pending":
                row_info["pending"] = True
            if _CLEAN_REL_PATH_RE.match(ref_clean) and ref_clean.lower().endswith(".md") and "conflict" in Path(ref_clean).name.lower():
                conflict_targets.add(sandbox_root / ref_clean)

    if "C19" not in conflict_rows:
        conflict_rows["C19"] = {"keywords": ["ROAS", "健康阈值"], "pending": False}

    # 2. Seed terms.json and rules.json stubs for ad:term:* and ad:rule:* conflict bindings
    json_stubs: dict[Path, dict[str, Any]] = {}
    terms_file = sandbox_root / "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json"
    rules_file = sandbox_root / "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json"
    json_stubs[terms_file] = {"terms": []}
    json_stubs[rules_file] = {"rules": []}
    tr_keywords: dict[str, list[str]] = {}
    tr_kinds: dict[str, str] = {}
    for pol in raw.get("policies", []):
        cb = pol.get("conflict_binding")
        if not cb:
            continue
        cid = cb["conflict_id"]
        if cid.startswith("ad:term:") or cid.startswith("ad:rule:"):
            tr_kinds[cid] = "term" if cid.startswith("ad:term:") else "rule"
            kw_list = tr_keywords.setdefault(cid, [])
            for kw in cb["expected_topic_keywords"]:
                if kw not in kw_list:
                    kw_list.append(kw)
    for cid, kind_tag in tr_kinds.items():
        kw_blob = " ".join(tr_keywords[cid])
        if kind_tag == "term":
            json_stubs[terms_file]["terms"].append({"id": cid, "label": kw_blob, "definition": kw_blob})
        else:
            json_stubs[rules_file]["rules"].append({"id": cid, "statement": kw_blob, "status": "stable"})

    # 3. Collect all verified_present bindings (carrying owning policy metadata for default/unit checks)
    bound_entries: list[tuple[dict[str, Any], dict[str, Any] | None]] = []
    for ent in raw.get("entities_and_crosswalks", {}).get("entities", []):
        for b in ent.get("bindings") or []:
            bound_entries.append((b, None))
    for cw in raw.get("entities_and_crosswalks", {}).get("crosswalks", []):
        for b in cw.get("bindings") or []:
            bound_entries.append((b, None))
    for cal in raw.get("calibers", []):
        for b in cal.get("bindings") or []:
            bound_entries.append((b, None))
    for pol in raw.get("policies", []):
        for b in pol.get("bindings") or []:
            bound_entries.append((b, pol))
    for gate in raw.get("action_gates", []):
        for b in gate.get("bindings") or []:
            bound_entries.append((b, None))

    py_assigns: dict[Path, set[str]] = {}
    py_dict_vars: dict[Path, dict[str, dict[str, Any]]] = {}
    py_list_vars: dict[Path, dict[str, dict[tuple[str, str], dict[str, Any]]]] = {}
    py_funcs: dict[Path, set[str]] = {}
    py_classes: dict[Path, dict[str, dict[str, set[str]]]] = {}
    py_comments: dict[Path, list[str]] = {}
    text_lines: dict[Path, list[str]] = {}

    for b, owner_pol in bound_entries:
        if b.get("binding_state") != "verified_present":
            continue
        target = sandbox_root / b["repo"] / b["path"]
        kind = b["locator_kind"]
        expr = b["locator_expr"].strip()

        if kind == "markdown_table_row":
            key = expr.split("#", 1)[-1]
            if target in conflict_targets or "conflict" in target.name.lower():
                conflict_targets.add(target)
                conflict_rows.setdefault(key, {"keywords": ["sandbox_topic"], "pending": False})
            else:
                text_lines.setdefault(target, []).append(f"| {key} | sandbox |")
        elif kind == "json_pointer":
            jdoc = json_stubs.setdefault(target, {})
            _ensure_json_pointer_stub(jdoc, expr)
        elif kind == "regex_anchor":
            sample = _synthesize_regex_line(expr, (), sandbox_root)
            if target.suffix == ".py":
                comment_line = sample if sample.lstrip().startswith("#") else f"# {sample}"
                if not re.search(expr, comment_line):
                    comment_line = f"_ONTOKIT_REGEX_STUB = {sample!r}"
                py_comments.setdefault(target, []).append(comment_line)
            else:
                raw_line = sample[2:] if sample.startswith("# ") and re.search(expr, sample[2:]) else sample
                text_lines.setdefault(target, []).append(raw_line)
        elif kind == "ast_assign":
            if "." in expr:
                cls_name, attr_name = expr.split(".", 1)
                cls_bucket = py_classes.setdefault(target, {}).setdefault(cls_name, {"attrs": set(), "methods": set()})
                cls_bucket["attrs"].add(attr_name)
            else:
                py_assigns.setdefault(target, set()).add(expr)
        elif kind == "ast_func":
            if "." in expr:
                cls_name, method_name = expr.split(".", 1)
                cls_bucket = py_classes.setdefault(target, {}).setdefault(cls_name, {"attrs": set(), "methods": set()})
                cls_bucket["methods"].add(method_name)
            else:
                py_funcs.setdefault(target, set()).add(expr)
        elif kind == "ast_dict_key":
            var_name = expr.split("[", 1)[0].split(".", 1)[0].strip()
            segs = re.findall(r"\[([^\]]+)\]", expr)
            if not segs and "." in expr:
                segs = [p for p in expr.split(".")[1:] if p]
            if segs and "=" in segs[0] and not segs[0].strip().startswith(("'", '"')):
                fk, fv = segs[0].split("=", 1)
                fk_clean = fk.strip().strip("'\"")
                fv_clean = fv.strip().strip("'\"")
                elt = py_list_vars.setdefault(target, {}).setdefault(var_name, {}).setdefault(
                    (fk_clean, fv_clean), {fk_clean: fv_clean}
                )
                if owner_pol is not None:
                    pval = owner_pol.get("value")
                    if not (isinstance(pval, str) and pval.startswith("TODO-confirm:")):
                        elt["default"] = pval
                    if owner_pol.get("unit") is not None:
                        elt["unit"] = owner_pol["unit"]
            elif segs:
                cur_d = py_dict_vars.setdefault(target, {}).setdefault(var_name, {})
                for s_idx, raw_seg in enumerate(segs):
                    k_clean = raw_seg.strip().strip("'\"")
                    if s_idx == len(segs) - 1:
                        cur_d.setdefault(k_clean, 1)
                    else:
                        nxt_d = cur_d.get(k_clean)
                        if not isinstance(nxt_d, dict):
                            nxt_d = {}
                            cur_d[k_clean] = nxt_d
                        cur_d = nxt_d

    conflicts_lines = list(conflicts_header)
    for c_num, row_info in conflict_rows.items():
        status_cell = "⏳ 待裁决" if row_info["pending"] else "✅ 已裁决"
        kw_blob = " ".join(row_info["keywords"]) or "sandbox_topic"
        conflicts_lines.append(f"| {c_num} | {kw_blob} | A | B | 口径差异 | {status_cell} |")

    for cf in conflict_targets:
        cf.parent.mkdir(parents=True, exist_ok=True)
        extra_md = text_lines.pop(cf, [])
        cf.write_text("\n".join(conflicts_lines + extra_md) + "\n", encoding="utf-8")

    for jf, jdoc in json_stubs.items():
        jf.parent.mkdir(parents=True, exist_ok=True)
        jf.write_text(json.dumps(jdoc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    for tf, tlines in text_lines.items():
        tf.parent.mkdir(parents=True, exist_ok=True)
        tf.write_text("\n".join(dict.fromkeys(tlines)) + "\n", encoding="utf-8")

    all_py_files = (
        set(py_assigns)
        | set(py_dict_vars)
        | set(py_list_vars)
        | set(py_funcs)
        | set(py_classes)
        | set(py_comments)
    )
    for py_file in sorted(all_py_files):
        py_file.parent.mkdir(parents=True, exist_ok=True)
        chunks: list[str] = []
        dict_map = py_dict_vars.get(py_file, {})
        list_map = py_list_vars.get(py_file, {})
        for var_name, d_val in sorted(dict_map.items()):
            chunks.append(f"{var_name} = {d_val!r}\n")
        for var_name, items_map in sorted(list_map.items()):
            if var_name not in dict_map:
                chunks.append(f"{var_name} = {list(items_map.values())!r}\n")
        for var_name in sorted(py_assigns.get(py_file, set())):
            if var_name not in dict_map and var_name not in list_map:
                chunks.append(f"{var_name} = 1\n")
        for cls_name, members in sorted(py_classes.get(py_file, {}).items()):
            cls_lines = [f"class {cls_name}:"]
            for attr in sorted(members["attrs"]):
                cls_lines.append(f"    {attr} = 1")
            for meth in sorted(members["methods"]):
                cls_lines.append(f"    def {meth}(self):")
                cls_lines.append("        return None")
            if len(cls_lines) == 1:
                cls_lines.append("    pass")
            chunks.append("\n".join(cls_lines) + "\n")
        for fn_name in sorted(py_funcs.get(py_file, set())):
            chunks.append(f"def {fn_name}():\n    return None\n")
        for c_line in dict.fromkeys(py_comments.get(py_file, [])):
            chunks.append(f"{c_line}\n")
        py_file.write_text("\n".join(chunks), encoding="utf-8")

    return sandbox_root


def _assert_never_inside_base_hub(target: Path, base_hub: Path) -> None:
    resolved_target = target.resolve()
    resolved_base = base_hub.resolve()
    if resolved_target == resolved_base or resolved_base in resolved_target.parents:
        raise RuntimeError(f"READ-ONLY VIOLATION BLOCKED: attempted sandbox write inside {resolved_base}")


def _copy_rel_file_if_present(base_hub: Path, dst_hub: Path, rel_path: str) -> None:
    src_f = base_hub / rel_path
    if src_f.is_file() and not src_f.name.endswith(_SANDBOX_SKIP_SUFFIXES):
        dst_f = dst_hub / rel_path
        _assert_never_inside_base_hub(dst_f, base_hub)
        dst_f.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_f, dst_f)


def _resolve_injected_bypass_path(target_repo_dir: Path, glob_pat: str) -> tuple[Path, bool]:
    """Resolve an injection file inside target_repo_dir guaranteed to match glob_pat."""
    norm = glob_pat.strip().lstrip("./")
    if not any(ch in norm for ch in "*?["):
        candidate = target_repo_dir / norm
        return candidate, candidate.is_file()

    parts = [p for p in norm.split("/") if p]
    out_parts: list[str] = []
    for idx, seg in enumerate(parts):
        is_last = idx == len(parts) - 1
        if not any(ch in seg for ch in "*?["):
            out_parts.append(seg)
        elif not is_last:
            if seg == "**":
                continue
            cleaned_dir = re.sub(r"\*+", "__ontokit_mutated_dir__", seg)
            cleaned_dir = re.sub(r"\?", "x", cleaned_dir)
            cleaned_dir = re.sub(r"\[([^\]]+)\]", lambda m: m.group(1)[0], cleaned_dir)
            out_parts.append(cleaned_dir)
        else:
            cleaned_name = re.sub(r"\*+", "__ontokit_mutated_bypass__", seg)
            cleaned_name = re.sub(r"\?", "x", cleaned_name)
            cleaned_name = re.sub(r"\[([^\]]+)\]", lambda m: m.group(1)[0], cleaned_name)
            out_parts.append(cleaned_name)
    rel = "/".join(out_parts) if out_parts else "__ontokit_mutated_bypass__.py"
    return target_repo_dir / rel, False


def _synthesize_regex_line(pat: str, baseline_locations: tuple[str, ...], target_repo_dir: Path) -> str:
    """Produce a single line guaranteed to match regex `pat` exactly once."""
    rx = re.compile(pat)
    if baseline_locations:
        loc0 = baseline_locations[0]
        rel_path, _, line_str = loc0.rpartition(":")
        src_file = target_repo_dir / rel_path
        if src_file.is_file() and line_str.isdigit():
            lines = src_file.read_text(encoding="utf-8", errors="ignore").splitlines()
            idx = int(line_str) - 1
            if 0 <= idx < len(lines):
                orig = lines[idx].strip()
                commented = f"# {orig}"
                if rx.search(commented):
                    return commented
                if rx.search(orig):
                    return orig

    sample = pat
    while "(" in sample and ")" in sample:
        sample = re.sub(r"\(([^()]+)\)", lambda m: m.group(1).split("|", 1)[0], sample)
    sample = (
        sample.replace("\\s*", " ")
        .replace("\\s+", " ")
        .replace("\\d+", "1")
        .replace("\\w+", "x")
        .replace("[^\\n]*", "x")
        .replace("\\.", ".")
        .replace("\\(", "(")
        .replace("\\)", ")")
        .replace("\\[", "[")
        .replace("\\]", "]")
        .replace('\\"', '"')
        .replace("\\'", "'")
        .replace("\\*", "*")
        .replace("\\b", "")
        .replace("^", "")
        .replace("$", "")
    )
    commented = f"# {sample}"
    if rx.search(commented):
        return commented
    return sample


def _prepare_bypass_breach_hub(
    raw: dict[str, Any],
    base_hub: Path,
    breach_hub: Path,
    bypass: dict[str, Any],
) -> None:
    """Mirror exact candidate files (isomorphic with scan_forbidden_bypass) and inject delta hits."""
    _assert_never_inside_base_hub(breach_hub, base_hub)
    for tr in raw.get("manifest", {}).get("target_repos", []):
        (breach_hub / tr["repo"]).mkdir(parents=True, exist_ok=True)

    # 1. Mirror exact files referenced by bindings across domain.yaml
    all_bindings: list[dict[str, Any]] = []
    for ent in raw.get("entities_and_crosswalks", {}).get("entities", []):
        all_bindings.extend(ent.get("bindings") or [])
    for cw in raw.get("entities_and_crosswalks", {}).get("crosswalks", []):
        all_bindings.extend(cw.get("bindings") or [])
    for cal in raw.get("calibers", []):
        all_bindings.extend(cal.get("bindings") or [])
    for pol in raw.get("policies", []):
        all_bindings.extend(pol.get("bindings") or [])
    for gate in raw.get("action_gates", []):
        all_bindings.extend(gate.get("bindings") or [])
    for b in all_bindings:
        _copy_rel_file_if_present(base_hub, breach_hub, f"{b['repo']}/{b['path']}")

    # 2. Mirror canonical AD-Agent conflict/term/rule files if present
    for std_rel in (
        "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md",
        "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json",
        "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json",
    ):
        _copy_rel_file_if_present(base_hub, breach_hub, std_rel)
    for pol in raw.get("policies", []):
        cb = pol.get("conflict_binding")
        if cb:
            token = cb["upstream_raw_source_ref"].strip().split()[0]
            ref_clean = re.sub(r":\d+(?:-\d+)?$", "", token)
            if _CLEAN_REL_PATH_RE.match(ref_clean):
                _copy_rel_file_if_present(base_hub, breach_hub, ref_clean)

    # 3. Mirror candidate files for every declared bypass using identical exclude_paths & pruning
    for bp in raw.get("forbidden_bypasses", []):
        src_bp_repo = base_hub / bp["repo"]
        dst_bp_repo = breach_hub / bp["repo"]
        dst_bp_repo.mkdir(parents=True, exist_ok=True)
        if src_bp_repo.is_dir():
            excludes = list(bp.get("exclude_paths") or [])
            for cand in iter_bypass_candidate_files(src_bp_repo, bp["file_glob"], excludes):
                rel = cand.relative_to(src_bp_repo).as_posix()
                _copy_rel_file_if_present(base_hub, breach_hub, f"{bp['repo']}/{rel}")

    # 4. Measure isomorphic baseline in breach_hub and inject ONLY the delta needed for max_allowed + 1
    target_repo_dir = breach_hub / bypass["repo"]
    target_repo_dir.mkdir(parents=True, exist_ok=True)
    baseline_scan = scan_forbidden_bypass(target_repo_dir, bypass)
    target_total = int(bypass["max_allowed_occurrences"]) + 1
    inject_count = max(1, target_total - baseline_scan.actual_count)

    injected_file, append_mode = _resolve_injected_bypass_path(target_repo_dir, bypass["file_glob"])
    _assert_never_inside_base_hub(injected_file, base_hub)
    injected_file.parent.mkdir(parents=True, exist_ok=True)

    pkind = bypass["pattern_kind"]
    pat = bypass["pattern"]
    if pkind == "ast_literal":
        body = "\n".join(f"_ONTOKIT_MUTATED_{i} = {pat}" for i in range(inject_count)) + "\n"
    elif pkind == "ast_func_def":
        cleaned_fn = pat.strip("^$").split("|", 1)[0]
        fn_name = re.sub(r"[^A-Za-z0-9_]", "_", cleaned_fn) or "mutated_bypass_fn"
        body = "".join(f"def {fn_name}():\n    return {i}\n" for i in range(inject_count))
    else:
        line_sample = _synthesize_regex_line(pat, baseline_scan.locations, target_repo_dir)
        body = "\n".join(line_sample for _ in range(inject_count)) + "\n"

    if append_mode:
        existing = injected_file.read_text(encoding="utf-8")
        injected_file.write_text(existing.rstrip("\n") + "\n" + body, encoding="utf-8")
    else:
        injected_file.write_text(body, encoding="utf-8")


def _eval_case(operator_id: str, report: CheckReport, expected_codes: set[str]) -> MutationCaseResult:
    actual_codes = tuple(sorted({e.code for e in report.errors}))
    matched = tuple(c for c in actual_codes if c in expected_codes)
    caught = report.exit_code == 1 and len(matched) > 0
    matched_err = next((e for e in report.errors if e.code in expected_codes), None)
    detail = (
        matched_err.message
        if matched_err is not None
        else (report.errors[0].message if report.errors else "no error triggered")
    )
    return MutationCaseResult(
        operator_id=operator_id,
        caught=caught,
        exit_code=report.exit_code,
        matched_codes=matched or actual_codes,
        detail=detail,
    )


def run_mutation_suite(
    domain_dir: Path | str,
    *,
    sage_hub: Path | str | None = None,
    schema_path: Path | str | None = None,
) -> MutationSuiteReport:
    """Execute all 6 built-in mutation operators against real independent_checker."""
    src_domain = Path(domain_dir).resolve()
    yaml_path = src_domain / "domain.yaml"
    if not yaml_path.is_file():
        return MutationSuiteReport(exit_code=2, results=(), detail=f"domain.yaml not found at {yaml_path}")

    raw = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        return MutationSuiteReport(exit_code=1, results=(), detail="domain.yaml root is not a mapping")

    if sage_hub is not None:
        hub_check = Path(sage_hub).resolve()
        if not hub_check.is_dir():
            return MutationSuiteReport(exit_code=2, results=(), detail=f"SAGE_HUB not found: {hub_check}")
        missing = [
            tr["repo"]
            for tr in raw.get("manifest", {}).get("target_repos", [])
            if not (hub_check / tr["repo"]).is_dir()
        ]
        if missing:
            return MutationSuiteReport(
                exit_code=2,
                results=(),
                detail=f"missing target repos under {hub_check}: {', '.join(missing)}",
            )

    with tempfile.TemporaryDirectory(prefix="ontokit_mutate_") as tmp:
        tmp_root = Path(tmp)
        effective_hub = (
            Path(sage_hub).resolve()
            if sage_hub is not None
            else _synthesize_sandbox_hub(raw, tmp_root / "sandbox_hub")
        )

        # Ensure baseline domain has dist/ for M5
        if not (src_domain / "dist" / "ontology.lock.json").is_file():
            return MutationSuiteReport(
                exit_code=1,
                results=(),
                detail=f"missing {src_domain / 'dist' / 'ontology.lock.json'}; run `ontokit compile` first",
            )

        results: list[MutationCaseResult] = []

        # M1_DANGLING_CONFLICT_ID
        m1_dir = tmp_root / "m1"
        _copy_domain_to(src_domain, m1_dir)
        m1_raw = copy.deepcopy(raw)
        if m1_raw["policies"]:
            pol0 = m1_raw["policies"][0]
            pol0["conflict_binding"] = {
                "conflict_id": "CONFLICTS#C999",
                "expected_topic_keywords": ["ROAS"],
                "resolution_state": "resolved",
                "upstream_raw_source_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:1",
            }
        (m1_dir / "domain.yaml").write_text(yaml.safe_dump(m1_raw, sort_keys=False, allow_unicode=True), encoding="utf-8")
        r1 = check_domain(m1_dir, sage_hub=effective_hub, schema_path=schema_path, require_dist=False)
        results.append(_eval_case("M1_DANGLING_CONFLICT_ID", r1, {"DANGLING_CONFLICT_ID"}))

        # M2_CONFLICT_TOPIC_MISMATCH
        m2_dir = tmp_root / "m2"
        _copy_domain_to(src_domain, m2_dir)
        m2_raw = copy.deepcopy(raw)
        target_pol = next((p for p in m2_raw["policies"] if p.get("conflict_binding")), None)
        if target_pol is not None:
            target_pol["conflict_binding"]["expected_topic_keywords"] = ["__IMPOSSIBLE_TOPIC_KEYWORD_999__"]
        else:
            m2_raw["policies"][0]["conflict_binding"] = {
                "conflict_id": "CONFLICTS#C19",
                "expected_topic_keywords": ["__IMPOSSIBLE_TOPIC_KEYWORD_999__"],
                "resolution_state": "resolved",
                "upstream_raw_source_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:41",
            }
        (m2_dir / "domain.yaml").write_text(yaml.safe_dump(m2_raw, sort_keys=False, allow_unicode=True), encoding="utf-8")
        r2 = check_domain(m2_dir, sage_hub=effective_hub, schema_path=schema_path, require_dist=False)
        results.append(_eval_case("M2_CONFLICT_TOPIC_MISMATCH", r2, {"CONFLICT_TOPIC_MISMATCH"}))

        # M3_ILLEGAL_TODO_PROMOTION
        m3_dir = tmp_root / "m3"
        _copy_domain_to(src_domain, m3_dir)
        m3_raw = copy.deepcopy(raw)
        if m3_raw["calibers"]:
            cal0 = m3_raw["calibers"][0]
            first_qk = next(iter(cal0["qualifiers"]))
            cal0["qualifiers"][first_qk] = "TODO-confirm: 变异算子注入未确认限定词"
            cal0["governance_state"] = "enforced"
        else:
            pol0 = m3_raw["policies"][0]
            pol0["value"] = "TODO-confirm: 变异算子注入未确认阈值"
            pol0["governance_state"] = "enforced"
        (m3_dir / "domain.yaml").write_text(yaml.safe_dump(m3_raw, sort_keys=False, allow_unicode=True), encoding="utf-8")
        r3 = check_domain(m3_dir, sage_hub=None, schema_path=schema_path, require_dist=False)
        results.append(_eval_case("M3_ILLEGAL_TODO_PROMOTION", r3, {"ILLEGAL_TODO_PROMOTION", "ILLEGAL_PENDING_PROMOTION"}))

        # M4_CROSSWALK_DIFF_NOTE_DROP
        m4_dir = tmp_root / "m4"
        _copy_domain_to(src_domain, m4_dir)
        m4_raw = copy.deepcopy(raw)
        cws = m4_raw["entities_and_crosswalks"]["crosswalks"]
        target_cw = next((c for c in cws if c["match_precision"] != "exact"), cws[0])
        target_cw["match_precision"] = "narrow"
        target_cw.pop("difference_note", None)
        (m4_dir / "domain.yaml").write_text(yaml.safe_dump(m4_raw, sort_keys=False, allow_unicode=True), encoding="utf-8")
        r4 = check_domain(m4_dir, sage_hub=None, schema_path=schema_path, require_dist=False)
        results.append(_eval_case("M4_CROSSWALK_DIFF_NOTE_DROP", r4, {"SCHEMA_VIOLATION"}))

        # M5_LOCKFILE_TAMPER
        m5_dir = tmp_root / "m5"
        _copy_domain_to(src_domain, m5_dir)
        lock_file = m5_dir / "dist" / "ontology.lock.json"
        lock_data = json.loads(lock_file.read_text(encoding="utf-8"))
        first_pid = next(iter(lock_data["policies"]))
        lock_data["policies"][first_pid]["unit"] = "__TAMPERED_UNIT__"
        lock_file.write_text(json.dumps(lock_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        r5 = check_domain(m5_dir, sage_hub=None, schema_path=schema_path, require_dist=True)
        results.append(_eval_case("M5_LOCKFILE_TAMPER", r5, {"LOCKFILE_TAMPERED", "LOCKFILE_ITEM_TAMPERED"}))

        # M6_BYPASS_RATCHET_BREACH
        m6_dir = tmp_root / "m6"
        _copy_domain_to(src_domain, m6_dir)
        m6_raw = copy.deepcopy(raw)
        if not m6_raw.get("forbidden_bypasses"):
            first_repo = m6_raw["manifest"]["target_repos"][0]["repo"]
            m6_raw["forbidden_bypasses"] = [
                {
                    "id": "bypass:mutated_probe",
                    "description": "Synthesized mutation probe for bypass ratchet",
                    "repo": first_repo,
                    "file_glob": "**/*.py",
                    "pattern_kind": "ast_literal",
                    "pattern": "99999.5",
                    "exclude_paths": ["tests/"],
                    "max_allowed_occurrences": 0,
                    "debt_status": "clean",
                }
            ]
            (m6_dir / "domain.yaml").write_text(
                yaml.safe_dump(m6_raw, sort_keys=False, allow_unicode=True), encoding="utf-8"
            )
        bp0 = m6_raw["forbidden_bypasses"][0]
        breach_hub = tmp_root / "m6_hub"
        _prepare_bypass_breach_hub(m6_raw, effective_hub, breach_hub, bp0)
        r6 = check_domain(m6_dir, sage_hub=breach_hub, schema_path=schema_path, require_dist=False)
        results.append(_eval_case("M6_BYPASS_RATCHET_BREACH", r6, {"BYPASS_RATCHET_BREACH"}))

    all_caught = all(r.caught for r in results)
    return MutationSuiteReport(exit_code=0 if all_caught else 1, results=tuple(results))
