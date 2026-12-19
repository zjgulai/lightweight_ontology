"""Zero-trust independent domain & lockfile checker.

Zero-Shared-Logic Invariant:
  - MUST NOT import ontokit.schema, ontokit.compiler, or any compile-side module.
  - Only allowed imports: Python stdlib, PyYAML, jsonschema, and ontokit.ast_probes.
  - All SHA-256 canonical hashing, profile enum checks, TODO-confirm promotion locks,
    boolean-vs-number guards, and artifact consistency verification are implemented independently.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator

from ontokit.ast_probes import (
    is_real_number,
    load_tolerant_json,
    run_code_binding_probe,
    scan_forbidden_bypass,
)

_TODO_RE = re.compile(r"^TODO-confirm:\s+\S.*$")
_CONFLICT_CID_RE = re.compile(r"^CONFLICTS#(C\d+)$")
def _resolve_default_schema_path() -> Path:
    """Resolve schemas/ontokit-domain-v1.schema.json across editable, wheel, and container installs."""
    candidates: list[Path] = []
    env_override = os.environ.get("ONTOKIT_SCHEMA_PATH", "").strip()
    if env_override:
        candidates.append(Path(env_override).resolve())
    candidates.extend(
        [
            Path(__file__).resolve().parents[2] / "schemas" / "ontokit-domain-v1.schema.json",
            Path.cwd().resolve() / "schemas" / "ontokit-domain-v1.schema.json",
            Path("/app/schemas/ontokit-domain-v1.schema.json"),
        ]
    )
    for cand in candidates:
        if cand.is_file():
            return cand
    return candidates[0]


_DEFAULT_SCHEMA_PATH = _resolve_default_schema_path()

# Independently declared profile qualifier constraints (SOP v4 §3.2) — zero import from schema.py
_INDEPENDENT_PROFILE_QUALIFIERS: dict[str, dict[str, frozenset[str]]] = {
    "ad_performance_attribution": {
        "currency": frozenset({"USD", "RMB", "CNY", "EUR", "GBP", "CAD", "AUD", "USD_TO_RMB", "N/A"}),
        "cost_scope": frozenset({"media_only", "media_plus_gtm", "all_marketing", "N/A"}),
        "tax_included": frozenset({"pre_tax", "vat_included", "N/A"}),
        "attribution_window": frozenset({"7d1d", "1dClick", "7d", "14d", "180d_ltv", "2d_window", "N/A"}),
    },
    "compliance_sku_qualification": {
        "market_regime": frozenset({"NA_FDA_FTC", "EU_CE_MDR", "UK_ASA", "GLOBAL"}),
        "claim_class": frozenset(
            {
                "medical",
                "hardware_spec",
                "insurance",
                "environmental",
                "comparative",
                "regulatory_certificate",
                "infant_visual",
            }
        ),
        "disclosure_required": frozenset({"na_ftc", "eu_local_lang", "na_ftc_or_eu_local", "none"}),
    },
    "affiliate_brand_guard": {
        "country_market": frozenset({"US", "CA", "GB", "DE", "FR", "EU", "NA", "ALL_MARKETS", "GLOBAL_9MKT"}),
        "keyword_tier": frozenset({"TM_CORE", "TM_SKU", "TM_PLUS_COUPON", "ALL_TIERS", "N/A"}),
        "evidence_grade": frozenset(
            {
                "verified_redirect_chain",
                "serp_snapshot",
                "heuristic_prior",
                "zero_trust_ip_pin",
                "network_clawback_ledger",
            }
        ),
    },
    "omnichannel_margin_inventory": {
        "sales_channel": frozenset(
            {
                "shopify_dtc",
                "tiktok_shop",
                "amazon_halo",
                "amazon_ppc",
                "affiliate_poaching",
                "all_channels",
            }
        ),
        "tax_regime": frozenset({"NA_PRE_TAX", "EU_VAT_OSS", "UK_VAT", "N/A"}),
        "margin_basis": frozenset(
            {
                "base_gross",
                "net_after_commission_discount",
                "contribution",
                "vat_stripped_after_refund",
                "N/A",
            }
        ),
    },
    "custom": {},
}


@dataclass(frozen=True)
class CheckFinding:
    code: str
    item_id: str
    message: str
    severity: str = "ERROR"  # ERROR | WARN | INFO


@dataclass
class CheckReport:
    exit_code: int  # 0=PASS, 1=VIOLATION, 2=PRECONDITION_UNMET
    status: str
    errors: list[CheckFinding] = field(default_factory=list)
    warnings: list[CheckFinding] = field(default_factory=list)
    info: list[CheckFinding] = field(default_factory=list)

    def format_lines(self) -> list[str]:
        lines = [f"CHECK: {self.status} (errors={len(self.errors)}, warnings={len(self.warnings)})"]
        for err in self.errors:
            lines.append(f" [ERROR:{err.code}] {err.item_id}: {err.message}")
        for warn in self.warnings:
            lines.append(f" [WARN:{warn.code}] {warn.item_id}: {warn.message}")
        for inf in self.info:
            lines.append(f" [INFO:{inf.code}] {inf.item_id}: {inf.message}")
        return lines


def _independent_canonical_sha256(obj: Any) -> str:
    payload = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _find_todo_paths(obj: Any, prefix: str = "") -> list[str]:
    hits: list[str] = []
    if isinstance(obj, str) and _TODO_RE.match(obj):
        hits.append(f"{prefix}={obj}")
    elif isinstance(obj, dict):
        for k, v in obj.items():
            nxt = f"{prefix}.{k}" if prefix else str(k)
            hits.extend(_find_todo_paths(v, nxt))
    elif isinstance(obj, list):
        for idx, v in enumerate(obj):
            hits.extend(_find_todo_paths(v, f"{prefix}[{idx}]"))
    return hits


def _strip_none_recursive(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: _strip_none_recursive(v) for k, v in obj.items() if v is not None}
    if isinstance(obj, list):
        return [_strip_none_recursive(x) for x in obj]
    return obj


def _check_dist_artifacts(
    domain_dir: Path,
    raw_domain: dict[str, Any],
    source_domain_sha256: str,
    errors: list[CheckFinding],
) -> None:
    dist_dir = domain_dir / "dist"
    required_files = ("ontology.lock.json", "contracts.py", "mcp_resources.json", "DICTIONARY.md")
    missing = [name for name in required_files if not (dist_dir / name).is_file()]
    if missing:
        errors.append(
            CheckFinding(
                "DIST_ARTIFACT_MISSING",
                raw_domain.get("manifest", {}).get("domain_id", "<domain>"),
                f"missing compiled artifacts in {dist_dir}: {', '.join(missing)}",
            )
        )
        return

    lock_path = dist_dir / "ontology.lock.json"
    try:
        lock = json.loads(lock_path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(CheckFinding("LOCKFILE_INVALID_JSON", "ontology.lock.json", str(exc)))
        return

    declared_bundle = lock.get("bundle_sha256")
    lock_body = {k: v for k, v in lock.items() if k != "bundle_sha256"}
    recomputed_bundle = _independent_canonical_sha256(lock_body)
    if not isinstance(declared_bundle, str) or recomputed_bundle != declared_bundle:
        errors.append(
            CheckFinding(
                "LOCKFILE_TAMPERED",
                "ontology.lock.json",
                f"bundle_sha256 mismatch: declared={declared_bundle} recomputed={recomputed_bundle}",
            )
        )

    if lock.get("source_domain_sha256") != source_domain_sha256:
        errors.append(
            CheckFinding(
                "LOCKFILE_STALE",
                "ontology.lock.json",
                "source_domain_sha256 differs from current domain.yaml (re-run `ontokit compile`)",
            )
        )

    # Verify every item_sha256 AND check parity with domain.yaml items
    item_hashes = lock.get("item_sha256")
    if not isinstance(item_hashes, dict):
        errors.append(CheckFinding("LOCKFILE_CORRUPT", "ontology.lock.json", "item_sha256 must be an object"))
        return

    lock_sections = {
        "entities": (lock.get("entities_and_crosswalks", {}).get("entities", {}), raw_domain["entities_and_crosswalks"]["entities"]),
        "crosswalks": (lock.get("entities_and_crosswalks", {}).get("crosswalks", {}), raw_domain["entities_and_crosswalks"]["crosswalks"]),
        "calibers": (lock.get("calibers", {}), raw_domain["calibers"]),
        "policies": (lock.get("policies", {}), raw_domain["policies"]),
        "action_gates": (lock.get("action_gates", {}), raw_domain["action_gates"]),
        "forbidden_bypasses": (lock.get("forbidden_bypasses", {}), raw_domain["forbidden_bypasses"]),
    }
    for sec_name, (lock_map, yaml_list) in lock_sections.items():
        if not isinstance(lock_map, dict):
            errors.append(CheckFinding("LOCKFILE_CORRUPT", sec_name, "lock section is not an object"))
            continue
        yaml_by_id = {item["id"]: _strip_none_recursive(item) for item in yaml_list}
        if set(lock_map.keys()) != set(yaml_by_id.keys()):
            errors.append(
                CheckFinding(
                    "LOCKFILE_ITEM_SET_DRIFT",
                    sec_name,
                    f"lock keys {sorted(lock_map)} != domain.yaml keys {sorted(yaml_by_id)}",
                )
            )
        for item_id, lock_item in lock_map.items():
            actual_hash = _independent_canonical_sha256(lock_item)
            if item_hashes.get(item_id) != actual_hash:
                errors.append(
                    CheckFinding(
                        "LOCKFILE_ITEM_TAMPERED",
                        item_id,
                        f"item_sha256 mismatch: declared={item_hashes.get(item_id)} recomputed={actual_hash}",
                    )
                )
            if item_id in yaml_by_id and _independent_canonical_sha256(yaml_by_id[item_id]) != actual_hash:
                errors.append(
                    CheckFinding(
                        "LOCKFILE_CONTENT_DRIFT",
                        item_id,
                        "lockfile item content diverges from domain.yaml",
                    )
                )

    # Check companion artifacts carry matching bundle_sha256
    if isinstance(declared_bundle, str):
        contracts_txt = (dist_dir / "contracts.py").read_text(encoding="utf-8")
        if f"EXPECTED_BUNDLE_SHA256 = {declared_bundle!r}" not in contracts_txt:
            errors.append(
                CheckFinding("CONTRACTS_PY_STALE", "contracts.py", "EXPECTED_BUNDLE_SHA256 does not match ontology.lock.json")
            )
        dict_txt = (dist_dir / "DICTIONARY.md").read_text(encoding="utf-8")
        if declared_bundle not in dict_txt:
            errors.append(
                CheckFinding("DICTIONARY_MD_STALE", "DICTIONARY.md", "bundle_sha256 does not match ontology.lock.json")
            )
        try:
            mcp_res = json.loads((dist_dir / "mcp_resources.json").read_text(encoding="utf-8"))
            domain_id = raw_domain["manifest"]["domain_id"]
            expected_uris = {
                f"ontology://{domain_id}/calibers",
                f"ontology://{domain_id}/policies",
                f"ontology://{domain_id}/crosswalks",
                f"ontology://{domain_id}/action-gates",
            }
            if set(mcp_res.keys()) != expected_uris:
                errors.append(
                    CheckFinding("MCP_RESOURCES_URIS_MISMATCH", "mcp_resources.json", f"expected {sorted(expected_uris)}")
                )
            for uri, payload in mcp_res.items():
                if payload.get("bundle_sha256") != declared_bundle:
                    errors.append(
                        CheckFinding("MCP_RESOURCES_STALE", uri, "bundle_sha256 mismatch with ontology.lock.json")
                    )
        except Exception as exc:
            errors.append(CheckFinding("MCP_RESOURCES_INVALID_JSON", "mcp_resources.json", str(exc)))


def _resolve_conflict_file(sage_hub: Path, upstream_ref: str, default_rel: str) -> Path:
    token = upstream_ref.strip().split()[0] if upstream_ref.strip() else ""
    ref_clean = re.sub(r":\d+(?:-\d+)?$", "", token)
    default_path = sage_hub / default_rel
    if ref_clean:
        candidate = sage_hub / ref_clean
        if candidate.is_file() and candidate.suffix.lower() == default_path.suffix.lower():
            if default_path.name == "CONFLICTS.md" and "conflict" not in candidate.name.lower():
                return default_path
            return candidate
    return default_path


def _rel_to_hub(sage_hub: Path, target: Path) -> str:
    try:
        return target.resolve().relative_to(sage_hub.resolve()).as_posix()
    except ValueError:
        return target.name


def _check_conflict_binding(
    sage_hub: Path,
    policy: dict[str, Any],
    errors: list[CheckFinding],
) -> None:
    cb = policy.get("conflict_binding")
    if not cb:
        return
    pid = policy["id"]
    cid = cb["conflict_id"]
    keywords = cb["expected_topic_keywords"]
    res_state = cb["resolution_state"]
    upstream_ref = cb["upstream_raw_source_ref"]

    m_cid = _CONFLICT_CID_RE.match(cid)
    if m_cid:
        c_num = m_cid.group(1)
        conflicts_path = _resolve_conflict_file(
            sage_hub, upstream_ref, "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md"
        )
        rel_conflicts = _rel_to_hub(sage_hub, conflicts_path)
        if not conflicts_path.is_file():
            errors.append(
                CheckFinding("CONFLICT_SOURCE_MISSING", pid, f"CONFLICTS.md not found at {rel_conflicts}")
            )
            return
        row_pat = re.compile(rf"^\|\s*`?{re.escape(c_num)}`?\s*\|")
        matched_rows = [
            line for line in conflicts_path.read_text(encoding="utf-8").splitlines() if row_pat.match(line)
        ]
        if not matched_rows:
            errors.append(
                CheckFinding("DANGLING_CONFLICT_ID", pid, f"{cid} not found in {rel_conflicts}")
            )
            return
        combined_text = "\n".join(matched_rows)
        combined_lower = combined_text.lower()
        missing_kw = [kw for kw in keywords if kw.lower() not in combined_lower]
        if missing_kw:
            errors.append(
                CheckFinding(
                    "CONFLICT_TOPIC_MISMATCH",
                    pid,
                    f"{cid} matched row lacks expected_topic_keywords {missing_kw}",
                )
            )
        if ("⏳" in combined_text or "待裁决" in combined_text) and res_state != "pending":
            errors.append(
                CheckFinding(
                    "CONFLICT_PENDING_STATE_MISMATCH",
                    pid,
                    f"{cid} is marked pending (⏳/待裁决) in CONFLICTS.md but resolution_state={res_state!r}",
                )
            )
        return

    if cid.startswith("ad:term:"):
        terms_path = _resolve_conflict_file(
            sage_hub, upstream_ref, "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json"
        )
        rel_terms = _rel_to_hub(sage_hub, terms_path)
        if not terms_path.is_file():
            errors.append(CheckFinding("TERM_SOURCE_MISSING", pid, f"terms.json not found at {rel_terms}"))
            return
        data = load_tolerant_json(terms_path)
        entries = data.get("terms", data if isinstance(data, list) else [])
        matched = next((t for t in entries if isinstance(t, dict) and t.get("id") == cid), None)
        if matched is None:
            errors.append(CheckFinding("DANGLING_CONFLICT_ID", pid, f"{cid} not found in {rel_terms}"))
            return
        blob = json.dumps(matched, ensure_ascii=False).lower()
        missing_kw = [kw for kw in keywords if kw.lower() not in blob]
        if missing_kw:
            errors.append(CheckFinding("CONFLICT_TOPIC_MISMATCH", pid, f"{cid} lacks keywords {missing_kw}"))
        return

    if cid.startswith("ad:rule:"):
        rules_path = _resolve_conflict_file(
            sage_hub, upstream_ref, "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json"
        )
        rel_rules = _rel_to_hub(sage_hub, rules_path)
        if not rules_path.is_file():
            errors.append(CheckFinding("RULE_SOURCE_MISSING", pid, f"rules.json not found at {rel_rules}"))
            return
        data = load_tolerant_json(rules_path)
        entries = data.get("rules", data if isinstance(data, list) else [])
        matched = next((r for r in entries if isinstance(r, dict) and r.get("id") == cid), None)
        if matched is None:
            errors.append(CheckFinding("DANGLING_CONFLICT_ID", pid, f"{cid} not found in {rel_rules}"))
            return
        blob = json.dumps(matched, ensure_ascii=False).lower()
        missing_kw = [kw for kw in keywords if kw.lower() not in blob]
        if missing_kw:
            errors.append(CheckFinding("CONFLICT_TOPIC_MISMATCH", pid, f"{cid} lacks keywords {missing_kw}"))


def check_domain(
    domain_dir: Path | str,
    *,
    sage_hub: Path | str | None = None,
    strict: bool = False,
    schema_path: Path | str | None = None,
    require_dist: bool = True,
) -> CheckReport:
    """Independently verify domain.yaml, dist/ artifacts, and optional cross-repo bindings."""
    d_path = Path(domain_dir).resolve()
    yaml_path = d_path / "domain.yaml"
    s_path = Path(schema_path).resolve() if schema_path is not None else _resolve_default_schema_path()

    if not yaml_path.is_file():
        return CheckReport(
            exit_code=2,
            status="PRECONDITION_UNMET",
            errors=[CheckFinding("PRECONDITION_UNMET", str(d_path), f"domain.yaml not found at {yaml_path}")],
        )
    if not s_path.is_file():
        return CheckReport(
            exit_code=2,
            status="PRECONDITION_UNMET",
            errors=[CheckFinding("PRECONDITION_UNMET", str(s_path), f"schema file not found at {s_path}")],
        )

    raw_bytes = yaml_path.read_bytes()
    source_sha = hashlib.sha256(raw_bytes).hexdigest()
    try:
        raw = yaml.safe_load(raw_bytes.decode("utf-8"))
    except yaml.YAMLError as exc:
        return CheckReport(
            exit_code=1,
            status="FAIL",
            errors=[CheckFinding("YAML_PARSE_ERROR", str(yaml_path), str(exc))],
        )
    if not isinstance(raw, dict):
        return CheckReport(
            exit_code=1,
            status="FAIL",
            errors=[CheckFinding("YAML_ROOT_INVALID", str(yaml_path), f"expected mapping, got {type(raw).__name__}")],
        )

    # Check --sage-hub precondition BEFORE semantic/probe failures so missing workspace exits 2
    hub_path: Path | None = None
    if sage_hub is not None:
        hub_path = Path(sage_hub).resolve()
        if not hub_path.is_dir():
            return CheckReport(
                exit_code=2,
                status="PRECONDITION_UNMET",
                errors=[CheckFinding("PRECONDITION_UNMET", "sage_hub", f"SAGE_HUB directory does not exist: {hub_path}")],
            )
        target_repos = raw.get("manifest", {}).get("target_repos") or []
        missing_repos = [
            tr["repo"]
            for tr in target_repos
            if isinstance(tr, dict) and isinstance(tr.get("repo"), str) and not (hub_path / tr["repo"]).is_dir()
        ]
        if missing_repos:
            return CheckReport(
                exit_code=2,
                status="PRECONDITION_UNMET",
                errors=[
                    CheckFinding(
                        "PRECONDITION_UNMET",
                        "target_repos",
                        f"missing target repo directories under {hub_path}: {', '.join(missing_repos)}",
                    )
                ],
            )

    errors: list[CheckFinding] = []
    warnings: list[CheckFinding] = []
    info: list[CheckFinding] = []

    # 1. Draft 2020-12 JSON Schema validation
    schema = json.loads(s_path.read_text(encoding="utf-8"))
    validator = Draft202012Validator(schema)
    for err in sorted(validator.iter_errors(raw), key=lambda e: list(e.path)):
        loc = ".".join(str(p) for p in err.path) or "<root>"
        errors.append(CheckFinding("SCHEMA_VIOLATION", loc, err.message))

    if errors:
        return CheckReport(exit_code=1, status="FAIL", errors=errors, warnings=warnings, info=info)

    # 2. Semantic invariants: ID uniqueness, reference closure, profile qualifiers, bool guards, TODO promotion lock
    seen_ids: set[str] = set()
    entity_ids: set[str] = set()
    caliber_ids: set[str] = set()
    policy_ids: set[str] = set()

    def _register_id(item_id: str, bucket: set[str] | None = None) -> None:
        if item_id in seen_ids:
            errors.append(CheckFinding("DUPLICATE_ID", item_id, "duplicate identifier within domain"))
        seen_ids.add(item_id)
        if bucket is not None:
            bucket.add(item_id)

    for ent in raw["entities_and_crosswalks"]["entities"]:
        _register_id(ent["id"], entity_ids)
    for cw in raw["entities_and_crosswalks"]["crosswalks"]:
        _register_id(cw["id"])
        if cw["entity_id"] not in entity_ids:
            errors.append(CheckFinding("DANGLING_ENTITY_REF", cw["id"], f"unknown entity_id '{cw['entity_id']}'"))

    profile_name = raw["manifest"]["qualifier_profile"]
    profile_req = _INDEPENDENT_PROFILE_QUALIFIERS.get(profile_name, {})
    for cal in raw["calibers"]:
        cid = cal["id"]
        _register_id(cid, caliber_ids)
        quals = cal["qualifiers"]
        for req_k, allowed_vals in profile_req.items():
            if req_k not in quals:
                errors.append(
                    CheckFinding("MISSING_PROFILE_QUALIFIER", cid, f"missing '{req_k}' for profile '{profile_name}'")
                )
                continue
            qv = quals[req_k]
            if not _TODO_RE.match(qv) and qv not in allowed_vals:
                errors.append(
                    CheckFinding(
                        "INVALID_QUALIFIER_ENUM",
                        cid,
                        f"qualifier {req_k}={qv!r} not in allowed enum {sorted(allowed_vals)}",
                    )
                )
        todo_hits = _find_todo_paths(cal)
        if cal["governance_state"] == "enforced" and todo_hits:
            errors.append(
                CheckFinding(
                    "ILLEGAL_TODO_PROMOTION",
                    cid,
                    f"enforced caliber cannot contain TODO-confirm placeholders: {todo_hits}",
                )
            )
        if cal["governance_state"] == "enforced" and all(
            b["binding_state"] == "planned_target" for b in cal["bindings"]
        ):
            errors.append(
                CheckFinding("ILLEGAL_PLANNED_ENFORCED", cid, "all bindings are planned_target; cannot be enforced")
            )

    for pol in raw["policies"]:
        pid = pol["id"]
        _register_id(pid, policy_ids)
        val = pol["value"]
        # Explicit bool-vs-number defense for numeric rule kinds
        if pol["rule_kind"] in {"threshold_min", "threshold_max"} and isinstance(val, bool):
            errors.append(
                CheckFinding("BOOL_THRESHOLD_FORBIDDEN", pid, f"boolean value {val!r} cannot masquerade as numeric threshold")
            )
        if isinstance(pol.get("review_cycle_days"), bool):
            errors.append(CheckFinding("BOOL_FIELD_FORBIDDEN", pid, "review_cycle_days cannot be boolean"))

        todo_hits = _find_todo_paths(pol)
        if pol["governance_state"] == "enforced":
            if todo_hits:
                errors.append(
                    CheckFinding(
                        "ILLEGAL_TODO_PROMOTION",
                        pid,
                        f"enforced policy cannot contain TODO-confirm placeholders: {todo_hits}",
                    )
                )
            cb = pol.get("conflict_binding")
            if cb and cb.get("resolution_state") == "pending":
                errors.append(
                    CheckFinding(
                        "ILLEGAL_PENDING_PROMOTION",
                        pid,
                        f"enforced policy cannot bind pending conflict {cb.get('conflict_id')}",
                    )
                )
            if all(b["binding_state"] == "planned_target" for b in pol["bindings"]):
                errors.append(
                    CheckFinding("ILLEGAL_PLANNED_ENFORCED", pid, "all bindings are planned_target; cannot be enforced")
                )

    for gate in raw["action_gates"]:
        gid = gate["id"]
        _register_id(gid)
        for pid in gate["evaluated_policies"]:
            if pid not in policy_ids:
                errors.append(CheckFinding("DANGLING_POLICY_REF", gid, f"unknown evaluated_policy '{pid}'"))
        for cid in gate["required_calibers"]:
            if cid not in caliber_ids:
                errors.append(CheckFinding("DANGLING_CALIBER_REF", gid, f"unknown required_caliber '{cid}'"))

    for bp in raw["forbidden_bypasses"]:
        _register_id(bp["id"])
        if isinstance(bp.get("max_allowed_occurrences"), bool):
            errors.append(CheckFinding("BOOL_FIELD_FORBIDDEN", bp["id"], "max_allowed_occurrences cannot be boolean"))

    # 3. Compiled dist/ consistency verification
    if require_dist:
        _check_dist_artifacts(d_path, raw, source_sha, errors)

    # 4. Cross-repo live probes (only when sage_hub is supplied)
    if hub_path is not None:
        all_bound_items: list[tuple[str, str | None, dict[str, Any] | None, list[dict[str, Any]]]] = []
        for ent in raw["entities_and_crosswalks"]["entities"]:
            if ent.get("bindings"):
                all_bound_items.append((ent["id"], None, None, ent["bindings"]))
        for cw in raw["entities_and_crosswalks"]["crosswalks"]:
            all_bound_items.append((cw["id"], None, None, cw["bindings"]))
        for cal in raw["calibers"]:
            all_bound_items.append((cal["id"], cal["governance_state"], cal, cal["bindings"]))
        for pol in raw["policies"]:
            all_bound_items.append((pol["id"], pol["governance_state"], pol, pol["bindings"]))
        for gate in raw["action_gates"]:
            all_bound_items.append((gate["id"], None, None, gate["bindings"]))

        for item_id, gov_state, item_obj, bindings in all_bound_items:
            for b in bindings:
                repo_dir = hub_path / b["repo"]
                if not repo_dir.is_dir():
                    errors.append(
                        CheckFinding("UNKNOWN_BINDING_REPO", item_id, f"repo '{b['repo']}' missing under {hub_path}")
                    )
                    continue
                res = run_code_binding_probe(repo_dir, b)
                if not res.found:
                    if b["binding_state"] == "verified_present":
                        errors.append(
                            CheckFinding(
                                "BINDING_NOT_FOUND",
                                item_id,
                                f"{b['repo']}/{b['path']} ({b['locator_kind']}={b['locator_expr']}): {res.detail}",
                            )
                        )
                    else:
                        if gov_state == "enforced":
                            errors.append(
                                CheckFinding(
                                    "PLANNED_BINDING_ENFORCED",
                                    item_id,
                                    f"planned_target {b['locator_expr']} missing yet item is enforced",
                                )
                            )
                        else:
                            info.append(
                                CheckFinding(
                                    "PLANNED_TARGET_EVOLVING",
                                    item_id,
                                    f"planned_target {b['repo']}/{b['path']}:{b['locator_expr']} not yet merged",
                                    severity="INFO",
                                )
                            )
                    continue

                pinned = b.get("pinned_line")
                if pinned is not None and res.line is not None and pinned != res.line:
                    finding = CheckFinding(
                        "LINE_DRIFT_WARN",
                        item_id,
                        f"{b['repo']}/{b['path']} pinned_line={pinned} != actual={res.line} ({b['locator_expr']})",
                        severity="ERROR" if strict else "WARN",
                    )
                    if strict:
                        errors.append(finding)
                    else:
                        warnings.append(finding)

                # Cross-check probed dict value (e.g. PARAMETER_SCHEMA entry default/unit) with strict bool defense
                if (
                    item_obj is not None
                    and "rule_kind" in item_obj
                    and b["locator_kind"] == "ast_dict_key"
                    and isinstance(res.value, dict)
                    and "default" in res.value
                ):
                    pol_val = item_obj["value"]
                    probed_def = res.value["default"]
                    if isinstance(pol_val, bool) or isinstance(probed_def, bool):
                        if type(pol_val) is not type(probed_def) or pol_val != probed_def:
                            errors.append(
                                CheckFinding(
                                    "BOOL_VALUE_MISMATCH",
                                    item_id,
                                    f"strict bool/value mismatch: policy={pol_val!r} vs code default={probed_def!r}",
                                )
                            )
                    elif is_real_number(pol_val) and is_real_number(probed_def):
                        if float(pol_val) != float(probed_def):
                            errors.append(
                                CheckFinding(
                                    "THRESHOLD_VALUE_MISMATCH",
                                    item_id,
                                    f"policy value {pol_val} != code default {probed_def} ({b['locator_expr']})",
                                )
                            )
                    if "unit" in res.value and str(item_obj.get("unit")) != str(res.value["unit"]):
                        errors.append(
                            CheckFinding(
                                "UNIT_MISMATCH",
                                item_id,
                                f"policy unit {item_obj.get('unit')!r} != code unit {res.value['unit']!r}",
                            )
                        )

        for pol in raw["policies"]:
            _check_conflict_binding(hub_path, pol, errors)

        for bp in raw["forbidden_bypasses"]:
            repo_dir = hub_path / bp["repo"]
            if not repo_dir.is_dir():
                errors.append(CheckFinding("UNKNOWN_BYPASS_REPO", bp["id"], f"repo '{bp['repo']}' missing"))
                continue
            scan = scan_forbidden_bypass(repo_dir, bp)
            if scan.breached:
                sample = ", ".join(scan.locations[:10])
                more = f" (+{len(scan.locations) - 10} more)" if len(scan.locations) > 10 else ""
                errors.append(
                    CheckFinding(
                        "BYPASS_RATCHET_BREACH",
                        bp["id"],
                        f"actual={scan.actual_count} > max_allowed={scan.max_allowed} hits=[{sample}{more}]",
                    )
                )
            elif scan.can_tighten:
                info.append(
                    CheckFinding(
                        "RATCHET_CAN_TIGHTEN",
                        bp["id"],
                        f"actual={scan.actual_count} < max_allowed={scan.max_allowed}; ratchet can be tightened",
                        severity="INFO",
                    )
                )

    if errors:
        return CheckReport(exit_code=1, status="FAIL", errors=errors, warnings=warnings, info=info)
    return CheckReport(exit_code=0, status="PASS", errors=errors, warnings=warnings, info=info)
