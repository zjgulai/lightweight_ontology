"""Static change-impact blast-radius analyzer for domain.yaml."""
from __future__ import annotations

import json
from collections import deque
from pathlib import Path
from typing import Any

import yaml


class BlastRadiusError(RuntimeError):
    """Raised when the requested item is missing or domain.yaml is invalid."""


def _binding_key(b: dict[str, Any]) -> str:
    return f"{b['repo']}/{b['path']}::{b['locator_kind']}={b['locator_expr']}"


def analyze_blast_radius(domain_dir: Path | str, item_id: str) -> dict[str, Any]:
    """Compute direct and transitive downstream impact for a given item ID."""
    yaml_path = Path(domain_dir).resolve() / "domain.yaml"
    if not yaml_path.is_file():
        raise FileNotFoundError(f"domain.yaml not found at {yaml_path}")
    raw = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise BlastRadiusError("domain.yaml root must be a mapping")

    items_by_id: dict[str, tuple[str, dict[str, Any]]] = {}
    for ent in raw.get("entities_and_crosswalks", {}).get("entities", []):
        items_by_id[ent["id"]] = ("entity", ent)
    for cw in raw.get("entities_and_crosswalks", {}).get("crosswalks", []):
        items_by_id[cw["id"]] = ("crosswalk", cw)
    for cal in raw.get("calibers", []):
        items_by_id[cal["id"]] = ("caliber", cal)
    for pol in raw.get("policies", []):
        items_by_id[pol["id"]] = ("policy", pol)
    for gate in raw.get("action_gates", []):
        items_by_id[gate["id"]] = ("action_gate", gate)
    for bp in raw.get("forbidden_bypasses", []):
        items_by_id[bp["id"]] = ("forbidden_bypass", bp)

    if item_id not in items_by_id:
        raise BlastRadiusError(f"item '{item_id}' not found in {yaml_path}")

    # Build directed impact edges: upstream -> set(downstream)
    adj: dict[str, set[str]] = {k: set() for k in items_by_id}
    by_binding: dict[str, list[str]] = {}

    for iid, (kind, obj) in items_by_id.items():
        for b in obj.get("bindings") or []:
            by_binding.setdefault(_binding_key(b), []).append(iid)
        if kind == "crosswalk" and obj.get("entity_id") in adj:
            adj[obj["entity_id"]].add(iid)
        elif kind == "action_gate":
            for pid in obj.get("evaluated_policies", []):
                if pid in adj:
                    adj[pid].add(iid)
            for cid in obj.get("required_calibers", []):
                if cid in adj:
                    adj[cid].add(iid)

    # Shared code binding couples calibers <-> policies on the same source symbol
    for linked_ids in by_binding.values():
        if len(linked_ids) > 1:
            for src in linked_ids:
                for dst in linked_ids:
                    if src != dst and items_by_id[src][0] in {"caliber", "policy"} and items_by_id[dst][0] in {"caliber", "policy"}:
                        adj[src].add(dst)

    direct = sorted(adj[item_id])
    visited: set[str] = {item_id}
    transitive: list[str] = []
    queue: deque[str] = deque(direct)
    while queue:
        cur = queue.popleft()
        if cur in visited:
            continue
        visited.add(cur)
        transitive.append(cur)
        for nxt in sorted(adj.get(cur, set())):
            if nxt not in visited:
                queue.append(nxt)

    impacted_all = [item_id] + transitive
    affected_gates: list[str] = []
    affected_surfaces: list[str] = []
    code_coords: set[str] = set()
    conflict_refs: set[str] = set()
    has_enforced = False

    for iid in impacted_all:
        kind, obj = items_by_id[iid]
        if obj.get("governance_state") == "enforced":
            has_enforced = True
        if kind == "action_gate":
            affected_gates.append(iid)
            affected_surfaces.append(f"{obj['surface_type']}:{obj['target_identifier']}")
        for b in obj.get("bindings") or []:
            line_suffix = f":{b['pinned_line']}" if b.get("pinned_line") else ""
            code_coords.add(f"{b['repo']}/{b['path']}{line_suffix} ({b['locator_kind']}={b['locator_expr']})")
        cb = obj.get("conflict_binding")
        if isinstance(cb, dict) and cb.get("conflict_id"):
            conflict_refs.add(cb["conflict_id"])

    if has_enforced and affected_gates:
        risk_level = "CRITICAL"
    elif affected_gates or len(code_coords) >= 2:
        risk_level = "HIGH"
    elif transitive or code_coords:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    return {
        "domain_id": raw["manifest"]["domain_id"],
        "target_item": item_id,
        "target_kind": items_by_id[item_id][0],
        "risk_level": risk_level,
        "direct_impact": direct,
        "transitive_impact": sorted(transitive),
        "affected_action_gates": sorted(set(affected_gates)),
        "affected_surfaces": sorted(set(affected_surfaces)),
        "affected_code_bindings": sorted(code_coords),
        "affected_conflict_bindings": sorted(conflict_refs),
    }


def format_blast_radius(report: dict[str, Any], fmt: str = "markdown") -> str:
    if fmt == "json":
        return json.dumps(report, indent=2, ensure_ascii=False)
    lines = [
        f"# Blast Radius Report: `{report['target_item']}` ({report['target_kind']})",
        "",
        f"- **Domain**: `{report['domain_id']}`",
        f"- **Risk Level**: `{report['risk_level']}`",
        f"- **Direct Impact ({len(report['direct_impact'])})**: {', '.join(report['direct_impact']) or 'None'}",
        f"- **Transitive Impact ({len(report['transitive_impact'])})**: {', '.join(report['transitive_impact']) or 'None'}",
        f"- **Affected Action Gates**: {', '.join(report['affected_action_gates']) or 'None'}",
        f"- **Affected Surfaces**: {', '.join(report['affected_surfaces']) or 'None'}",
        f"- **Affected Conflict Bindings**: {', '.join(report['affected_conflict_bindings']) or 'None'}",
        "",
        "## Affected Code Bindings",
    ]
    if report["affected_code_bindings"]:
        for coord in report["affected_code_bindings"]:
            lines.append(f"- `{coord}`")
    else:
        lines.append("- None")
    return "\n".join(lines)
