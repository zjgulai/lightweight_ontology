"""Dimensionality-reduction projection loss & entailment-preservation analyzer."""
from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import yaml

VALID_PROJECTIONS = ("guest_public", "bot_prompt", "mcp_compact")


class LossReportError(RuntimeError):
    """Raised on invalid projection name or unreadable domain.yaml."""


def _count_fields(items: list[dict[str, Any]]) -> int:
    return sum(len(item) for item in items)


def compute_loss_report(domain_dir: Path | str, projection: str) -> dict[str, Any]:
    """Simulate projection and verify entailment preservation."""
    if projection not in VALID_PROJECTIONS:
        raise LossReportError(f"unsupported projection {projection!r}; choose from {VALID_PROJECTIONS}")
    yaml_path = Path(domain_dir).resolve() / "domain.yaml"
    if not yaml_path.is_file():
        raise FileNotFoundError(f"domain.yaml not found at {yaml_path}")
    raw = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise LossReportError("domain.yaml root must be a mapping")

    crosswalks = copy.deepcopy(raw.get("entities_and_crosswalks", {}).get("crosswalks", []))
    calibers = copy.deepcopy(raw.get("calibers", []))
    policies = copy.deepcopy(raw.get("policies", []))
    gates = copy.deepcopy(raw.get("action_gates", []))

    total_items = len(crosswalks) + len(calibers) + len(policies) + len(gates)
    total_fields_before = _count_fields(crosswalks) + _count_fields(calibers) + _count_fields(policies) + _count_fields(gates)

    held_items: list[dict[str, str]] = []
    dropped_items: list[str] = []
    projected_crosswalks: list[dict[str, Any]] = []
    projected_calibers: list[dict[str, Any]] = []
    projected_policies: list[dict[str, Any]] = []
    projected_gates: list[dict[str, Any]] = []

    if projection == "guest_public":
        for cw in crosswalks:
            cw_out = {k: v for k, v in cw.items() if k != "bindings"}
            projected_crosswalks.append(cw_out)
        for cal in calibers:
            if cal["governance_state"] in {"hold_pending_signoff", "draft"}:
                dropped_items.append(cal["id"])
                held_items.append(
                    {"item_id": cal["id"], "item_kind": "caliber", "governance_state": cal["governance_state"], "reason": "excluded from guest_public projection"}
                )
                continue
            projected_calibers.append({k: v for k, v in cal.items() if k != "bindings"})
        for pol in policies:
            if pol["governance_state"] in {"hold_pending_signoff", "draft"}:
                dropped_items.append(pol["id"])
                held_items.append(
                    {"item_id": pol["id"], "item_kind": "policy", "governance_state": pol["governance_state"], "reason": "excluded from guest_public projection"}
                )
                continue
            projected_policies.append({k: v for k, v in pol.items() if k != "bindings"})
        for gate in gates:
            projected_gates.append({k: v for k, v in gate.items() if k != "bindings"})

    elif projection == "bot_prompt":
        projected_crosswalks = crosswalks
        for cal in calibers:
            if cal["governance_state"] == "hold_pending_signoff":
                dropped_items.append(cal["id"])
                held_items.append(
                    {"item_id": cal["id"], "item_kind": "caliber", "governance_state": "hold_pending_signoff", "reason": "FILTERED: hold_pending_signoff blocked from bot_prompt"}
                )
                continue
            projected_calibers.append({k: v for k, v in cal.items() if k != "bindings"})
        for pol in policies:
            cb = pol.get("conflict_binding") or {}
            if pol["governance_state"] == "hold_pending_signoff" or cb.get("resolution_state") == "pending":
                dropped_items.append(pol["id"])
                reason = (
                    "FILTERED: pending conflict blocked from bot_prompt"
                    if cb.get("resolution_state") == "pending"
                    else "FILTERED: hold_pending_signoff blocked from bot_prompt"
                )
                held_items.append(
                    {"item_id": pol["id"], "item_kind": "policy", "governance_state": pol["governance_state"], "reason": reason}
                )
                continue
            projected_policies.append({k: v for k, v in pol.items() if k != "bindings"})
        for gate in gates:
            projected_gates.append({k: v for k, v in gate.items() if k != "bindings"})

    elif projection == "mcp_compact":
        for cw in crosswalks:
            keep = {k: v for k, v in cw.items() if k in {"id", "entity_id", "external_system", "granularity", "external_term", "internal_term", "match_precision", "difference_note"}}
            projected_crosswalks.append(keep)
        for cal in calibers:
            keep = {k: v for k, v in cal.items() if k in {"id", "name", "formula_expr", "unit", "value_type", "qualifiers", "disambiguation_group", "qualifier_badge", "governance_state"}}
            projected_calibers.append(keep)
        for pol in policies:
            keep = {k: v for k, v in pol.items() if k in {"id", "name", "epistemic_kind", "governance_state", "rule_kind", "value", "unit", "applies_to_scope", "conflict_binding"}}
            projected_policies.append(keep)
        for gate in gates:
            vc = gate["verdict_contract"]
            projected_gates.append(
                {
                    "id": gate["id"],
                    "surface_type": gate["surface_type"],
                    "target_identifier": gate["target_identifier"],
                    "min_rbac_role": gate["min_rbac_role"],
                    "evaluated_policies": gate["evaluated_policies"],
                    "required_calibers": gate["required_calibers"],
                    "verdict_contract": {
                        "violation": {"error_code": vc["violation"]["error_code"], "condition": vc["violation"]["condition"]},
                        "filtered": {"require_loss_report": vc["filtered"]["require_loss_report"], "condition": vc["filtered"]["condition"]},
                        "allowed": {"condition": vc["allowed"]["condition"]},
                        "fail_closed": vc["fail_closed"],
                    },
                }
            )

    retained_count = len(projected_crosswalks) + len(projected_calibers) + len(projected_policies) + len(projected_gates)
    total_fields_after = (
        _count_fields(projected_crosswalks)
        + _count_fields(projected_calibers)
        + _count_fields(projected_policies)
        + _count_fields(projected_gates)
    )
    field_retention_ratio = round(total_fields_after / max(total_fields_before, 1), 4)

    # Entailment preservation check
    entailment_violations: list[str] = []
    for cal in projected_calibers:
        if cal.get("disambiguation_group") and not str(cal.get("qualifier_badge") or "").strip():
            entailment_violations.append(f"caliber '{cal['id']}' lost qualifier_badge under {projection}")
        if projection in {"guest_public", "bot_prompt"} and cal.get("governance_state") == "hold_pending_signoff":
            entailment_violations.append(f"hold caliber '{cal['id']}' leaked into {projection}")
    for cw in projected_crosswalks:
        if cw.get("match_precision") != "exact" and not str(cw.get("difference_note") or "").strip():
            entailment_violations.append(f"crosswalk '{cw['id']}' lost difference_note under {projection}")
    for pol in projected_policies:
        if projection in {"guest_public", "bot_prompt"} and pol.get("governance_state") == "hold_pending_signoff":
            entailment_violations.append(f"hold policy '{pol['id']}' leaked into {projection}")

    return {
        "domain_id": raw["manifest"]["domain_id"],
        "projection": projection,
        "total_items": total_items,
        "retained_count": retained_count,
        "dropped_count": len(dropped_items),
        "dropped_items": sorted(dropped_items),
        "held_items": held_items,
        "fields_before": total_fields_before,
        "fields_after": total_fields_after,
        "field_retention_ratio": field_retention_ratio,
        "entailment_preserved": len(entailment_violations) == 0,
        "entailment_violations": entailment_violations,
    }


def format_loss_report(report: dict[str, Any], fmt: str = "markdown") -> str:
    if fmt == "json":
        return json.dumps(report, indent=2, ensure_ascii=False)
    lines = [
        f"# Projection Loss Report: `{report['domain_id']}` -> `{report['projection']}`",
        "",
        f"- **Items**: retained={report['retained_count']} / total={report['total_items']} (dropped={report['dropped_count']})",
        f"- **Field Retention Ratio**: `{report['field_retention_ratio']}` ({report['fields_after']}/{report['fields_before']})",
        f"- **Entailment Preserved**: `{report['entailment_preserved']}`",
    ]
    if report["held_items"]:
        lines += ["", "## Held / Filtered Queue"]
        for item in report["held_items"]:
            lines.append(f"- `{item['item_id']}` ({item['item_kind']}, state=`{item['governance_state']}`): {item['reason']}")
    if report["entailment_violations"]:
        lines += ["", "## Entailment Violations"]
        for v in report["entailment_violations"]:
            lines.append(f"- {v}")
    return "\n".join(lines)
