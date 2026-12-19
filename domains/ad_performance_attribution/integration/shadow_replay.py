#!/usr/bin/env python3
"""100% Read-Only Shadow Contract Replay for `ad_performance_attribution`.

Zero third-party dependencies (pure Python stdlib). Never imports or executes target repo code,
never opens DuckDB files, and never writes `.pyc` or temporary files inside `AD-Growth` or `AD-Agent`.
"""
from __future__ import annotations

import argparse
import ast
import importlib.util
import json
import re
import sys
from pathlib import Path
from typing import Any

sys.dont_write_bytecode = True

DOMAIN_DIR = Path(__file__).resolve().parents[1]
DIST_DIR = DOMAIN_DIR / "dist"
CONTRACTS_PY = DIST_DIR / "contracts.py"
LOCK_JSON = DIST_DIR / "ontology.lock.json"


def load_contracts_module(contracts_path: Path = CONTRACTS_PY) -> Any:
    spec = importlib.util.spec_from_file_location("ad_perf_dist_contracts", str(contracts_path))
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Failed to load contracts module from {contracts_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _safe_ast_literal(node: ast.AST) -> Any:
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        val = _safe_ast_literal(node.operand)
        return +val if isinstance(node.op, ast.UAdd) else -val
    if isinstance(node, ast.List):
        return [_safe_ast_literal(e) for e in node.elts]
    if isinstance(node, ast.Tuple):
        return tuple(_safe_ast_literal(e) for e in node.elts)
    if isinstance(node, ast.Dict):
        return {_safe_ast_literal(k): _safe_ast_literal(v) for k, v in zip(node.keys, node.values) if k is not None}
    raise ValueError(f"Unsupported AST literal node: {type(node).__name__}")


def _extract_top_level_literal(py_file: Path, symbol_name: str) -> Any:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == symbol_name:
            assert node.value is not None
            return _safe_ast_literal(node.value)
        if isinstance(node, ast.Assign):
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and tgt.id == symbol_name:
                    return _safe_ast_literal(node.value)
    raise KeyError(f"Top-level literal {symbol_name!r} not found in {py_file}")


def _extract_kwonly_defaults(py_file: Path, func_name: str) -> dict[str, Any]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name == func_name:
            out: dict[str, Any] = {}
            for arg, default_node in zip(node.args.kwonlyargs, node.args.kw_defaults):
                if default_node is not None:
                    out[arg.arg] = _safe_ast_literal(default_node)
            return out
    raise KeyError(f"Function {func_name!r} not found in {py_file}")


def _parse_card_frontmatter_status(card_text: str) -> str:
    m = re.match(r"\A---\s*\n(.*?)\n---\s*\n?", card_text, re.S)
    if not m:
        return ""
    for line in m.group(1).splitlines():
        if line.startswith("status:"):
            return line.split(":", 1)[1].strip().strip("'\"")
    return ""


def _replay_feishu_bot_hold_isolation(contracts_mod: Any, lock: dict[str, Any], ad_agent_dir: Path) -> dict[str, Any]:
    domains_cfg = json.loads((ad_agent_dir / "src/kb_bot/domains.json").read_text(encoding="utf-8"))
    ad_dom = next(d for d in domains_cfg["domains"] if d["name"] == "ad_agent")
    sp = ad_dom["stage_policy"]
    formal_set = {s.lower() for s in sp["formal_statuses"]}
    machine_set = {s.lower() for s in sp["machine_checked_statuses"]}
    draft_set = {s.lower() for s in sp["draft_statuses"]}
    allow_draft_internal = bool(sp.get("allow_draft_in_internal", True))

    def visible_in_internal(status: str) -> bool:
        st = status.strip().lower()
        if st in formal_set:
            return True
        if allow_draft_internal and st in (machine_set | draft_set):
            return True
        return False

    cards_root = ad_agent_dir / "docs/knowledge/ad-agent-qa/cards"
    kb_root = ad_agent_dir / "docs/knowledge/ad-agent-qa"
    card_files = sorted(cards_root.rglob("*.md"))

    legacy_indexed: list[str] = []
    gated_retained: list[str] = []
    filtered_items: list[dict[str, str]] = []
    status_counts: dict[str, int] = {}

    for path in card_files:
        rel = path.relative_to(kb_root).as_posix()
        status = _parse_card_frontmatter_status(path.read_text(encoding="utf-8"))
        status_counts[status] = status_counts.get(status, 0) + 1
        legacy_indexed.append(rel)
        if visible_in_internal(status):
            gated_retained.append(rel)
        else:
            filtered_items.append(
                {
                    "card_path": rel,
                    "status": status,
                    "gate_id": "gate_feishu_bot_kb_retriever",
                    "error_code": "FILTERED_HOLD_PENDING_SIGNOFF_CARD",
                }
            )

    gate = contracts_mod.get_action_gate(lock, "gate_feishu_bot_kb_retriever")
    provenance = contracts_mod.build_provenance_receipt(
        applied_caliber_ids=gate["required_calibers"],
        evaluated_policy_ids=gate["evaluated_policies"],
        gate_verdict="FILTERED",
        filtered_items=filtered_items,
        lock=lock,
        error_code=gate["verdict_contract"]["filtered"]["error_code"],
    )

    assert len(card_files) == 115, f"Expected 115 total cards, found {len(card_files)}"
    assert status_counts.get("hold_pending_signoff") == 27, f"Expected 27 hold cards, got {status_counts}"
    assert len(gated_retained) == 88, f"Expected 88 retained cards, got {len(gated_retained)}"
    assert len(filtered_items) == 27, f"Expected 27 filtered cards, got {len(filtered_items)}"
    assert provenance["gate_verdict"] == "FILTERED"
    assert provenance["epistemic_verdict"] == "entailed_under_supplied_policy"

    return {
        "total_cards_scanned": len(card_files),
        "status_distribution": status_counts,
        "legacy_bot_indexed_cards": len(legacy_indexed),
        "legacy_leaked_hold_cards": status_counts.get("hold_pending_signoff", 0),
        "gated_bot_retained_cards": len(gated_retained),
        "gated_filtered_hold_cards": len(filtered_items),
        "sample_filtered_cards": [x["card_path"] for x in filtered_items[:5]],
        "_provenance": provenance,
    }


def _replay_tcpl_dual_formula_guard(contracts_mod: Any, lock: dict[str, Any], ad_growth_dir: Path) -> dict[str, Any]:
    skus = _extract_top_level_literal(ad_growth_dir / "ad_growth/runtime_config.py", "DEFAULT_SKU_PROFILES")
    param_list = _extract_top_level_literal(ad_growth_dir / "ad_growth/parameter_schema.py", "PARAMETER_SCHEMA")
    params = {entry["key"]: entry["default"] for entry in param_list}
    cal_defaults = _extract_kwonly_defaults(
        ad_growth_dir / "ad_growth/budget_constitution.py", "calibrate_tcpl_three_step"
    )

    m9 = skus["M9"]
    aov_usd = float(m9["aov_usd"])
    gm_pct = float(m9["base_gross_margin_pct"])
    shopify_target_roas = float(params["shopify_target_roas"])
    refund_rate_pct = float(cal_defaults["refund_rate_pct"])
    target_net_margin_pct = float(cal_defaults["target_net_margin_pct"])

    # Formula A: economics.py:88-91 (flagship_profit branch: effective_aov_usd / target_roas)
    formula_a_economics_usd = round(aov_usd / shopify_target_roas, 2)

    # Formula B: budget_constitution.py:274-279 (step1_real_tcpl)
    effective_aov_after_refund = round(aov_usd * (1.0 - refund_rate_pct / 100.0), 2)
    allowable_margin = max(0.02, (gm_pct - target_net_margin_pct) / 100.0)
    formula_b_step1_real_usd = round(effective_aov_after_refund * allowable_margin, 2)

    delta_usd = round(formula_b_step1_real_usd - formula_a_economics_usd, 2)
    delta_pct = round((delta_usd / formula_a_economics_usd) * 100.0, 2)

    blocker_ids = {b["item_id"] for b in lock.get("todo_confirm_blockers", [])}
    tcpl_cal = contracts_mod.get_caliber(lock, "tcpl_anchor_usd")
    c24_pol = contracts_mod.get_policy(lock, "policy_tcpl_c24_formula_signoff")
    enforced_masquerade_blocked = (
        "tcpl_anchor_usd" in blocker_ids
        and "tcpl_economics_target_roas_usd" in blocker_ids
        and "tcpl_constitution_step1_real_usd" in blocker_ids
        and "policy_tcpl_c24_formula_signoff" in blocker_ids
        and tcpl_cal["governance_state"] != "enforced"
        and c24_pol["governance_state"] == "hold_pending_signoff"
    )

    provenance = contracts_mod.build_provenance_receipt(
        applied_caliber_ids=["tcpl_anchor_usd", "tcpl_economics_target_roas_usd", "tcpl_constitution_step1_real_usd"],
        evaluated_policy_ids=["policy_tcpl_c24_formula_signoff"],
        gate_verdict="FILTERED",
        filtered_items=[
            {
                "item_id": "tcpl_anchor_usd",
                "formula_a_usd": formula_a_economics_usd,
                "formula_b_usd": formula_b_step1_real_usd,
                "delta_pct": delta_pct,
                "reason": "Blocked from single-truth enforced promotion by TODO-confirm & pending CONFLICTS#C24",
            }
        ],
        lock=lock,
        error_code="FILTERED_TCPL_DUAL_CALIBER_SHADOW",
    )

    assert formula_a_economics_usd == 67.50, f"Expected $67.50, got {formula_a_economics_usd}"
    assert formula_b_step1_real_usd == 103.50, f"Expected $103.50, got {formula_b_step1_real_usd}"
    assert enforced_masquerade_blocked is True

    return {
        "sku_code": "M9",
        "inputs": {
            "aov_usd": aov_usd,
            "base_gross_margin_pct": gm_pct,
            "shopify_target_roas": shopify_target_roas,
            "refund_rate_pct": refund_rate_pct,
            "target_net_margin_pct": target_net_margin_pct,
        },
        "formula_a_economics_tcpl_usd": formula_a_economics_usd,
        "formula_b_constitution_step1_tcpl_usd": formula_b_step1_real_usd,
        "delta_usd": delta_usd,
        "delta_pct": delta_pct,
        "in_todo_confirm_blockers": True,
        "enforced_single_truth_blocked": enforced_masquerade_blocked,
        "_provenance": provenance,
    }


def _replay_unknown_sku_fail_closed(
    contracts_mod: Any,
    lock: dict[str, Any],
    ad_growth_dir: Path,
    probe_sku: str = "UNKNOWN_SKU_X99",
) -> dict[str, Any]:
    skus = _extract_top_level_literal(ad_growth_dir / "ad_growth/runtime_config.py", "DEFAULT_SKU_PROFILES")
    sku_policy = contracts_mod.get_policy(lock, "policy_unknown_sku_fail_closed")
    gate = contracts_mod.get_action_gate(lock, "gate_meta_preflight_campaign_guard")

    whitelist = [str(s).upper() for s in sku_policy["value"]]
    assert set(whitelist) == set(skus.keys()), f"SKU whitelist drift: {whitelist} vs {list(skus.keys())}"

    normalized = probe_sku.strip().upper()
    is_valid = normalized in set(whitelist)
    assert not is_valid, f"Expected {probe_sku} to be rejected"

    err_code = gate["verdict_contract"]["violation"]["error_code"]
    provenance = contracts_mod.build_provenance_receipt(
        applied_caliber_ids=["tcpl_anchor_usd"],
        evaluated_policy_ids=["policy_unknown_sku_fail_closed"],
        gate_verdict="VIOLATION",
        lock=lock,
        error_code=err_code,
    )
    assert provenance["gate_verdict"] == "VIOLATION"
    assert provenance["epistemic_verdict"] == "entailed_from_facts"
    assert provenance["error_code"] == "VIOLATION_UNKNOWN_SKU_OR_UNSIGNED_TCPL"

    return {
        "input_sku": probe_sku,
        "canonical_whitelist": whitelist,
        "legacy_economics_silent_fallback": "M9",
        "legacy_preflight_and_constitution_silent_fallback": "M5",
        "gated_verdict": provenance["gate_verdict"],
        "epistemic_verdict": provenance["epistemic_verdict"],
        "error_code": provenance["error_code"],
        "_provenance": provenance,
    }


def _check_embedded_bundle_parity(ad_growth_dir: Path, ad_agent_dir: Path) -> dict[str, Any]:
    dist_lock_bytes = LOCK_JSON.read_bytes()
    dist_contracts_bytes = CONTRACTS_PY.read_bytes()
    canonical_sha = json.loads(dist_lock_bytes.decode("utf-8"))["bundle_sha256"]
    repos: dict[str, Any] = {}
    for repo_label, pkg_dir in (
        ("AD-Growth", ad_growth_dir / "ad_growth/ontokit_ad_attribution"),
        ("AD-Agent", ad_agent_dir / "src/ontokit_ad_attribution"),
    ):
        emb_lock = pkg_dir / "ontology.lock.json"
        emb_contracts = pkg_dir / "contracts.py"
        if not emb_lock.is_file():
            repos[repo_label] = {"embedded": False, "mode": "unwired_baseline"}
            continue
        emb_lock_bytes = emb_lock.read_bytes()
        emb_sha = json.loads(emb_lock_bytes.decode("utf-8")).get("bundle_sha256")
        lock_equal = emb_lock_bytes == dist_lock_bytes and emb_sha == canonical_sha
        contracts_equal = emb_contracts.is_file() and emb_contracts.read_bytes() == dist_contracts_bytes
        assert lock_equal, f"{repo_label} embedded ontology.lock.json mismatch ({emb_sha} != {canonical_sha})"
        assert contracts_equal, f"{repo_label} embedded contracts.py byte mismatch"
        repos[repo_label] = {
            "embedded": True,
            "bundle_sha256": emb_sha,
            "lock_byte_identical": lock_equal,
            "contracts_byte_identical": contracts_equal,
        }
    return {"canonical_bundle_sha256": canonical_sha, "repos": repos}


def run_shadow_replay(sage_hub: Path | str) -> dict[str, Any]:
    hub = Path(sage_hub).resolve()
    ad_growth_dir = hub / "AD-Growth"
    ad_agent_dir = hub / "AD-Agent"
    if not ad_growth_dir.is_dir() or not ad_agent_dir.is_dir():
        raise FileNotFoundError(f"Expected AD-Growth and AD-Agent under {hub}")

    contracts_mod = load_contracts_module(CONTRACTS_PY)
    lock = contracts_mod.load_locked_ontology(LOCK_JSON)

    case_a = _replay_feishu_bot_hold_isolation(contracts_mod, lock, ad_agent_dir)
    case_b = _replay_tcpl_dual_formula_guard(contracts_mod, lock, ad_growth_dir)
    case_c = _replay_unknown_sku_fail_closed(contracts_mod, lock, ad_growth_dir)
    parity = _check_embedded_bundle_parity(ad_growth_dir, ad_agent_dir)

    return {
        "status": "PASS",
        "domain_id": lock["domain_id"],
        "bundle_sha256": lock["bundle_sha256"],
        "read_only_guarantee": True,
        "embedded_hotwire_parity": parity,
        "case_a_feishu_bot_hold_isolation": case_a,
        "case_b_tcpl_dual_formula_guard": case_b,
        "case_c_unknown_sku_fail_closed": case_c,
    }


def format_markdown_summary(report: dict[str, Any]) -> str:
    ca = report["case_a_feishu_bot_hold_isolation"]
    cb = report["case_b_tcpl_dual_formula_guard"]
    cc = report["case_c_unknown_sku_fail_closed"]
    return "\n".join(
        [
            f"# Shadow Contract Replay Summary (`{report['domain_id']}`)",
            f"- **Handshake**: `{report['status']}` · `bundle_sha256={report['bundle_sha256']}` · `read_only={report['read_only_guarantee']}`",
            f"- **[Case A] 飞书 Bot 阻塞卡隔离**: 总扫描 `{ca['total_cards_scanned']}` 张 (`{ca['status_distribution']}`) | "
            f"旧逻辑入索引 `{ca['legacy_bot_indexed_cards']}` 张（泄漏 `{ca['legacy_leaked_hold_cards']}` 张） -> "
            f"新门禁保留 `{ca['gated_bot_retained_cards']}` 张 + `filtered_items={ca['gated_filtered_hold_cards']}` 张 | "
            f"`gate_verdict={ca['_provenance']['gate_verdict']}`, `epistemic_verdict={ca['_provenance']['epistemic_verdict']}`",
            f"- **[Case B] M9 TCPL 双公式差集防冒充**: `economics.py` `${cb['formula_a_economics_tcpl_usd']:.2f}` vs "
            f"`budget_constitution.py` `${cb['formula_b_constitution_step1_tcpl_usd']:.2f}` "
            f"(差额 `+${cb['delta_usd']:.2f}` / `+{cb['delta_pct']:.2f}%`) | "
            f"`in_todo_confirm_blockers={cb['in_todo_confirm_blockers']}`, `enforced_single_truth_blocked={cb['enforced_single_truth_blocked']}`",
            f"- **[Case C] 未知 SKU Fail-Closed**: 输入 `{cc['input_sku']}` | "
            f"旧逻辑静默回落 `{cc['legacy_economics_silent_fallback']}`/`{cc['legacy_preflight_and_constitution_silent_fallback']}` -> "
            f"新门禁 `gate_verdict={cc['gated_verdict']}`, `epistemic_verdict={cc['epistemic_verdict']}`, `error_code={cc['error_code']}`",
        ]
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Read-only shadow contract replay for ad_performance_attribution.")
    parser.add_argument("--sage-hub", required=True, help="Path to SAGE_HUB containing AD-Growth and AD-Agent")
    parser.add_argument("--format", choices=("both", "markdown", "json"), default="both")
    args = parser.parse_args(argv)

    try:
        report = run_shadow_replay(args.sage_hub)
    except FileNotFoundError as exc:
        print(f"PRECONDITION_UNMET: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:
        print(f"SHADOW_REPLAY_FAILED: {exc}", file=sys.stderr)
        return 1

    if args.format in {"both", "markdown"}:
        print(format_markdown_summary(report))
    if args.format == "both":
        print("\n--- JSON PAYLOAD ---")
    if args.format in {"both", "json"}:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
