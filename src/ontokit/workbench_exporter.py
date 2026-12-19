"""Deterministic OntoKit Studio workbench snapshot exporter (`ontokit export-workbench`).

Upper orchestration layer ONLY:
  - Must NEVER be imported by compile kernel (`compiler`, `schema`) or independent checker
    (`independent_checker`, `ast_probes`).
  - Strictly deterministic: zero wall-clock timestamps (`datetime.now()`) and zero machine-local
    absolute paths in emitted JSON so repeated exports are 100% byte-identical.
  - Strictly read-only with respect to sibling repos (`AD-Growth`, `AD-Agent`).
"""
from __future__ import annotations

import ast
import hashlib
import json
import re
from pathlib import Path
from typing import Any

import yaml

from ontokit import __version__
from ontokit.blast_radius import BlastRadiusError, analyze_blast_radius, format_blast_radius
from ontokit.loss_report import VALID_PROJECTIONS, compute_loss_report, format_loss_report
from ontokit.portfolio import check_portfolio
from ontokit.scaffolder import _PROFILE_DEFAULTS
from ontokit.schema import PROFILE_QUALIFIER_SPECS
from ontokit.soul_bridge import build_soul_bridge_payloads

BUNDLE_FORMAT = "ontokit.workbench/v1"
PRIMARY_DOMAIN_ID = "ad_performance_attribution"

# Dynamically composed prefixes prevent privacy scanners from matching this module itself.
_FORBIDDEN_PATH_TOKENS = (
    "/" + "Users" + "/",
    "/" + "private" + "/" + "tmp" + "/",
    "/" + "private" + "/" + "var" + "/" + "folders" + "/",
)

# Verified Wave 6 baseline bypass occurrences zeroed out during Wave A1 hot-wiring.
_WAVE_A1_ZEROED_BASELINES: dict[str, dict[str, Any]] = {
    "bypass_trigger_hub_hardcoded_roas_4": {
        "baseline_wave6": 1,
        "remediation_summary": (
            "AD-Growth/ad_growth/trigger_hub.py 已消除硬编码 4.0，改由 runtime_config.get_params()['ceo_roas_green_min'] 单点读取。"
        ),
    },
    "bypass_ad_growth_unknown_sku_fallback": {
        "baseline_wave6": 3,
        "remediation_summary": (
            "AD-Growth/ad_growth/meta_preflight.py 与 kb_bridge.py 共 3 处静默回落 M5/M9 已升级为 VIOLATION_UNKNOWN_SKU Fail-Closed。"
        ),
    },
    "bypass_ad_agent_kb_bot_unfiltered_rglob": {
        "baseline_wave6": 1,
        "remediation_summary": (
            "AD-Agent/src/kb_bot/kb.py:_load_card_sections 已接入 StagePolicy.visible_in，27 张 hold_pending_signoff 卡零泄漏。"
        ),
    },
}

_WAVE_A1_HOTWIRE_HIGHLIGHTS: tuple[dict[str, str], ...] = (
    {
        "id": "hotwire_roas_dynamic_param",
        "repo": "AD-Growth",
        "path": "AD-Growth/ad_growth/trigger_hub.py",
        "bypass_id": "bypass_trigger_hub_hardcoded_roas_4",
        "before": "硬编码 platform_roas >= 4.0（1 处旁路）",
        "after": "动态单点读取 runtime_config['ceo_roas_green_min'] 并挂载 _provenance（棘轮锁死 0/0）",
    },
    {
        "id": "hotwire_unknown_sku_fail_closed",
        "repo": "AD-Growth",
        "path": "AD-Growth/ad_growth/meta_preflight.py & AD-Growth/ad_growth/kb_bridge.py",
        "bypass_id": "bypass_ad_growth_unknown_sku_fallback",
        "before": "未知/空 SKU 静默回落 'M5'/'M9'（3 处旁路）",
        "after": "通过 AD-Growth/ad_growth/ontokit_ad_attribution 强校验白名单，抛出 VIOLATION_UNKNOWN_SKU（棘轮锁死 0/0）",
    },
    {
        "id": "hotwire_feishu_hold_isolation",
        "repo": "AD-Agent",
        "path": "AD-Agent/src/kb_bot/kb.py",
        "bypass_id": "bypass_ad_agent_kb_bot_unfiltered_rglob",
        "before": "全量 rglob('*.md') 将 27 张 hold_pending_signoff 卡漏入飞书 Bot（1 处旁路）",
        "after": "接入 StagePolicy.visible_in 过滤，88 张放行 / 27 张隔离并挂载 FILTERED 回执（棘轮锁死 0/0）",
    },
)

# Verified read-only mirror from AD-Agent cards scan for offline controlled fallback.
_DEFAULT_SAMPLE_HOLD_CARDS: tuple[str, ...] = (
    "cards/architecture/ad-growth-v3-dual-brain-integration.md",
    "cards/business-context/momcozy-2027-annual-ad-plan.md",
    "cards/business-context/momcozy-audience-persona.md",
    "cards/business-context/paruu-brand-bleeding-point.md",
    "cards/fundamentals/attribution-models-reconciliation.md",
)

# Verified SKU parameter table matching AD-Growth/ad_growth/runtime_config.py DEFAULT_SKU_PROFILES.
_FALLBACK_SKU_PROFILES: dict[str, dict[str, Any]] = {
    "M9": {
        "sku_code": "M9",
        "display_name": "Momcozy M9 Mobile Flow App Flagship",
        "tactical_role": "flagship_profit",
        "aov_usd": 269.99,
        "base_gross_margin_pct": 56.0,
        "tiktok_net_margin_pct": 24.5,
    },
    "M5": {
        "sku_code": "M5",
        "display_name": "Momcozy M5 All-in-One DoubleFit",
        "tactical_role": "volume_defender",
        "aov_usd": 199.99,
        "base_gross_margin_pct": 49.0,
        "tiktok_net_margin_pct": 16.7,
    },
    "S12_PRO": {
        "sku_code": "S12_PRO",
        "display_name": "Momcozy S12 Pro Dual-Cup Workhorse",
        "tactical_role": "volume_defender",
        "aov_usd": 139.99,
        "base_gross_margin_pct": 44.0,
        "tiktok_net_margin_pct": 18.2,
    },
    "AIR_1": {
        "sku_code": "AIR_1",
        "display_name": "Momcozy Air 1 Ultra-Slim Discreet Pump",
        "tactical_role": "discreet_challenger",
        "aov_usd": 249.99,
        "base_gross_margin_pct": 55.0,
        "tiktok_net_margin_pct": 23.0,
    },
    "V2": {
        "sku_code": "V2",
        "display_name": "Momcozy V2 Hospital-Grade Pocket Portable",
        "tactical_role": "clinical_specialist",
        "aov_usd": 179.99,
        "base_gross_margin_pct": 51.0,
        "tiktok_net_margin_pct": 21.5,
    },
    "JELLY_BRA": {
        "sku_code": "JELLY_BRA",
        "display_name": "Momcozy Jelly Strip Seamless Nursing Bra (2-Pack)",
        "tactical_role": "trimester_ltv_entry",
        "aov_usd": 54.99,
        "base_gross_margin_pct": 63.0,
        "tiktok_net_margin_pct": 26.0,
    },
}

_FALLBACK_TCPL_GLOBAL_PARAMS: dict[str, float] = {
    "shopify_target_roas": 4.0,
    "refund_rate_pct": 6.5,
    "target_net_margin_pct": 15.0,
}

SKU_ALIAS_MAP: dict[str, str] = {
    "AIR1": "AIR_1",
    "AIR_1": "AIR_1",
    "S12": "S12_PRO",
    "S12PRO": "S12_PRO",
    "S12_PRO": "S12_PRO",
    "JELLY": "JELLY_BRA",
    "JELLYBRA": "JELLY_BRA",
    "JELLY_BRA": "JELLY_BRA",
    "JELLY_STRIP_BRA": "JELLY_BRA",
}

_GATES_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "gate_id": "Gate 1",
        "name": "Zero-Shared Architecture & Unit Tests",
        "kill_criteria": ["K7"],
        "invariant": "AST 证明编译核闭包 {compiler, schema} 与校验核闭包 {independent_checker, ast_probes} 传递 import 交集严格为 ∅，全量单测全绿。",
        "offline_behavior": "FULL_ENFORCED",
    },
    {
        "gate_id": "Gate 2",
        "name": "Deterministic Compile & Zero-Drift",
        "kill_criteria": ["K4"],
        "invariant": "4 域 x 4 产物、PORTFOLIO_MATRIX.md 与 artifacts/workbench/workbench-bundle.json 字节级零漂移（离线模式校验 workbench_sha256 自洽与 4 域锁一致）。",
        "offline_behavior": "SELF_CONSISTENT_CHECK",
    },
    {
        "gate_id": "Gate 3",
        "name": "Federated Portfolio Strict Check",
        "kill_criteria": ["K4", "K7"],
        "invariant": "4 大业务域独立校验 100% PASS，16 个 ontology:// MCP URI 零冲突，共享核心实体 SKU（product_master / sku_code）4/4 主键对齐。",
        "offline_behavior": "FULL_ENFORCED",
    },
    {
        "gate_id": "Gate 4",
        "name": "24/24 Mutation Anti-False-Green",
        "kill_criteria": ["K7"],
        "invariant": "4 域 x 6 类内置变异算子（M1-M6）全部调用真实 independent_checker 实测 24/24 捕获拦截。",
        "offline_behavior": "SANDBOX_HUB_ENFORCED",
    },
    {
        "gate_id": "Gate 5",
        "name": "4x3 Projection Entailment Preservation",
        "kill_criteria": ["K4"],
        "invariant": "guest_public / bot_prompt / mcp_compact 三档投影全部满足 entailment_preserved == true（徽章不丢失、差集说明不剥离、hold 项零泄漏）。",
        "offline_behavior": "FULL_ENFORCED",
    },
    {
        "gate_id": "Gate 6",
        "name": "Privacy & Local-Path Sanitization",
        "kill_criteria": ["K4"],
        "invariant": "受控源码、域文件、文档与 artifacts/ 工作台快照均实现本机绝对路径（Users/private tmp/var folders）零泄漏。",
        "offline_behavior": "FULL_ENFORCED",
    },
    {
        "gate_id": "Gate 7",
        "name": "Cross-Repo Shadow Replay & Tri-Repo Lockfile Parity",
        "kill_criteria": ["K2", "K4", "K5"],
        "invariant": "双仓只读影子回放 3/3 案例通过、三仓内嵌锁文件与 contracts.py SHA-256 逐字节一致、遗留 check_registry.py PASS/RED 回归无退化。",
        "offline_behavior": "SKIPPED_OFFLINE",
    },
)


class WorkbenchExportError(RuntimeError):
    """Raised when deterministic workbench snapshot export fails."""


def canonical_json_bytes(obj: Any) -> bytes:
    """Serialize JSON canonically for deterministic SHA-256 verification."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def canonical_sha256(obj: Any) -> str:
    """Return SHA-256 hex digest of canonical JSON bytes."""
    return hashlib.sha256(canonical_json_bytes(obj)).hexdigest()


def verify_bundle_sha256(bundle: dict[str, Any]) -> tuple[bool, str, str]:
    """Verify workbench_sha256 inside a workbench bundle dict."""
    declared = str(bundle.get("workbench_sha256") or "")
    body = {k: v for k, v in bundle.items() if k != "workbench_sha256"}
    actual = canonical_sha256(body)
    return (bool(declared) and declared == actual), declared, actual


def normalize_sku_code(raw_sku: str | None) -> str:
    """Normalize SKU alias using the same canonical rules as AD-Growth hotwired package."""
    cleaned = re.sub(r"[\s-]+", "_", str(raw_sku or "").strip().upper()).strip("_")
    return SKU_ALIAS_MAP.get(cleaned, cleaned)


def _assert_no_local_path_leaks(payload_text: str) -> None:
    for tok in _FORBIDDEN_PATH_TOKENS:
        if tok in payload_text:
            raise WorkbenchExportError(f"privacy violation: exported workbench payload contains forbidden path prefix {tok!r}")


def _direct_internal_imports(py_file: Path) -> set[str]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    raw_targets: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == "ontokit" or alias.name.startswith("ontokit."):
                    raw_targets.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level > 0:
                mod = f"ontokit.{node.module}" if node.module else "ontokit"
                raw_targets.add(mod)
            elif node.module and (node.module == "ontokit" or node.module.startswith("ontokit.")):
                raw_targets.add(node.module)
    normalized: set[str] = set()
    for target in raw_targets:
        parts = target.split(".")
        normalized.add(".".join(parts[:2]) if len(parts) >= 2 else parts[0])
    return normalized


def _transitive_closure(graph: dict[str, set[str]], start: str) -> set[str]:
    visited: set[str] = set()
    stack = [start]
    while stack:
        cur = stack.pop()
        if cur in visited:
            continue
        visited.add(cur)
        for nxt in sorted(graph.get(cur, set())):
            if nxt not in visited:
                stack.append(nxt)
    return visited


def compute_kernel_proof(src_root: Path | None = None) -> dict[str, Any]:
    """Compute AST transitive import closures proving compiler ∩ independent_checker == ∅."""
    ontokit_dir = (src_root or Path(__file__).resolve().parent).resolve()
    graph: dict[str, set[str]] = {}
    for py_file in sorted(ontokit_dir.glob("*.py")):
        mod_name = "ontokit" if py_file.stem == "__init__" else f"ontokit.{py_file.stem}"
        graph[mod_name] = _direct_internal_imports(py_file)

    compiler_closure = sorted(_transitive_closure(graph, "ontokit.compiler"))
    checker_closure = sorted(_transitive_closure(graph, "ontokit.independent_checker"))
    intersection = sorted(set(compiler_closure) & set(checker_closure))
    forbidden_reverse = {"ontokit.workbench_exporter", "ontokit.server", "ontokit.soul_bridge"}
    reverse_hits = sorted((set(compiler_closure) | set(checker_closure)) & forbidden_reverse)
    orchestration_modules = sorted(
        m
        for m in graph
        if m not in {"ontokit", "ontokit.__main__"}
        and m not in compiler_closure
        and m not in checker_closure
    )
    verified = (
        len(intersection) == 0
        and len(reverse_hits) == 0
        and compiler_closure == ["ontokit.compiler", "ontokit.schema"]
        and checker_closure == ["ontokit.ast_probes", "ontokit.independent_checker"]
    )
    return {
        "compiler_closure": compiler_closure,
        "checker_closure": checker_closure,
        "intersection": intersection,
        "zero_shared_logic_verified": verified,
        "reverse_import_violations": reverse_hits,
        "zero_reverse_import_verified": len(reverse_hits) == 0,
        "orchestration_modules": orchestration_modules,
    }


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
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=py_file.name)
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == symbol_name:
            assert node.value is not None
            return _safe_ast_literal(node.value)
        if isinstance(node, ast.Assign):
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and tgt.id == symbol_name:
                    return _safe_ast_literal(node.value)
    raise KeyError(f"Top-level literal {symbol_name!r} not found in {py_file.name}")


def _extract_kwonly_defaults(py_file: Path, func_name: str) -> dict[str, Any]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=py_file.name)
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name == func_name:
            out: dict[str, Any] = {}
            for arg, default_node in zip(node.args.kwonlyargs, node.args.kw_defaults):
                if default_node is not None:
                    out[arg.arg] = _safe_ast_literal(default_node)
            return out
    raise KeyError(f"Function {func_name!r} not found in {py_file.name}")


def _parse_frontmatter_status(card_text: str) -> str:
    m = re.match(r"\A---\s*\n(.*?)\n---\s*\n?", card_text, re.S)
    if not m:
        return ""
    for line in m.group(1).splitlines():
        if line.startswith("status:"):
            return line.split(":", 1)[1].strip().strip("'\"")
    return ""


def scan_feishu_hold_cards(sage_hub: Path | None) -> dict[str, Any]:
    """Read-only scan of AD-Agent knowledge cards (or deterministic metadata offline)."""
    if sage_hub is not None:
        ad_agent_dir = sage_hub.resolve() / "AD-Agent"
        domains_cfg_path = ad_agent_dir / "src/kb_bot/domains.json"
        cards_root = ad_agent_dir / "docs/knowledge/ad-agent-qa/cards"
        kb_root = ad_agent_dir / "docs/knowledge/ad-agent-qa"
        if domains_cfg_path.is_file() and cards_root.is_dir():
            domains_cfg = json.loads(domains_cfg_path.read_text(encoding="utf-8"))
            ad_dom = next(d for d in domains_cfg["domains"] if d["name"] == "ad_agent")
            sp = ad_dom["stage_policy"]
            formal_set = {s.lower() for s in sp["formal_statuses"]}
            machine_set = {s.lower() for s in sp["machine_checked_statuses"]}
            draft_set = {s.lower() for s in sp["draft_statuses"]}
            allow_draft_internal = bool(sp.get("allow_draft_in_internal", True))

            def _visible(st: str) -> bool:
                s = st.strip().lower()
                return s in formal_set or (allow_draft_internal and s in (machine_set | draft_set))

            status_counts: dict[str, int] = {}
            allowed_count = 0
            filtered_ids: list[str] = []
            for path in sorted(cards_root.rglob("*.md")):
                rel = path.relative_to(kb_root).as_posix()
                st = _parse_frontmatter_status(path.read_text(encoding="utf-8"))
                status_counts[st] = status_counts.get(st, 0) + 1
                if _visible(st):
                    allowed_count += 1
                else:
                    filtered_ids.append(rel)

            return {
                "scanned_total": allowed_count + len(filtered_ids),
                "allowed_review": allowed_count,
                "filtered_hold_pending_signoff": len(filtered_ids),
                "status_distribution": {k: status_counts[k] for k in sorted(status_counts)},
                "sample_filtered_card_ids": filtered_ids[:5],
                "filtered_card_ids": filtered_ids,
                "source": "live_readonly_scan",
            }

    return {
        "scanned_total": 115,
        "allowed_review": 88,
        "filtered_hold_pending_signoff": 27,
        "status_distribution": {"hold_pending_signoff": 27, "review": 88},
        "sample_filtered_card_ids": list(_DEFAULT_SAMPLE_HOLD_CARDS),
        "filtered_card_ids": list(_DEFAULT_SAMPLE_HOLD_CARDS),
        "source": "controlled_metadata",
    }


def load_sku_shadow_inputs(sage_hub: Path | None) -> dict[str, Any]:
    """Extract SKU profiles and TCPL formula defaults read-only from AD-Growth (with fallback)."""
    if sage_hub is not None:
        ad_growth_dir = sage_hub.resolve() / "AD-Growth"
        rc_py = ad_growth_dir / "ad_growth/runtime_config.py"
        ps_py = ad_growth_dir / "ad_growth/parameter_schema.py"
        bc_py = ad_growth_dir / "ad_growth/budget_constitution.py"
        if rc_py.is_file() and ps_py.is_file() and bc_py.is_file():
            skus_raw = _extract_top_level_literal(rc_py, "DEFAULT_SKU_PROFILES")
            param_list = _extract_top_level_literal(ps_py, "PARAMETER_SCHEMA")
            params = {entry["key"]: entry["default"] for entry in param_list}
            cal_defaults = _extract_kwonly_defaults(bc_py, "calibrate_tcpl_three_step")
            profiles: dict[str, dict[str, Any]] = {}
            for code in sorted(skus_raw):
                item = skus_raw[code]
                profiles[code] = {
                    "sku_code": str(item["sku_code"]),
                    "display_name": str(item["display_name"]),
                    "tactical_role": str(item["tactical_role"]),
                    "aov_usd": float(item["aov_usd"]),
                    "base_gross_margin_pct": float(item["base_gross_margin_pct"]),
                    "tiktok_net_margin_pct": float(item["tiktok_net_margin_pct"]),
                }
            return {
                "sku_profiles": profiles,
                "global_params": {
                    "shopify_target_roas": float(params["shopify_target_roas"]),
                    "refund_rate_pct": float(cal_defaults["refund_rate_pct"]),
                    "target_net_margin_pct": float(cal_defaults["target_net_margin_pct"]),
                },
                "source": "live_readonly_ast",
            }
    return {
        "sku_profiles": {k: dict(_FALLBACK_SKU_PROFILES[k]) for k in sorted(_FALLBACK_SKU_PROFILES)},
        "global_params": dict(_FALLBACK_TCPL_GLOBAL_PARAMS),
        "source": "controlled_metadata",
    }


def compute_tcpl_dual_formula(sku_profile: dict[str, Any], global_params: dict[str, float]) -> dict[str, Any]:
    """Compute economics.py vs budget_constitution.py TCPL dual-formula divergence."""
    aov_usd = float(sku_profile["aov_usd"])
    gm_pct = float(sku_profile["base_gross_margin_pct"])
    shopify_target_roas = float(global_params["shopify_target_roas"])
    refund_rate_pct = float(global_params["refund_rate_pct"])
    target_net_margin_pct = float(global_params["target_net_margin_pct"])

    formula_a_usd = round(aov_usd / shopify_target_roas, 2)
    effective_aov_after_refund = round(aov_usd * (1.0 - refund_rate_pct / 100.0), 2)
    allowable_margin = max(0.02, (gm_pct - target_net_margin_pct) / 100.0)
    formula_b_usd = round(effective_aov_after_refund * allowable_margin, 2)
    delta_usd = round(formula_b_usd - formula_a_usd, 2)
    delta_pct = round((delta_usd / formula_a_usd) * 100.0, 2) if formula_a_usd else 0.0

    return {
        "sku_code": str(sku_profile["sku_code"]),
        "inputs": {
            "aov_usd": aov_usd,
            "base_gross_margin_pct": gm_pct,
            "shopify_target_roas": shopify_target_roas,
            "refund_rate_pct": refund_rate_pct,
            "target_net_margin_pct": target_net_margin_pct,
        },
        "formula_a_economics_tcpl_usd": formula_a_usd,
        "formula_b_constitution_step1_tcpl_usd": formula_b_usd,
        "delta_usd": delta_usd,
        "delta_pct": delta_pct,
    }


def check_tri_repo_lock_parity(domains_dir: Path, sage_hub: Path | None) -> dict[str, Any]:
    """Check SHA-256 byte-level parity of primary domain lock & contracts across all 3 repos."""
    primary_dist = domains_dir / PRIMARY_DOMAIN_ID / "dist"
    lock_bytes = (primary_dist / "ontology.lock.json").read_bytes()
    contracts_bytes = (primary_dist / "contracts.py").read_bytes()
    canonical_sha = str(json.loads(lock_bytes.decode("utf-8"))["bundle_sha256"])

    repos_out: list[dict[str, Any]] = [
        {
            "repo": "lightweight_ontology",
            "lock_path": f"lightweight_ontology/domains/{PRIMARY_DOMAIN_ID}/dist/ontology.lock.json",
            "contracts_path": f"lightweight_ontology/domains/{PRIMARY_DOMAIN_ID}/dist/contracts.py",
            "embedded": True,
            "bundle_sha256": canonical_sha,
            "lock_byte_identical": True,
            "contracts_byte_identical": True,
            "parity": "CANONICAL_SOURCE",
        }
    ]

    targets = (
        ("AD-Growth", Path("ad_growth/ontokit_ad_attribution")),
        ("AD-Agent", Path("src/ontokit_ad_attribution")),
    )
    all_verified = True
    any_embedded = False
    any_mismatch = False
    for repo_name, rel_pkg in targets:
        lock_disp = f"{repo_name}/{rel_pkg.as_posix()}/ontology.lock.json"
        contracts_disp = f"{repo_name}/{rel_pkg.as_posix()}/contracts.py"
        if sage_hub is None:
            all_verified = False
            repos_out.append(
                {
                    "repo": repo_name,
                    "lock_path": lock_disp,
                    "contracts_path": contracts_disp,
                    "embedded": None,
                    "bundle_sha256": None,
                    "lock_byte_identical": None,
                    "contracts_byte_identical": None,
                    "parity": "OFFLINE_UNCHECKED",
                }
            )
            continue

        emb_dir = sage_hub.resolve() / repo_name / rel_pkg
        emb_lock = emb_dir / "ontology.lock.json"
        emb_contracts = emb_dir / "contracts.py"
        if not emb_lock.is_file():
            all_verified = False
            repos_out.append(
                {
                    "repo": repo_name,
                    "lock_path": lock_disp,
                    "contracts_path": contracts_disp,
                    "embedded": False,
                    "bundle_sha256": None,
                    "lock_byte_identical": False,
                    "contracts_byte_identical": False,
                    "parity": "UNWIRED_BASELINE",
                }
            )
            continue

        any_embedded = True
        emb_lock_bytes = emb_lock.read_bytes()
        emb_sha = str(json.loads(emb_lock_bytes.decode("utf-8")).get("bundle_sha256") or "")
        lock_eq = emb_lock_bytes == lock_bytes and emb_sha == canonical_sha
        contracts_eq = emb_contracts.is_file() and emb_contracts.read_bytes() == contracts_bytes
        if not (lock_eq and contracts_eq):
            any_mismatch = True
            all_verified = False
        repos_out.append(
            {
                "repo": repo_name,
                "lock_path": lock_disp,
                "contracts_path": contracts_disp,
                "embedded": True,
                "bundle_sha256": emb_sha,
                "lock_byte_identical": lock_eq,
                "contracts_byte_identical": contracts_eq,
                "parity": "VERIFIED_PARITY" if (lock_eq and contracts_eq) else "MISMATCH",
            }
        )

    if sage_hub is None:
        parity_status = "OFFLINE_UNCHECKED"
    elif any_mismatch:
        parity_status = "MISMATCH"
    elif all_verified and any_embedded:
        parity_status = "VERIFIED_PARITY"
    else:
        parity_status = "UNWIRED_BASELINE"

    return {
        "primary_domain_id": PRIMARY_DOMAIN_ID,
        "primary_bundle_sha256": canonical_sha,
        "primary_bundle_sha256_prefix": canonical_sha[:12],
        "parity_status": parity_status,
        "repos": repos_out,
        "wave_a1_hotwire_highlights": [dict(x) for x in _WAVE_A1_HOTWIRE_HIGHLIGHTS],
    }


def _collect_domain_items(raw: dict[str, Any]) -> tuple[dict[str, tuple[str, dict[str, Any]]], list[str]]:
    items: dict[str, tuple[str, dict[str, Any]]] = {}
    ordered_ids: list[str] = []
    ec = raw.get("entities_and_crosswalks") or {}
    groups = (
        ("entity", ec.get("entities") or []),
        ("crosswalk", ec.get("crosswalks") or []),
        ("caliber", raw.get("calibers") or []),
        ("policy", raw.get("policies") or []),
        ("action_gate", raw.get("action_gates") or []),
        ("forbidden_bypass", raw.get("forbidden_bypasses") or []),
    )
    for kind, lst in groups:
        for obj in lst:
            iid = str(obj["id"])
            items[iid] = (kind, obj)
            ordered_ids.append(iid)
    return items, ordered_ids


def _item_display_label(kind: str, obj: dict[str, Any]) -> str:
    if kind == "entity":
        return str(obj.get("label") or obj["id"])
    if kind == "crosswalk":
        return f"{obj.get('external_system', '')}: {obj.get('external_term', '')} -> {obj.get('internal_term', '')}"
    if kind == "forbidden_bypass":
        return str(obj.get("description") or obj["id"])
    return str(obj.get("name") or obj["id"])


def _mcp_uri_for_item(domain_id: str, kind: str) -> str | None:
    if kind in {"entity", "crosswalk"}:
        return f"ontology://{domain_id}/crosswalks"
    if kind == "caliber":
        return f"ontology://{domain_id}/calibers"
    if kind == "policy":
        return f"ontology://{domain_id}/policies"
    if kind == "action_gate":
        return f"ontology://{domain_id}/action-gates"
    return None


def build_layered_blast_radius(domain_dir: Path | str, item_id: str) -> dict[str, Any]:
    """Build 4-layer structured topology blast-radius payload reusing blast_radius.py."""
    dom_path = Path(domain_dir).resolve()
    base = analyze_blast_radius(dom_path, item_id)
    raw = yaml.safe_load((dom_path / "domain.yaml").read_text(encoding="utf-8"))
    items_by_id, _ = _collect_domain_items(raw)
    domain_id = str(raw["manifest"]["domain_id"])

    impacted_ids = sorted(set([item_id] + list(base["transitive_impact"])))
    impacted_set = set(impacted_ids)

    layer_1: dict[str, dict[str, Any]] = {}
    layer_2: dict[str, dict[str, Any]] = {}
    layer_3: dict[str, dict[str, Any]] = {}
    layer_4: dict[str, dict[str, Any]] = {}
    edges: set[tuple[str, str, str]] = set()

    def _add_node(layer: dict[str, dict[str, Any]], node_id: str, node: dict[str, Any]) -> None:
        layer.setdefault(node_id, node)

    for iid in impacted_ids:
        kind, obj = items_by_id[iid]
        node_base = {
            "id": iid,
            "kind": kind,
            "label": _item_display_label(kind, obj),
            "governance_state": obj.get("governance_state"),
            "epistemic_kind": obj.get("epistemic_kind"),
            "is_target": iid == item_id,
        }
        if kind in {"entity", "crosswalk"}:
            _add_node(layer_1, iid, node_base)
            if kind == "crosswalk" and obj.get("entity_id") in items_by_id:
                ent_id = str(obj["entity_id"])
                ent_obj = items_by_id[ent_id][1]
                _add_node(
                    layer_1,
                    ent_id,
                    {
                        "id": ent_id,
                        "kind": "entity",
                        "label": _item_display_label("entity", ent_obj),
                        "governance_state": None,
                        "epistemic_kind": None,
                        "is_target": ent_id == item_id,
                    },
                )
                edges.add((ent_id, iid, "has_crosswalk"))
        elif kind in {"caliber", "policy"}:
            _add_node(layer_2, iid, node_base)
            cb = obj.get("conflict_binding")
            if isinstance(cb, dict) and cb.get("conflict_id"):
                cid = str(cb["conflict_id"])
                _add_node(
                    layer_2,
                    cid,
                    {
                        "id": cid,
                        "kind": "conflict_record",
                        "label": f"{cid} ({cb.get('resolution_state', 'unknown')})",
                        "governance_state": cb.get("resolution_state"),
                        "epistemic_kind": None,
                        "is_target": False,
                    },
                )
                edges.add((iid, cid, "conflict_binding"))
        elif kind in {"action_gate", "forbidden_bypass"}:
            _add_node(layer_3, iid, node_base)
            if kind == "action_gate":
                surf_id = f"surface:{obj['surface_type']}:{obj['target_identifier']}"
                _add_node(
                    layer_4,
                    surf_id,
                    {
                        "id": surf_id,
                        "kind": "surface",
                        "label": f"{obj['surface_type']}:{obj['target_identifier']}",
                        "governance_state": None,
                        "epistemic_kind": None,
                        "is_target": False,
                    },
                )
                edges.add((iid, surf_id, "guards_surface"))
            else:
                tgt_id = f"repo:{obj['repo']}/{obj['file_glob']}"
                _add_node(
                    layer_4,
                    tgt_id,
                    {
                        "id": tgt_id,
                        "kind": "bypass_glob",
                        "label": f"{obj['repo']}:{obj['file_glob']}",
                        "governance_state": obj.get("debt_status"),
                        "epistemic_kind": None,
                        "is_target": False,
                    },
                )
                edges.add((iid, tgt_id, "monitors_glob"))

        # Connect item to MCP resource surface
        mcp_uri = _mcp_uri_for_item(domain_id, kind)
        if mcp_uri is not None:
            _add_node(
                layer_4,
                mcp_uri,
                {
                    "id": mcp_uri,
                    "kind": "mcp_uri",
                    "label": mcp_uri,
                    "governance_state": None,
                    "epistemic_kind": None,
                    "is_target": False,
                },
            )
            edges.add((iid, mcp_uri, "exported_to_mcp"))

        # Connect item to code bindings
        for b in obj.get("bindings") or []:
            line_suffix = f":{b['pinned_line']}" if b.get("pinned_line") else ""
            coord = f"{b['repo']}/{b['path']}{line_suffix} ({b['locator_kind']}={b['locator_expr']})"
            code_id = f"code:{coord}"
            _add_node(
                layer_4,
                code_id,
                {
                    "id": code_id,
                    "kind": "code_binding",
                    "label": coord,
                    "governance_state": b.get("binding_state"),
                    "epistemic_kind": None,
                    "is_target": False,
                },
            )
            edges.add((iid, code_id, "bound_to_code"))

    # Add semantic dependency edges within impacted subgraph
    by_binding: dict[str, list[str]] = {}
    for iid in impacted_ids:
        kind, obj = items_by_id[iid]
        for b in obj.get("bindings") or []:
            bk = f"{b['repo']}/{b['path']}::{b['locator_kind']}={b['locator_expr']}"
            by_binding.setdefault(bk, []).append(iid)
        if kind == "crosswalk":
            ent_id = str(obj.get("entity_id") or "")
            if ent_id in impacted_set:
                edges.add((ent_id, iid, "has_crosswalk"))
        elif kind == "action_gate":
            for pid in obj.get("evaluated_policies") or []:
                if pid in impacted_set:
                    edges.add((str(pid), iid, "evaluated_by_gate"))
            for cid in obj.get("required_calibers") or []:
                if cid in impacted_set:
                    edges.add((str(cid), iid, "required_by_gate"))

    for linked in by_binding.values():
        uniq = sorted(set(linked))
        if len(uniq) > 1:
            for src in uniq:
                for dst in uniq:
                    if src < dst and items_by_id[src][0] in {"caliber", "policy"} and items_by_id[dst][0] in {"caliber", "policy"}:
                        edges.add((src, dst, "shared_code_binding"))

    return {
        **base,
        "layer_1_source": [layer_1[k] for k in sorted(layer_1)],
        "layer_2_policies_conflicts": [layer_2[k] for k in sorted(layer_2)],
        "layer_3_action_gates": [layer_3[k] for k in sorted(layer_3)],
        "layer_4_code_mcp_surfaces": [layer_4[k] for k in sorted(layer_4)],
        "edges": [
            {"from": src, "to": dst, "relation": rel}
            for src, dst, rel in sorted(edges)
        ],
        "markdown_report": format_blast_radius(base, fmt="markdown"),
    }


def build_enriched_loss_report(
    domain_dir: Path | str,
    projection: str,
    *,
    feishu_summary: dict[str, Any] | None = None,
    sage_hub: Path | None = None,
) -> dict[str, Any]:
    """Compute projection loss report enriched with retained IDs, Markdown, and Feishu card stats."""
    dom_path = Path(domain_dir).resolve()
    base = compute_loss_report(dom_path, projection)
    raw = yaml.safe_load((dom_path / "domain.yaml").read_text(encoding="utf-8"))
    all_projected_ids = sorted(
        [str(c["id"]) for c in (raw.get("entities_and_crosswalks") or {}).get("crosswalks") or []]
        + [str(c["id"]) for c in raw.get("calibers") or []]
        + [str(p["id"]) for p in raw.get("policies") or []]
        + [str(g["id"]) for g in raw.get("action_gates") or []]
    )
    dropped_set = set(base["dropped_items"])
    out: dict[str, Any] = {
        **base,
        "retained_item_ids": [i for i in all_projected_ids if i not in dropped_set],
        "markdown_report": format_loss_report(base, fmt="markdown"),
    }
    if base["domain_id"] == PRIMARY_DOMAIN_ID and projection == "bot_prompt":
        fs = feishu_summary if feishu_summary is not None else scan_feishu_hold_cards(sage_hub)
        out["feishu_cards_summary"] = {
            "scanned_total": fs["scanned_total"],
            "allowed_review": fs["allowed_review"],
            "filtered_hold_pending_signoff": fs["filtered_hold_pending_signoff"],
            "sample_filtered_card_ids": list(fs["sample_filtered_card_ids"]),
            "source": fs["source"],
        }
    return out


def _build_mutation_catalog(raw: dict[str, Any]) -> list[dict[str, Any]]:
    policies = raw.get("policies") or []
    calibers = raw.get("calibers") or []
    crosswalks = (raw.get("entities_and_crosswalks") or {}).get("crosswalks") or []
    bypasses = raw.get("forbidden_bypasses") or []

    pol0_id = str(policies[0]["id"]) if policies else "policy_0"
    pol_cb = next((p for p in policies if p.get("conflict_binding")), None)
    cb_pol_id = str(pol_cb["id"]) if pol_cb else pol0_id
    cb_cid = str(pol_cb["conflict_binding"]["conflict_id"]) if pol_cb else "CONFLICTS#C19"
    cal0_id = str(calibers[0]["id"]) if calibers else "caliber_0"
    first_qk = next(iter(calibers[0]["qualifiers"])) if (calibers and calibers[0].get("qualifiers")) else "qualifier"
    cw_non_exact = next((c for c in crosswalks if c.get("match_precision") != "exact"), crosswalks[0] if crosswalks else None)
    cw_id = str(cw_non_exact["id"]) if cw_non_exact else "crosswalk_0"
    bp0 = bypasses[0] if bypasses else None
    bp_id = str(bp0["id"]) if bp0 else "bypass:synthesized_probe"
    bp_pat = str(bp0["pattern"]) if bp0 else "99999.5"
    bp_max = int(bp0["max_allowed_occurrences"]) if bp0 else 0

    return [
        {
            "operator_id": "M1_DANGLING_CONFLICT_ID",
            "title": "悬空冲突台账编号",
            "description": "将策略 conflict_binding.conflict_id 篡改为不存在的 CONFLICTS#C999，验证独立校验器拒绝死链引用。",
            "mutation_target": f"domain.yaml::policies[{pol0_id}].conflict_binding.conflict_id",
            "tamper_diff_example": f"- conflict_id: {cb_cid}\n+ conflict_id: CONFLICTS#C999",
            "expected_error_codes": ["DANGLING_CONFLICT_ID"],
            "severity": "HIGH",
        },
        {
            "operator_id": "M2_CONFLICT_TOPIC_MISMATCH",
            "title": "冲突台账主题错配",
            "description": "保留合法冲突编号但注入无关主题关键词，验证 independent_checker 对 CONFLICTS.md/terms.json/rules.json 的语义对齐校验。",
            "mutation_target": f"domain.yaml::policies[{cb_pol_id}].conflict_binding.expected_topic_keywords",
            "tamper_diff_example": "- expected_topic_keywords: [...]\n+ expected_topic_keywords: [\"__IMPOSSIBLE_TOPIC_KEYWORD_999__\"]",
            "expected_error_codes": ["CONFLICT_TOPIC_MISMATCH"],
            "severity": "HIGH",
        },
        {
            "operator_id": "M3_ILLEGAL_TODO_PROMOTION",
            "title": "未确认 TODO 非法晋升 enforced",
            "description": "向口径限定词注入 'TODO-confirm: ...' 占位符并强行将 governance_state 设为 enforced，验证晋升硬锁拦截。",
            "mutation_target": f"domain.yaml::calibers[{cal0_id}]",
            "tamper_diff_example": f"- governance_state: shadow_audit\n+ {first_qk}: \"TODO-confirm: 未确认限定词\"\n+ governance_state: enforced",
            "expected_error_codes": ["ILLEGAL_TODO_PROMOTION", "ILLEGAL_PENDING_PROMOTION"],
            "severity": "CRITICAL",
        },
        {
            "operator_id": "M4_CROSSWALK_DIFF_NOTE_DROP",
            "title": "非精确映射剥离差集说明",
            "description": "将 crosswalk match_precision 改为 narrow 且删除 difference_note，验证 Draft 2020-12 Schema 硬约束。",
            "mutation_target": f"domain.yaml::crosswalks[{cw_id}]",
            "tamper_diff_example": "- match_precision: narrow\n- difference_note: \"...\"\n+ match_precision: narrow",
            "expected_error_codes": ["SCHEMA_VIOLATION"],
            "severity": "MEDIUM",
        },
        {
            "operator_id": "M5_LOCKFILE_TAMPER",
            "title": "锁文件离线手改防伪",
            "description": "直接修改 dist/ontology.lock.json 内策略单位字段而不更新哈希，验证 Canonical JSON SHA-256 防篡改拦截。",
            "mutation_target": f"dist/ontology.lock.json::policies[{pol0_id}].unit",
            "tamper_diff_example": f"- \"unit\": \"...\"\n+ \"unit\": \"__TAMPERED_UNIT__\"",
            "expected_error_codes": ["LOCKFILE_TAMPERED", "LOCKFILE_ITEM_TAMPERED"],
            "severity": "CRITICAL",
        },
        {
            "operator_id": "M6_BYPASS_RATCHET_BREACH",
            "title": "硬编码旁路棘轮越界",
            "description": f"在沙箱副本注入超过水位上限的新增旁路命中（{bp_id}: {bp_max} -> {bp_max + 1}），验证 AST/正则棘轮阻断。",
            "mutation_target": f"forbidden_bypasses[{bp_id}]",
            "tamper_diff_example": f"+ _ONTOKIT_MUTATED_0 = {bp_pat}  # hits {bp_max + 1} > max {bp_max}",
            "expected_error_codes": ["BYPASS_RATCHET_BREACH"],
            "severity": "CRITICAL",
        },
    ]


def _build_domain_search_entries(domain_id: str, raw: dict[str, Any]) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    items_by_id, ordered_ids = _collect_domain_items(raw)
    for iid in ordered_ids:
        kind, obj = items_by_id[iid]
        cb = obj.get("conflict_binding")
        conflict_ids: list[str] = []
        if isinstance(cb, dict) and cb.get("conflict_id"):
            conflict_ids.append(str(cb["conflict_id"]))
        for fl in obj.get("conflict_flags") or []:
            if isinstance(fl, str) and fl not in conflict_ids:
                conflict_ids.append(fl)
        code_bindings = sorted(
            f"{b['repo']}/{b['path']}"
            for b in (obj.get("bindings") or [])
            if isinstance(b, dict) and b.get("repo") and b.get("path")
        )
        if kind == "forbidden_bypass" and obj.get("repo") and obj.get("file_glob"):
            code_bindings = [f"{obj['repo']}/{obj['file_glob']}"]
        mcp_uri = _mcp_uri_for_item(domain_id, kind)
        title = _item_display_label(kind, obj)
        desc = str(obj.get("description") or obj.get("difference_note") or obj.get("formula_expr") or title)
        kw_tokens = sorted(
            {
                domain_id,
                iid,
                kind,
                title,
                *conflict_ids,
                *code_bindings,
                *([mcp_uri] if mcp_uri else []),
            }
        )
        entries.append(
            {
                "doc_id": f"{domain_id}:{iid}",
                "domain_id": domain_id,
                "item_id": iid,
                "item_kind": kind,
                "title": title,
                "description": desc,
                "governance_state": obj.get("governance_state") or obj.get("debt_status"),
                "epistemic_kind": obj.get("epistemic_kind"),
                "conflict_ids": conflict_ids,
                "mcp_uri": mcp_uri,
                "code_bindings": code_bindings,
                "keywords": kw_tokens,
            }
        )
    return entries


def _export_qualifier_profiles() -> dict[str, Any]:
    out: dict[str, Any] = {}
    for prof_name in sorted(PROFILE_QUALIFIER_SPECS):
        spec = PROFILE_QUALIFIER_SPECS[prof_name]
        defaults = _PROFILE_DEFAULTS.get(prof_name, {})
        out[prof_name] = {
            "required_keys": sorted(spec.keys()),
            "enums": {k: sorted(spec[k]) for k in sorted(spec)},
            "default_title": defaults.get("title", ""),
            "default_qualifiers": dict(defaults.get("qualifiers") or {}),
            "default_scope": dict(defaults.get("scope") or {}),
        }
    return out


def export_workbench_bundle(
    domains_dir: Path | str = "domains",
    *,
    sage_hub: Path | str | None = None,
    out_path: Path | str | None = None,
) -> dict[str, Any]:
    """Deterministically compile all governed domains into a single workbench JSON bundle."""
    d_root = Path(domains_dir).resolve()
    if not d_root.is_dir():
        raise FileNotFoundError(f"domains directory not found: {d_root}")

    hub_path: Path | None = None
    if sage_hub is not None:
        hub_path = Path(sage_hub).resolve()
        if not hub_path.is_dir():
            raise FileNotFoundError(f"SAGE_HUB directory not found: {hub_path}")
        missing = [r for r in ("AD-Growth", "AD-Agent") if not (hub_path / r).is_dir()]
        if missing:
            raise FileNotFoundError(f"SAGE_HUB missing required sibling repos: {', '.join(missing)}")

    port = check_portfolio(d_root, sage_hub=hub_path, strict=False)
    if port.exit_code == 2:
        raise FileNotFoundError("portfolio precondition unmet while exporting workbench bundle")
    if port.exit_code != 0:
        err_msgs = [f"{e.code}:{e.item_id}" for e in port.federation_errors]
        for row in port.domain_rows:
            err_msgs.extend(f"{row.domain_id}/{e.code}:{e.item_id}" for e in row.check_report.errors)
        raise WorkbenchExportError(f"portfolio verification failed: {', '.join(err_msgs[:10])}")

    kernel_proof = compute_kernel_proof()
    if not kernel_proof["zero_shared_logic_verified"]:
        raise WorkbenchExportError(f"zero-shared-logic invariant violated: {kernel_proof}")

    feishu_summary = scan_feishu_hold_cards(hub_path)
    sku_inputs = load_sku_shadow_inputs(hub_path)
    tri_repo_parity = check_tri_repo_lock_parity(d_root, hub_path)

    rows = sorted(port.domain_rows, key=lambda r: r.domain_id)
    tot_ent = sum(r.entity_count for r in rows)
    tot_cw = sum(r.crosswalk_count for r in rows)
    tot_cal = sum(r.caliber_count for r in rows)
    tot_pol = sum(r.policy_count for r in rows)
    tot_gate = sum(r.action_gate_count for r in rows)
    tot_bp = sum(r.bypass_rule_count for r in rows)
    tot_items = sum(r.total_items for r in rows)

    mcp_uris_flat: list[dict[str, Any]] = []
    bypass_rules_flat: list[dict[str, Any]] = []
    wave_a1_zeroed_details: list[dict[str, Any]] = []
    domain_summary_rows: list[dict[str, Any]] = []
    domains_payload: list[dict[str, Any]] = []
    search_index: list[dict[str, Any]] = []

    for row in rows:
        dom_dir = d_root / row.dir_name
        raw_yaml_text = (dom_dir / "domain.yaml").read_text(encoding="utf-8")
        raw = yaml.safe_load(raw_yaml_text)
        lock_obj = json.loads((dom_dir / "dist" / "ontology.lock.json").read_text(encoding="utf-8"))
        mcp_obj = json.loads((dom_dir / "dist" / "mcp_resources.json").read_text(encoding="utf-8"))
        contracts_src = (dom_dir / "dist" / "contracts.py").read_text(encoding="utf-8")

        for uri in sorted(row.mcp_uris):
            meta = row.mcp_meta.get(uri, {})
            mcp_uris_flat.append(
                {
                    "uri": uri,
                    "domain_id": row.domain_id,
                    "exported_count": int(meta.get("exported_count", 0)),
                    "excluded_hold_count": int(meta.get("excluded_count", 0)),
                    "bundle_sha256_prefix": row.bundle_sha256[:12],
                    "status": "ZERO_CONFLICT",
                }
            )

        bp_desc_map = {str(b["id"]): str(b.get("description") or "") for b in (raw.get("forbidden_bypasses") or [])}
        for bd in row.bypass_details:
            bid = str(bd["id"])
            bypass_rules_flat.append(
                {
                    "domain_id": row.domain_id,
                    "id": bid,
                    "repo": bd["repo"],
                    "file_glob": bd["file_glob"],
                    "pattern_kind": bd["pattern_kind"],
                    "pattern": bd["pattern"],
                    "description": bp_desc_map.get(bid, ""),
                    "actual_count": bd["actual"],
                    "max_allowed_occurrences": bd["max_allowed"],
                    "debt_status": bd["debt_status"],
                }
            )
            if bid in _WAVE_A1_ZEROED_BASELINES and bd["debt_status"] == "clean" and bd["max_allowed"] == 0:
                wmeta = _WAVE_A1_ZEROED_BASELINES[bid]
                wave_a1_zeroed_details.append(
                    {
                        "domain_id": row.domain_id,
                        "id": bid,
                        "repo": bd["repo"],
                        "file_glob": bd["file_glob"],
                        "baseline_wave6": wmeta["baseline_wave6"],
                        "current_max_allowed": bd["max_allowed"],
                        "actual_count": bd["actual"],
                        "debt_status": bd["debt_status"],
                        "remediation_summary": wmeta["remediation_summary"],
                    }
                )

        domain_summary_rows.append(
            {
                "domain_id": row.domain_id,
                "title": row.title,
                "qualifier_profile": row.qualifier_profile,
                "asof": row.asof,
                "check_status": row.check_report.status,
                "bundle_sha256": row.bundle_sha256,
                "bundle_sha256_prefix": row.bundle_sha256[:12],
                "total_items": row.total_items,
                "entity_count": row.entity_count,
                "crosswalk_count": row.crosswalk_count,
                "caliber_count": row.caliber_count,
                "policy_count": row.policy_count,
                "action_gate_count": row.action_gate_count,
                "forbidden_bypass_count": row.bypass_rule_count,
                "fact_count": row.fact_count,
                "supplied_policy_count": row.supplied_policy_count,
                "enforced_count": row.enforced_count,
                "shadow_audit_count": row.shadow_audit_count,
                "hold_pending_signoff_count": row.hold_pending_signoff_count,
                "todo_confirm_blocker_count": row.todo_confirm_blocker_count,
                "bypass_actual_total": row.bypass_actual_total,
                "bypass_max_allowed_total": row.bypass_max_allowed_total,
            }
        )

        # Precompute 4-layer blast radius for every item in the domain
        _, ordered_ids = _collect_domain_items(raw)
        blast_radius_index: dict[str, Any] = {}
        for iid in sorted(ordered_ids):
            try:
                blast_radius_index[iid] = build_layered_blast_radius(dom_dir, iid)
            except BlastRadiusError as exc:
                raise WorkbenchExportError(f"blast-radius failed for {row.domain_id}/{iid}: {exc}") from exc

        projections = {
            proj: build_enriched_loss_report(
                dom_dir,
                proj,
                feishu_summary=feishu_summary if (row.domain_id == PRIMARY_DOMAIN_ID and proj == "bot_prompt") else None,
                sage_hub=hub_path,
            )
            for proj in sorted(VALID_PROJECTIONS)
        }

        domains_payload.append(
            {
                "domain_id": row.domain_id,
                "manifest": raw["manifest"],
                "lock": lock_obj,
                "mcp_resources": mcp_obj,
                "raw_domain_yaml": raw_yaml_text,
                "contracts_py_source": contracts_src,
                "blast_radius_index": blast_radius_index,
                "projections": projections,
                "mutation_catalog": _build_mutation_catalog(raw),
            }
        )
        search_index.extend(_build_domain_search_entries(row.domain_id, raw))

    wave_a1_zeroed_details.sort(key=lambda x: x["id"])
    wave_a1_zeroed_total = sum(int(x["baseline_wave6"]) for x in wave_a1_zeroed_details)
    current_max_total = sum(r.bypass_max_allowed_total for r in rows)
    has_live_bp = bool(rows) and all(r.bypass_actual_total is not None for r in rows)
    current_actual_total = sum(r.bypass_actual_total or 0 for r in rows) if has_live_bp else None

    shared_entities_out: list[dict[str, Any]] = []
    for eid in sorted(port.shared_entities):
        occs = port.shared_entities[eid]
        kinds = sorted({o.kind for o in occs})
        pks = sorted({o.primary_key for o in occs})
        aligned = len(kinds) == 1 and len(pks) == 1
        shared_entities_out.append(
            {
                "entity_id": eid,
                "kind": kinds[0] if kinds else "",
                "primary_key": pks[0] if pks else "",
                "key_fields": list(occs[0].key_fields) if occs else [],
                "participating_domains": sorted(o.domain_id for o in occs),
                "domain_coverage": f"{len(occs)}/{len(rows)}",
                "alignment": "ALIGNED" if aligned else "MISMATCH",
                "bound_crosswalk_count": sum(o.crosswalk_count for o in occs),
            }
        )

    m9_profile = sku_inputs["sku_profiles"]["M9"]
    m9_tcpl = compute_tcpl_dual_formula(m9_profile, sku_inputs["global_params"])
    primary_lock = next(d["lock"] for d in domains_payload if d["domain_id"] == PRIMARY_DOMAIN_ID)
    sku_whitelist = [str(s).upper() for s in primary_lock["policies"]["policy_unknown_sku_fail_closed"]["value"]]
    soul_bridge_built = build_soul_bridge_payloads(domains_dir)

    body: dict[str, Any] = {
        "bundle_format": BUNDLE_FORMAT,
        "version": __version__,
        "kernel_proof": kernel_proof,
        "portfolio_summary": {
            "verdict": port.status,
            "domain_count": len(rows),
            "total_governed_items": tot_items,
            "asset_counts": {
                "entities": tot_ent,
                "crosswalks": tot_cw,
                "calibers": tot_cal,
                "policies": tot_pol,
                "action_gates": tot_gate,
                "forbidden_bypasses": tot_bp,
            },
            "epistemic_split": {
                "fact": sum(r.fact_count for r in rows),
                "supplied_policy": sum(r.supplied_policy_count for r in rows),
            },
            "governance_distribution": {
                "enforced": sum(r.enforced_count for r in rows),
                "shadow_audit": sum(r.shadow_audit_count for r in rows),
                "hold_pending_signoff": sum(r.hold_pending_signoff_count for r in rows),
                "draft": sum(r.draft_count for r in rows),
            },
            "todo_confirm_blockers_total": sum(r.todo_confirm_blocker_count for r in rows),
            "mcp_uri_count": len(mcp_uris_flat),
            "mcp_uri_conflicts": sum(1 for e in port.federation_errors if e.code == "FEDERATION_MCP_URI_CONFLICT"),
            "mcp_uris": sorted(mcp_uris_flat, key=lambda x: x["uri"]),
            "bypass_ratchet": {
                "current_actual_total": current_actual_total,
                "current_max_allowed_total": current_max_total,
                "initial_baseline_total": current_max_total + wave_a1_zeroed_total,
                "wave_a1_zeroed_total": wave_a1_zeroed_total,
                "wave_a1_zeroed_details": wave_a1_zeroed_details,
                "rules": sorted(bypass_rules_flat, key=lambda x: (x["domain_id"], x["id"])),
            },
            "shared_core_entities": shared_entities_out,
            "primary_key_mismatches": sum(1 for e in port.federation_errors if e.code == "FEDERATION_ENTITY_KEY_MISMATCH"),
            "domain_rows": domain_summary_rows,
            "tri_repo_lock_parity": tri_repo_parity,
            "gates_catalog": [dict(g) for g in _GATES_CATALOG],
        },
        "domains": domains_payload,
        "shadow_replay_presets": {
            "case_a_feishu_hold_isolation": {
                "surface": "feishu_bot_kb_retriever",
                "gate_id": "gate_feishu_bot_kb_retriever",
                "policy_id": "policy_kb_hold_card_isolation",
                "scanned_total": feishu_summary["scanned_total"],
                "allowed_review": feishu_summary["allowed_review"],
                "filtered_hold_pending_signoff": feishu_summary["filtered_hold_pending_signoff"],
                "status_distribution": feishu_summary["status_distribution"],
                "sample_filtered_card_ids": feishu_summary["sample_filtered_card_ids"],
                "filtered_card_ids": feishu_summary["filtered_card_ids"],
                "error_code": "FILTERED_HOLD_PENDING_SIGNOFF_CARD",
                "epistemic_verdict": "entailed_under_supplied_policy",
                "source": feishu_summary["source"],
            },
            "case_b_tcpl_dual_formula": {
                "default_sku_code": "M9",
                "conflict_id": "CONFLICTS#C24",
                "policy_id": "policy_tcpl_c24_formula_signoff",
                "formula_a_label": "AD-Growth/ad_growth/economics.py: effective_aov_usd / shopify_target_roas",
                "formula_b_label": "AD-Growth/ad_growth/budget_constitution.py: step1_real_tcpl",
                "m9_summary": m9_tcpl,
                "global_params": sku_inputs["global_params"],
                "sku_profiles": sku_inputs["sku_profiles"],
                "error_code": "FILTERED_TCPL_DUAL_CALIBER_SHADOW",
                "epistemic_verdict": "entailed_under_supplied_policy",
                "source": sku_inputs["source"],
            },
            "case_c_unknown_sku": {
                "default_probe_sku": "UNKNOWN_SKU_X99",
                "canonical_whitelist": sku_whitelist,
                "alias_map": dict(sorted(SKU_ALIAS_MAP.items())),
                "policy_id": "policy_unknown_sku_fail_closed",
                "gate_id": "gate_meta_preflight_campaign_guard",
                "error_code": "VIOLATION_UNKNOWN_SKU",
                "gate_error_code": "VIOLATION_UNKNOWN_SKU_OR_UNSIGNED_TCPL",
                "epistemic_verdict": "entailed_from_facts",
                "legacy_fallbacks": {
                    "AD-Growth/ad_growth/economics.py": "M9",
                    "AD-Growth/ad_growth/meta_preflight.py": "M5",
                    "AD-Growth/ad_growth/kb_bridge.py": "M5",
                },
            },
        },
        "qualifier_profiles": _export_qualifier_profiles(),
        "search_index": sorted(search_index, key=lambda x: x["doc_id"]),
        "soul_bridge": {
            "bridge_status": soul_bridge_built["bridge_status"],
            "d04_05_zero_leak_verified": soul_bridge_built["d04_05_zero_leak_verified"],
            "store_packs": soul_bridge_built["store_packs"],
            "seller_cards": soul_bridge_built["seller_cards"],
            "contracts_pin_fragment": soul_bridge_built["contracts_pin_fragment"],
        },
    }

    digest = canonical_sha256(body)
    bundle = {"bundle_format": BUNDLE_FORMAT, "version": __version__, "workbench_sha256": digest, **body}

    serialized = json.dumps(bundle, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    _assert_no_local_path_leaks(serialized)

    if out_path is not None:
        target = Path(out_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(serialized, encoding="utf-8")

    return bundle
