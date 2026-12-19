"""Pure Python stdlib HTTP daemon service for OntoKit Studio (`ontokit serve`).

Upper orchestration layer ONLY:
  - Zero third-party web dependencies (100% Python stdlib `http.server.ThreadingHTTPServer`).
  - Must NEVER be imported by compile kernel (`compiler`, `schema`) or independent checker
    (`independent_checker`, `ast_probes`).
  - Default `--mode sandbox` enforces visitor write protection: all mutation/tamper/scaffold
    operations run strictly inside ephemeral `tempfile.TemporaryDirectory` sandboxes and never
    touch `domains/` or `artifacts/`.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import mimetypes
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
from dataclasses import dataclass
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import yaml

from ontokit import __version__
from ontokit.blast_radius import BlastRadiusError
from ontokit.compiler import CompileError, compile_domain
from ontokit.independent_checker import check_domain
from ontokit.loss_report import VALID_PROJECTIONS, LossReportError
from ontokit.mutate_runner import run_mutation_suite
from ontokit.scaffolder import ScaffoldError, scaffold_domain
from ontokit.workbench_exporter import (
    PRIMARY_DOMAIN_ID,
    build_enriched_loss_report,
    build_layered_blast_radius,
    canonical_sha256,
    check_tri_repo_lock_parity,
    compute_tcpl_dual_formula,
    load_sku_shadow_inputs,
    normalize_sku_code,
    scan_feishu_hold_cards,
    verify_bundle_sha256,
)

MAX_BODY_BYTES = 1_048_576  # 1 MiB hard request body limit

_SLUG_RE = re.compile(r"^[a-z][a-z0-9_-]{1,62}$")
_TODO_RE = re.compile(r"^TODO-confirm:\s+\S.*$")
_LOCAL_ORIGIN_RE = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")
_VALID_GOVERNANCE_STATES = frozenset({"enforced", "shadow_audit", "hold_pending_signoff", "draft"})
_VALID_PROFILES = frozenset(
    {
        "ad_performance_attribution",
        "compliance_sku_qualification",
        "affiliate_brand_guard",
        "omnichannel_margin_inventory",
        "custom",
    }
)
_OPERATOR_ALIASES = {
    "M1": "M1_DANGLING_CONFLICT_ID",
    "M2": "M2_CONFLICT_TOPIC_MISMATCH",
    "M3": "M3_ILLEGAL_TODO_PROMOTION",
    "M4": "M4_CROSSWALK_DIFF_NOTE_DROP",
    "M5": "M5_LOCKFILE_TAMPER",
    "M6": "M6_BYPASS_RATCHET_BREACH",
}
_VALID_OPERATORS = frozenset(_OPERATOR_ALIASES.values())


@dataclass(frozen=True)
class ServerConfig:
    host: str = "127.0.0.1"
    port: int = 8765
    domains_dir: Path = Path("domains")
    bundle_path: Path = Path("artifacts/workbench/workbench-bundle.json")
    static_dir: Path | None = None
    sage_hub: Path | None = None
    mode: str = "sandbox"  # "sandbox" | "local-dev"

    @property
    def runtime_mode(self) -> str:
        return "tencent_cloud_sandbox" if self.mode == "sandbox" else "local_sage_hub_dev"

    @property
    def visitor_write_protected(self) -> bool:
        return self.mode == "sandbox"

    @property
    def sage_hub_connected(self) -> bool:
        return (
            self.sage_hub is not None
            and (self.sage_hub / "AD-Growth").is_dir()
            and (self.sage_hub / "AD-Agent").is_dir()
        )


def _load_contracts_module(contracts_path: Path) -> Any:
    mod_name = f"ontokit_runtime_contracts_{hashlib.sha256(str(contracts_path).encode('utf-8')).hexdigest()[:12]}"
    spec = importlib.util.spec_from_file_location(mod_name, str(contracts_path))
    if spec is None or spec.loader is None:
        raise RuntimeError(f"failed to load contracts module from {contracts_path.name}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _count_domains_and_items(domains_dir: Path) -> tuple[int, int]:
    domain_count = 0
    total_items = 0
    if not domains_dir.is_dir():
        return 0, 0
    for sub in sorted(domains_dir.iterdir(), key=lambda p: p.name):
        yaml_p = sub / "domain.yaml"
        if not (sub.is_dir() and yaml_p.is_file()):
            continue
        raw = yaml.safe_load(yaml_p.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            continue
        domain_count += 1
        ec = raw.get("entities_and_crosswalks") or {}
        total_items += (
            len(ec.get("entities") or [])
            + len(ec.get("crosswalks") or [])
            + len(raw.get("calibers") or [])
            + len(raw.get("policies") or [])
            + len(raw.get("action_gates") or [])
            + len(raw.get("forbidden_bypasses") or [])
        )
    return domain_count, total_items


def _collect_yaml_todo_blockers(raw: dict[str, Any]) -> list[dict[str, str]]:
    blockers: list[dict[str, str]] = []

    def _walk(item_id: str, field_prefix: str, val: Any) -> None:
        if isinstance(val, str) and _TODO_RE.match(val):
            blockers.append(
                {
                    "item_id": item_id,
                    "field": field_prefix,
                    "reason": val,
                    "max_allowed_state": "shadow_audit",
                }
            )
        elif isinstance(val, dict):
            for k in sorted(val):
                _walk(item_id, f"{field_prefix}.{k}" if field_prefix else str(k), val[k])
        elif isinstance(val, list):
            for idx, elt in enumerate(val):
                _walk(item_id, f"{field_prefix}[{idx}]", elt)

    for cal in raw.get("calibers") or []:
        if isinstance(cal, dict):
            _walk(str(cal.get("id") or ""), "qualifiers", cal.get("qualifiers"))
    for pol in raw.get("policies") or []:
        if isinstance(pol, dict):
            _walk(str(pol.get("id") or ""), "value", pol.get("value"))
            cb = pol.get("conflict_binding")
            if isinstance(cb, dict) and cb.get("resolution_state") == "pending":
                blockers.append(
                    {
                        "item_id": str(pol.get("id") or ""),
                        "field": "conflict_binding.resolution_state",
                        "reason": f"pending conflict {cb.get('conflict_id')}",
                        "max_allowed_state": "hold_pending_signoff",
                    }
                )
    blockers.sort(key=lambda b: (b["item_id"], b["field"], b["reason"]))
    return blockers


def _verify_primary_lock(domains_dir: Path) -> tuple[bool, str | None, str | None]:
    lock_path = domains_dir / PRIMARY_DOMAIN_ID / "dist" / "ontology.lock.json"
    if not lock_path.is_file():
        return False, None, "primary ontology.lock.json missing"
    try:
        raw = json.loads(lock_path.read_text(encoding="utf-8"))
        declared = raw.get("bundle_sha256")
        body = {k: v for k, v in raw.items() if k != "bundle_sha256"}
        actual = canonical_sha256(body)
        if not isinstance(declared, str) or actual != declared:
            return False, declared if isinstance(declared, str) else None, "ONTOLOGY_LOCK_TAMPERED"
        return True, declared, None
    except Exception as exc:
        return False, None, str(exc)


def _read_bundle_safe(bundle_path: Path) -> tuple[dict[str, Any] | None, str | None, bool]:
    if not bundle_path.is_file():
        return None, None, False
    try:
        bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
        if not isinstance(bundle, dict):
            return None, None, False
        ok, declared, _ = verify_bundle_sha256(bundle)
        return bundle, (declared or None), ok
    except Exception:
        return None, None, False


def _resolve_domain_dir(domains_dir: Path, domain_id: str) -> tuple[Path | None, str | None, int]:
    if not domain_id or not _SLUG_RE.match(domain_id):
        return None, f"invalid domain_id {domain_id!r}", HTTPStatus.BAD_REQUEST
    root = domains_dir.resolve()
    cand = (root / domain_id).resolve()
    if not cand.is_relative_to(root) or not (cand / "domain.yaml").is_file():
        return None, f"domain {domain_id!r} not found", HTTPStatus.NOT_FOUND
    return cand, None, HTTPStatus.OK


class _ApiError(RuntimeError):
    def __init__(self, status: int, error_code: str, message: str) -> None:
        self.status = status
        self.error_code = error_code
        self.message = message
        super().__init__(message)


def _handle_healthz(cfg: ServerConfig) -> tuple[int, dict[str, Any]]:
    lock_ok, primary_sha, lock_err = _verify_primary_lock(cfg.domains_dir)
    _, workbench_sha, wb_ok = _read_bundle_safe(cfg.bundle_path)
    domain_count, total_items = _count_domains_and_items(cfg.domains_dir)
    effective_hub = cfg.sage_hub if cfg.sage_hub_connected else None
    parity = (
        check_tri_repo_lock_parity(cfg.domains_dir, effective_hub)["parity_status"]
        if lock_ok
        else "PRIMARY_LOCK_INVALID"
    )
    is_healthy = lock_ok and (wb_ok if workbench_sha is not None else True) and parity != "MISMATCH"
    payload: dict[str, Any] = {
        "ok": is_healthy,
        "status": "healthy" if is_healthy else "degraded",
        "version": __version__,
        "runtime_mode": cfg.runtime_mode,
        "visitor_write_protected": cfg.visitor_write_protected,
        "sage_hub_connected": cfg.sage_hub_connected,
        "primary_bundle_sha256": primary_sha,
        "workbench_sha256": workbench_sha,
        "workbench_sha256_verified": wb_ok if workbench_sha is not None else None,
        "domain_count": domain_count,
        "total_governed_items": total_items,
        "tri_repo_lock_parity": parity,
    }
    if lock_err:
        payload["error_code"] = "PRIMARY_LOCK_ERROR"
        payload["message"] = lock_err
    return (HTTPStatus.OK if is_healthy else HTTPStatus.SERVICE_UNAVAILABLE), payload


def _handle_workbench_bundle(cfg: ServerConfig) -> tuple[int, dict[str, Any]]:
    bundle, _, _ = _read_bundle_safe(cfg.bundle_path)
    if bundle is None:
        raise _ApiError(
            HTTPStatus.NOT_FOUND,
            "WORKBENCH_BUNDLE_NOT_FOUND",
            "workbench-bundle.json not found; run `ontokit export-workbench` first",
        )
    return HTTPStatus.OK, bundle


def _handle_blast_radius(cfg: ServerConfig, query: dict[str, list[str]]) -> tuple[int, dict[str, Any]]:
    domain_id = (query.get("domain") or [""])[0].strip()
    item_id = (query.get("item") or [""])[0].strip()
    if not domain_id or not item_id:
        raise _ApiError(HTTPStatus.BAD_REQUEST, "MISSING_PARAMETER", "query params 'domain' and 'item' are required")
    dom_dir, err_msg, status = _resolve_domain_dir(cfg.domains_dir, domain_id)
    if dom_dir is None:
        raise _ApiError(status, "DOMAIN_NOT_FOUND" if status == 404 else "INVALID_DOMAIN_ID", err_msg or "")
    try:
        report = build_layered_blast_radius(dom_dir, item_id)
    except FileNotFoundError as exc:
        raise _ApiError(HTTPStatus.NOT_FOUND, "DOMAIN_NOT_FOUND", str(exc)) from exc
    except BlastRadiusError as exc:
        raise _ApiError(HTTPStatus.NOT_FOUND, "ITEM_NOT_FOUND", str(exc)) from exc
    return HTTPStatus.OK, {"ok": True, **report}


def _handle_loss_report(cfg: ServerConfig, query: dict[str, list[str]]) -> tuple[int, dict[str, Any]]:
    domain_id = (query.get("domain") or [""])[0].strip()
    projection = (query.get("projection") or [""])[0].strip()
    if not domain_id or not projection:
        raise _ApiError(
            HTTPStatus.BAD_REQUEST,
            "MISSING_PARAMETER",
            "query params 'domain' and 'projection' are required",
        )
    if projection not in VALID_PROJECTIONS:
        raise _ApiError(
            HTTPStatus.BAD_REQUEST,
            "INVALID_PROJECTION",
            f"unsupported projection {projection!r}; choose from {list(VALID_PROJECTIONS)}",
        )
    dom_dir, err_msg, status = _resolve_domain_dir(cfg.domains_dir, domain_id)
    if dom_dir is None:
        raise _ApiError(status, "DOMAIN_NOT_FOUND" if status == 404 else "INVALID_DOMAIN_ID", err_msg or "")
    effective_hub = cfg.sage_hub if cfg.sage_hub_connected else None
    try:
        report = build_enriched_loss_report(dom_dir, projection, sage_hub=effective_hub)
    except LossReportError as exc:
        raise _ApiError(HTTPStatus.BAD_REQUEST, "INVALID_PROJECTION", str(exc)) from exc
    except FileNotFoundError as exc:
        raise _ApiError(HTTPStatus.NOT_FOUND, "DOMAIN_NOT_FOUND", str(exc)) from exc
    return HTTPStatus.OK, {"ok": True, **report}


def _handle_mutate_verify(cfg: ServerConfig, body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    domain_id = str(body.get("domain_id") or PRIMARY_DOMAIN_ID).strip()
    dom_dir, err_msg, status = _resolve_domain_dir(cfg.domains_dir, domain_id)
    if dom_dir is None:
        raise _ApiError(status, "DOMAIN_NOT_FOUND" if status == 404 else "INVALID_DOMAIN_ID", err_msg or "")

    effective_hub = cfg.sage_hub if cfg.sage_hub_connected else None

    # Mode 2: online user-tampered lock_json / domain_yaml verification in ephemeral sandbox
    if "tamper_target" in body:
        tamper_target = str(body.get("tamper_target") or "").strip()
        if tamper_target not in {"lock_json", "domain_yaml"}:
            raise _ApiError(
                HTTPStatus.BAD_REQUEST,
                "INVALID_TAMPER_TARGET",
                "tamper_target must be 'lock_json' or 'domain_yaml'",
            )
        content = body.get("content")
        if not isinstance(content, str) or not content.strip():
            raise _ApiError(HTTPStatus.BAD_REQUEST, "MISSING_CONTENT", "'content' must be a non-empty string")

        orig_lock_path = dom_dir / "dist" / "ontology.lock.json"
        original_sha: str | None = None
        if orig_lock_path.is_file():
            try:
                original_sha = json.loads(orig_lock_path.read_text(encoding="utf-8")).get("bundle_sha256")
            except Exception:
                original_sha = None

        declared_sha: str | None = None
        recomputed_sha: str | None = None
        t0 = time.monotonic()
        with tempfile.TemporaryDirectory(prefix="ontokit_srv_tamper_") as tmp:
            sandbox_dom = Path(tmp) / domain_id
            sandbox_dom.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dom_dir / "domain.yaml", sandbox_dom / "domain.yaml")
            if (dom_dir / "dist").is_dir():
                shutil.copytree(dom_dir / "dist", sandbox_dom / "dist")

            if tamper_target == "lock_json":
                lock_dst = sandbox_dom / "dist" / "ontology.lock.json"
                lock_dst.parent.mkdir(parents=True, exist_ok=True)
                lock_dst.write_text(content, encoding="utf-8")
                try:
                    tampered_obj = json.loads(content)
                    if isinstance(tampered_obj, dict):
                        declared_sha = (
                            tampered_obj.get("bundle_sha256")
                            if isinstance(tampered_obj.get("bundle_sha256"), str)
                            else None
                        )
                        tampered_body = {k: v for k, v in tampered_obj.items() if k != "bundle_sha256"}
                        recomputed_sha = canonical_sha256(tampered_body)
                except Exception:
                    pass
            else:
                (sandbox_dom / "domain.yaml").write_text(content, encoding="utf-8")

            report = check_domain(sandbox_dom, sage_hub=effective_hub, require_dist=True)
        duration_ms = round((time.monotonic() - t0) * 1000, 2)
        error_codes = sorted({e.code for e in report.errors})
        return HTTPStatus.OK, {
            "ok": True,
            "mode": "tamper_content",
            "domain_id": domain_id,
            "tamper_target": tamper_target,
            "caught": report.exit_code == 1,
            "exit_code": report.exit_code,
            "status": report.status,
            "error_codes": error_codes,
            "errors": [{"code": e.code, "item_id": e.item_id, "message": e.message} for e in report.errors],
            "warnings": [{"code": w.code, "item_id": w.item_id, "message": w.message} for w in report.warnings],
            "original_bundle_sha256": original_sha,
            "declared_bundle_sha256": declared_sha,
            "recomputed_bundle_sha256": recomputed_sha,
            "duration_ms": duration_ms,
            "sandbox_isolated": True,
        }

    # Mode 1: standard built-in mutation operator(s)
    raw_op = str(body.get("operator") or "ALL").strip()
    op_upper = raw_op.upper()
    if op_upper == "ALL":
        selected_op = "ALL"
    elif op_upper in _OPERATOR_ALIASES:
        selected_op = _OPERATOR_ALIASES[op_upper]
    elif op_upper in _VALID_OPERATORS:
        selected_op = op_upper
    else:
        raise _ApiError(
            HTTPStatus.BAD_REQUEST,
            "INVALID_OPERATOR",
            f"unsupported operator {raw_op!r}; choose 'ALL' or one of {sorted(_VALID_OPERATORS)}",
        )

    t0 = time.monotonic()
    suite = run_mutation_suite(dom_dir, sage_hub=effective_hub)
    duration_ms = round((time.monotonic() - t0) * 1000, 2)
    serialized = [
        {
            "operator_id": r.operator_id,
            "caught": r.caught,
            "exit_code": r.exit_code,
            "error_codes": list(r.matched_codes),
            "detail": r.detail,
        }
        for r in suite.results
    ]
    if selected_op == "ALL":
        return HTTPStatus.OK, {
            "ok": True,
            "mode": "standard_operator",
            "domain_id": domain_id,
            "operator": "ALL",
            "caught": suite.exit_code == 0 and all(r.caught for r in suite.results),
            "caught_count": sum(1 for r in suite.results if r.caught),
            "total_count": len(suite.results),
            "exit_code": suite.exit_code,
            "results": serialized,
            "duration_ms": duration_ms,
            "sandbox_isolated": True,
        }

    chosen = next((item for item in serialized if item["operator_id"] == selected_op), None)
    if chosen is None:
        raise _ApiError(HTTPStatus.INTERNAL_SERVER_ERROR, "OPERATOR_MISSING", f"operator {selected_op} missing from suite")
    return HTTPStatus.OK, {
        "ok": True,
        "mode": "standard_operator",
        "domain_id": domain_id,
        "operator": selected_op,
        "caught": chosen["caught"],
        "exit_code": chosen["exit_code"],
        "error_codes": chosen["error_codes"],
        "detail": chosen["detail"],
        "results": [chosen],
        "duration_ms": duration_ms,
        "sandbox_isolated": True,
    }


def _handle_shadow_replay(cfg: ServerConfig, body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    case = str(body.get("case") or "").strip()
    if case not in {"case_c_unknown_sku", "case_a_feishu_hold_isolation", "case_b_tcpl_dual_formula"}:
        raise _ApiError(
            HTTPStatus.BAD_REQUEST,
            "INVALID_REPLAY_CASE",
            "case must be one of: case_c_unknown_sku, case_a_feishu_hold_isolation, case_b_tcpl_dual_formula",
        )

    primary_dist = cfg.domains_dir / PRIMARY_DOMAIN_ID / "dist"
    contracts_path = primary_dist / "contracts.py"
    lock_path = primary_dist / "ontology.lock.json"
    if not contracts_path.is_file() or not lock_path.is_file():
        raise _ApiError(HTTPStatus.SERVICE_UNAVAILABLE, "PRIMARY_DIST_MISSING", "primary domain dist/ artifacts missing")

    contracts_mod = _load_contracts_module(contracts_path)
    lock = contracts_mod.load_locked_ontology(lock_path)
    effective_hub = cfg.sage_hub if cfg.sage_hub_connected else None
    sku_policy = contracts_mod.get_policy(lock, "policy_unknown_sku_fail_closed")
    whitelist = [str(s).upper() for s in sku_policy["value"]]
    whitelist_set = set(whitelist)

    if case == "case_c_unknown_sku":
        raw_sku = str(body.get("sku_code") if body.get("sku_code") is not None else "UNKNOWN_SKU_X99")
        normalized = normalize_sku_code(raw_sku)
        sku_inputs = load_sku_shadow_inputs(effective_hub)
        if normalized in whitelist_set:
            provenance = contracts_mod.build_provenance_receipt(
                applied_caliber_ids=["tcpl_anchor_usd"],
                evaluated_policy_ids=["policy_unknown_sku_fail_closed"],
                gate_verdict="ALLOWED",
                lock=lock,
                error_code=None,
            )
            return HTTPStatus.OK, {
                "ok": True,
                "case": case,
                "input_sku": raw_sku,
                "normalized_sku": normalized,
                "allowed": True,
                "gate_verdict": "ALLOWED",
                "epistemic_verdict": provenance["epistemic_verdict"],
                "error_code": None,
                "canonical_whitelist": whitelist,
                "sku_profile": sku_inputs["sku_profiles"].get(normalized),
                "legacy_comparison": "旧逻辑依赖散落子串匹配，别名不一致时存在回落风险；新门禁经白名单归一化后安全放行。",
                "_provenance": provenance,
            }

        gate = contracts_mod.get_action_gate(lock, "gate_meta_preflight_campaign_guard")
        provenance = contracts_mod.build_provenance_receipt(
            applied_caliber_ids=["tcpl_anchor_usd"],
            evaluated_policy_ids=["policy_unknown_sku_fail_closed"],
            gate_verdict="VIOLATION",
            lock=lock,
            error_code="VIOLATION_UNKNOWN_SKU",
        )
        return HTTPStatus.OK, {
            "ok": True,
            "case": case,
            "input_sku": raw_sku,
            "normalized_sku": normalized,
            "allowed": False,
            "gate_verdict": "VIOLATION",
            "epistemic_verdict": provenance["epistemic_verdict"],
            "error_code": "VIOLATION_UNKNOWN_SKU",
            "gate_error_code": gate["verdict_contract"]["violation"]["error_code"],
            "canonical_whitelist": whitelist,
            "legacy_comparison": "旧逻辑 economics.py 静默回落 'M9'、meta_preflight.py 与 kb_bridge.py 静默回落 'M5'；新门禁 Fail-Closed 阻断。",
            "_provenance": provenance,
        }

    if case == "case_a_feishu_hold_isolation":
        surface = str(body.get("surface") or "feishu_bot_kb_retriever").strip()
        if effective_hub is not None:
            fs = scan_feishu_hold_cards(effective_hub)
        else:
            bundle, _, _ = _read_bundle_safe(cfg.bundle_path)
            preset = (
                ((bundle or {}).get("shadow_replay_presets") or {}).get("case_a_feishu_hold_isolation")
                if bundle
                else None
            )
            fs = preset if isinstance(preset, dict) else scan_feishu_hold_cards(None)

        card_ids = list(fs.get("filtered_card_ids") or fs.get("sample_filtered_card_ids") or [])
        filtered_items = [
            {
                "card_path": cpath,
                "status": "hold_pending_signoff",
                "gate_id": "gate_feishu_bot_kb_retriever",
                "error_code": "FILTERED_HOLD_PENDING_SIGNOFF_CARD",
            }
            for cpath in card_ids
        ]
        gate = contracts_mod.get_action_gate(lock, "gate_feishu_bot_kb_retriever")
        provenance = contracts_mod.build_provenance_receipt(
            applied_caliber_ids=gate["required_calibers"],
            evaluated_policy_ids=gate["evaluated_policies"],
            gate_verdict="FILTERED",
            filtered_items=filtered_items,
            lock=lock,
            error_code=gate["verdict_contract"]["filtered"]["error_code"],
        )
        return HTTPStatus.OK, {
            "ok": True,
            "case": case,
            "surface": surface,
            "scanned_total": fs["scanned_total"],
            "allowed_review": fs["allowed_review"],
            "filtered_hold_pending_signoff": fs["filtered_hold_pending_signoff"],
            "status_distribution": fs.get("status_distribution", {"hold_pending_signoff": 27, "review": 88}),
            "filtered_card_ids": card_ids,
            "sample_filtered_card_ids": list(fs.get("sample_filtered_card_ids") or card_ids[:5]),
            "source": fs.get("source", "controlled_metadata"),
            "gate_verdict": "FILTERED",
            "epistemic_verdict": provenance["epistemic_verdict"],
            "error_code": provenance["error_code"],
            "_provenance": provenance,
        }

    # case_b_tcpl_dual_formula
    raw_sku = str(body.get("sku_code") if body.get("sku_code") is not None else "M9")
    normalized = normalize_sku_code(raw_sku)
    if normalized not in whitelist_set:
        provenance = contracts_mod.build_provenance_receipt(
            applied_caliber_ids=["tcpl_anchor_usd"],
            evaluated_policy_ids=["policy_unknown_sku_fail_closed"],
            gate_verdict="VIOLATION",
            lock=lock,
            error_code="VIOLATION_UNKNOWN_SKU",
        )
        return HTTPStatus.OK, {
            "ok": True,
            "case": case,
            "input_sku": raw_sku,
            "normalized_sku": normalized,
            "gate_verdict": "VIOLATION",
            "epistemic_verdict": provenance["epistemic_verdict"],
            "error_code": "VIOLATION_UNKNOWN_SKU",
            "_provenance": provenance,
        }

    if effective_hub is not None:
        sku_inputs = load_sku_shadow_inputs(effective_hub)
    else:
        bundle, _, _ = _read_bundle_safe(cfg.bundle_path)
        preset = (
            ((bundle or {}).get("shadow_replay_presets") or {}).get("case_b_tcpl_dual_formula")
            if bundle
            else None
        )
        sku_inputs = (
            {
                "sku_profiles": preset["sku_profiles"],
                "global_params": preset["global_params"],
                "source": preset.get("source", "controlled_metadata"),
            }
            if isinstance(preset, dict) and "sku_profiles" in preset and "global_params" in preset
            else load_sku_shadow_inputs(None)
        )

    sku_profile = sku_inputs["sku_profiles"].get(normalized)
    if sku_profile is None:
        raise _ApiError(HTTPStatus.NOT_FOUND, "SKU_PROFILE_NOT_FOUND", f"SKU profile {normalized!r} not available")

    calc = compute_tcpl_dual_formula(sku_profile, sku_inputs["global_params"])
    blocker_ids = {b["item_id"] for b in lock.get("todo_confirm_blockers", [])}
    c24_pol = contracts_mod.get_policy(lock, "policy_tcpl_c24_formula_signoff")
    tcpl_cal = contracts_mod.get_caliber(lock, "tcpl_anchor_usd")
    blocked = (
        "tcpl_anchor_usd" in blocker_ids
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
                "sku_code": normalized,
                "formula_a_usd": calc["formula_a_economics_tcpl_usd"],
                "formula_b_usd": calc["formula_b_constitution_step1_tcpl_usd"],
                "delta_pct": calc["delta_pct"],
                "reason": "Blocked from single-truth enforced promotion by TODO-confirm & pending CONFLICTS#C24",
            }
        ],
        lock=lock,
        error_code="FILTERED_TCPL_DUAL_CALIBER_SHADOW",
    )
    return HTTPStatus.OK, {
        "ok": True,
        "case": case,
        "input_sku": raw_sku,
        "normalized_sku": normalized,
        **calc,
        "conflict_id": "CONFLICTS#C24",
        "in_todo_confirm_blockers": "tcpl_anchor_usd" in blocker_ids,
        "enforced_single_truth_blocked": blocked,
        "source": sku_inputs.get("source", "controlled_metadata"),
        "gate_verdict": "FILTERED",
        "epistemic_verdict": provenance["epistemic_verdict"],
        "error_code": provenance["error_code"],
        "_provenance": provenance,
    }


def _apply_scaffold_overrides(doc: dict[str, Any], body: dict[str, Any]) -> None:
    title = body.get("title")
    if isinstance(title, str) and title.strip():
        doc["manifest"]["title"] = title.strip()

    req_state = str(body.get("requested_governance_state") or "shadow_audit").strip()
    if req_state not in _VALID_GOVERNANCE_STATES:
        raise _ApiError(
            HTTPStatus.BAD_REQUEST,
            "INVALID_GOVERNANCE_STATE",
            f"requested_governance_state must be one of {sorted(_VALID_GOVERNANCE_STATES)}",
        )

    cw_patch = body.get("crosswalk")
    if isinstance(cw_patch, dict) and doc["entities_and_crosswalks"]["crosswalks"]:
        cw0 = doc["entities_and_crosswalks"]["crosswalks"][0]
        for key in ("external_system", "granularity", "external_term", "internal_term", "match_precision", "difference_note"):
            if key in cw_patch:
                cw0[key] = cw_patch[key]

    cal_patch = body.get("caliber")
    if isinstance(cal_patch, dict) and doc["calibers"]:
        cal0 = doc["calibers"][0]
        for key in ("name", "formula_expr", "numerator", "denominator", "unit", "qualifier_badge", "qualifiers"):
            if key in cal_patch:
                if key == "qualifiers" and isinstance(cal_patch[key], dict):
                    cal0["qualifiers"] = {**cal0.get("qualifiers", {}), **cal_patch[key]}
                else:
                    cal0[key] = cal_patch[key]

    pol_patch = body.get("policy")
    if isinstance(pol_patch, dict) and doc["policies"]:
        pol_target = doc["policies"][1] if len(doc["policies"]) > 1 else doc["policies"][0]
        for key in ("name", "epistemic_kind", "rule_kind", "value", "unit"):
            if key in pol_patch:
                pol_target[key] = pol_patch[key]

    # Apply requested governance state across calibers & policies so real compiler/checker enforces promotion lock
    for cal in doc.get("calibers") or []:
        cal["governance_state"] = req_state
    for pol in doc.get("policies") or []:
        pol["governance_state"] = req_state


def _handle_scaffold_preview(body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    domain_id = str(body.get("domain_id") or "").strip()
    profile = str(body.get("qualifier_profile") or "").strip()
    if not _SLUG_RE.match(domain_id):
        raise _ApiError(HTTPStatus.BAD_REQUEST, "INVALID_DOMAIN_ID", f"domain_id {domain_id!r} must match {_SLUG_RE.pattern}")
    if profile not in _VALID_PROFILES:
        raise _ApiError(
            HTTPStatus.BAD_REQUEST,
            "INVALID_PROFILE",
            f"qualifier_profile {profile!r} must be one of {sorted(_VALID_PROFILES)}",
        )

    req_state = str(body.get("requested_governance_state") or "shadow_audit").strip()
    with tempfile.TemporaryDirectory(prefix="ontokit_srv_scaffold_") as tmp:
        tmp_root = Path(tmp)
        try:
            yaml_path = scaffold_domain(domain_id, profile, out_dir=tmp_root)
        except ScaffoldError as exc:
            raise _ApiError(HTTPStatus.BAD_REQUEST, "SCAFFOLD_ERROR", str(exc)) from exc

        doc = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
        _apply_scaffold_overrides(doc, body)
        domain_yaml_text = yaml.safe_dump(doc, sort_keys=False, allow_unicode=True)
        yaml_path.write_text(domain_yaml_text, encoding="utf-8")
        dom_dir = yaml_path.parent

        blockers = _collect_yaml_todo_blockers(doc)
        compile_ok = False
        compile_err_msg: str | None = None
        contracts_py_text: str | None = None
        lock_json_text: str | None = None
        try:
            compile_domain(dom_dir)
            compile_ok = True
            contracts_py_text = (dom_dir / "dist" / "contracts.py").read_text(encoding="utf-8")
            lock_json_text = (dom_dir / "dist" / "ontology.lock.json").read_text(encoding="utf-8")
        except CompileError as exc:
            compile_err_msg = str(exc)

        check_report = check_domain(dom_dir, sage_hub=None, require_dist=compile_ok)
        errors_out = [{"code": e.code, "item_id": e.item_id, "message": e.message} for e in check_report.errors]
        if compile_err_msg and not any(e["code"] in {"ILLEGAL_TODO_PROMOTION", "ILLEGAL_PENDING_PROMOTION"} for e in errors_out):
            errors_out.insert(0, {"code": "COMPILE_ERROR", "item_id": domain_id, "message": compile_err_msg})
        elif compile_err_msg and not check_report.errors:
            errors_out.append({"code": "COMPILE_ERROR", "item_id": domain_id, "message": compile_err_msg})

        promo_error = any(e["code"] in {"ILLEGAL_TODO_PROMOTION", "ILLEGAL_PENDING_PROMOTION"} for e in errors_out)
        enforced_locked = bool(blockers) or promo_error
        lock_reason = (
            f"检测到 {len(blockers)} 项未确认 TODO-confirm/pending 占位符，晋升硬锁禁止设置为 enforced（请保持 shadow_audit 或先完成业务签核）。"
            if enforced_locked
            else ""
        )

        return HTTPStatus.OK, {
            "ok": True,
            "domain_id": domain_id,
            "qualifier_profile": profile,
            "requested_governance_state": req_state,
            "validation": {
                "ok": compile_ok and check_report.exit_code == 0,
                "compile_ok": compile_ok,
                "check_exit_code": check_report.exit_code,
                "errors": errors_out,
                "warnings": [{"code": w.code, "item_id": w.item_id, "message": w.message} for w in check_report.warnings],
                "todo_confirm_blockers": blockers,
                "enforced_promotion_locked": enforced_locked,
                "lock_reason": lock_reason,
            },
            "domain_yaml": domain_yaml_text,
            "contracts_py": contracts_py_text,
            "lock_json": lock_json_text,
        }


def _make_handler(cfg: ServerConfig) -> type[BaseHTTPRequestHandler]:
    static_root = cfg.static_dir.resolve() if (cfg.static_dir is not None and cfg.static_dir.is_dir()) else None

    class OntoKitHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args: Any) -> None:
            if sys.stderr and not getattr(self.server, "quiet", False):
                super().log_message(fmt, *args)

        def _cors_origin(self) -> str | None:
            origin = self.headers.get("Origin")
            if not origin:
                return None
            if _LOCAL_ORIGIN_RE.match(origin):
                return origin
            host = self.headers.get("Host")
            if host and origin in {f"http://{host}", f"https://{host}"}:
                return origin
            return None

        def _cache_control_header(self, content_type: str) -> str:
            req_path = urllib.parse.urlsplit(self.path).path
            if req_path.startswith("/api/"):
                return "no-store"
            if req_path.startswith("/assets/"):
                return "public, max-age=31536000, immutable"
            if content_type.startswith("text/html"):
                return "no-cache"
            return "public, max-age=60"

        def _send_common_headers(self, content_type: str, content_length: int) -> None:
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(content_length))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Cache-Control", self._cache_control_header(content_type))
            cors = self._cors_origin()
            if cors:
                self.send_header("Access-Control-Allow-Origin", cors)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

        def _send_json(self, status: int, payload: dict[str, Any], *, head_only: bool = False) -> None:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self._send_common_headers("application/json; charset=utf-8", len(raw))
            self.end_headers()
            if not head_only:
                self.wfile.write(raw)

        def _send_error_json(self, status: int, error_code: str, message: str, *, close: bool = False) -> None:
            if close:
                self.close_connection = True
            self._send_json(status, {"ok": False, "error_code": error_code, "message": message})

        def _read_json_body(self) -> dict[str, Any]:
            if self.headers.get("Transfer-Encoding", "").lower() == "chunked":
                raise _ApiError(HTTPStatus.LENGTH_REQUIRED, "CONTENT_LENGTH_REQUIRED", "chunked encoding is not supported")
            cl_raw = self.headers.get("Content-Length")
            if cl_raw is None:
                return {}
            try:
                length = int(cl_raw)
            except ValueError as exc:
                raise _ApiError(HTTPStatus.BAD_REQUEST, "INVALID_CONTENT_LENGTH", "invalid Content-Length header") from exc
            if length < 0:
                raise _ApiError(HTTPStatus.BAD_REQUEST, "INVALID_CONTENT_LENGTH", "negative Content-Length header")
            if length > MAX_BODY_BYTES:
                raise _ApiError(
                    HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                    "PAYLOAD_TOO_LARGE",
                    f"request body {length} bytes exceeds limit {MAX_BODY_BYTES} bytes",
                )
            raw = self.rfile.read(length) if length > 0 else b""
            if not raw:
                return {}
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except Exception as exc:
                raise _ApiError(HTTPStatus.BAD_REQUEST, "INVALID_JSON", f"invalid JSON payload: {exc}") from exc
            if not isinstance(parsed, dict):
                raise _ApiError(HTTPStatus.BAD_REQUEST, "INVALID_JSON", "JSON request root must be an object")
            return parsed

        def _serve_static(self, raw_path: str, *, head_only: bool = False) -> None:
            if static_root is None:
                self._send_error_json(HTTPStatus.NOT_FOUND, "NOT_FOUND", f"route not found: {raw_path}")
                return

            decoded = urllib.parse.unquote(raw_path)
            if "\x00" in decoded:
                self._send_error_json(HTTPStatus.FORBIDDEN, "FORBIDDEN_PATH_TRAVERSAL", "null byte rejected")
                return
            rel_parts = [p for p in decoded.split("/") if p != ""]
            if any(p == ".." for p in rel_parts):
                self._send_error_json(HTTPStatus.FORBIDDEN, "FORBIDDEN_PATH_TRAVERSAL", "directory traversal blocked")
                return

            rel_str = "/".join(rel_parts)
            candidate = (static_root / rel_str).resolve() if rel_str else (static_root / "index.html").resolve()
            if not candidate.is_relative_to(static_root):
                self._send_error_json(HTTPStatus.FORBIDDEN, "FORBIDDEN_PATH_TRAVERSAL", "path escapes static root")
                return

            target: Path | None = None
            if candidate.is_file():
                target = candidate
            elif candidate.is_dir() and (candidate / "index.html").is_file():
                target = (candidate / "index.html").resolve()
            elif not Path(rel_str).suffix and (static_root / "index.html").is_file():
                target = (static_root / "index.html").resolve()

            if target is None or not target.is_relative_to(static_root):
                self._send_error_json(HTTPStatus.NOT_FOUND, "NOT_FOUND", f"static asset not found: {raw_path}")
                return

            mime, _ = mimetypes.guess_type(target.name)
            content_type = mime or "application/octet-stream"
            if content_type.startswith("text/") or content_type in {"application/javascript", "application/json"}:
                content_type = f"{content_type}; charset=utf-8"
            data = target.read_bytes()
            self.send_response(HTTPStatus.OK)
            self._send_common_headers(content_type, len(data))
            self.end_headers()
            if not head_only:
                self.wfile.write(data)

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(HTTPStatus.NO_CONTENT)
            self._send_common_headers("text/plain; charset=utf-8", 0)
            self.end_headers()

        def do_HEAD(self) -> None:  # noqa: N802
            self._handle_get_or_head(head_only=True)

        def do_GET(self) -> None:  # noqa: N802
            self._handle_get_or_head(head_only=False)

        def _handle_get_or_head(self, *, head_only: bool) -> None:
            parsed = urllib.parse.urlsplit(self.path)
            path = parsed.path
            query = urllib.parse.parse_qs(parsed.query, keep_blank_values=False)

            if not path.startswith("/api/"):
                self._serve_static(path, head_only=head_only)
                return

            try:
                if path == "/api/v1/healthz":
                    status, payload = _handle_healthz(cfg)
                elif path == "/api/v1/workbench-bundle":
                    status, payload = _handle_workbench_bundle(cfg)
                elif path == "/api/v1/blast-radius":
                    status, payload = _handle_blast_radius(cfg, query)
                elif path == "/api/v1/loss-report":
                    status, payload = _handle_loss_report(cfg, query)
                else:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "NOT_FOUND", f"API endpoint not found: {path}")
                self._send_json(status, payload, head_only=head_only)
            except _ApiError as exc:
                self._send_error_json(exc.status, exc.error_code, exc.message)
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", str(exc))

        def do_POST(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlsplit(self.path)
            path = parsed.path
            try:
                body = self._read_json_body()
                if path == "/api/v1/mutate-verify":
                    status, payload = _handle_mutate_verify(cfg, body)
                elif path == "/api/v1/shadow-replay":
                    status, payload = _handle_shadow_replay(cfg, body)
                elif path == "/api/v1/scaffold-preview":
                    status, payload = _handle_scaffold_preview(body)
                else:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "NOT_FOUND", f"API endpoint not found: {path}")
                self._send_json(status, payload)
            except _ApiError as exc:
                self._send_error_json(
                    exc.status,
                    exc.error_code,
                    exc.message,
                    close=(exc.status == HTTPStatus.REQUEST_ENTITY_TOO_LARGE),
                )
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", str(exc))

    return OntoKitHandler


def create_server(cfg: ServerConfig, *, quiet: bool = False) -> ThreadingHTTPServer:
    """Create a configured ThreadingHTTPServer without starting its loop."""
    handler_cls = _make_handler(cfg)
    httpd = ThreadingHTTPServer((cfg.host, cfg.port), handler_cls)
    httpd.daemon_threads = True
    setattr(httpd, "quiet", quiet)
    return httpd


def serve_forever(cfg: ServerConfig) -> int:
    """Run the pure stdlib OntoKit Studio daemon until SIGINT/SIGTERM."""
    if not cfg.domains_dir.is_dir():
        print(f"PRECONDITION_UNMET: domains dir not found: {cfg.domains_dir}", file=sys.stderr)
        return 2
    if cfg.sage_hub is not None and not cfg.sage_hub_connected:
        print(f"PRECONDITION_UNMET: SAGE_HUB missing AD-Growth/AD-Agent: {cfg.sage_hub}", file=sys.stderr)
        return 2

    httpd = create_server(cfg)
    host, port = httpd.server_address[:2]
    print(
        f"ONTOKIT SERVE: listening on http://{host}:{port} "
        f"(mode={cfg.runtime_mode}, write_protected={cfg.visitor_write_protected}, "
        f"sage_hub_connected={cfg.sage_hub_connected}, static_dir={cfg.static_dir or 'disabled'})"
    )
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nONTOKIT SERVE: shutting down gracefully")
    finally:
        httpd.server_close()
    return 0
