"""Federated multi-domain ontology portfolio verifier and maturity matrix generator.

Zero-Shared-Logic Invariant:
  - Uses ONLY Python stdlib, PyYAML, ontokit.ast_probes, and ontokit.independent_checker.
  - MUST NOT import ontokit.compiler or ontokit.schema.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from ontokit.ast_probes import scan_forbidden_bypass
from ontokit.independent_checker import CheckFinding, CheckReport, check_domain

_TODO_RE = re.compile(r"^TODO-confirm:\s+\S.*$")
_REPO_ROOT = Path(__file__).resolve().parents[2]


def _display_portfolio_path(target: Path) -> str:
    resolved = target.resolve()
    for base in (_REPO_ROOT, Path.cwd().resolve()):
        try:
            return resolved.relative_to(base).as_posix() or "."
        except ValueError:
            continue
    return target.name


@dataclass(frozen=True)
class EntityOccurrence:
    domain_id: str
    entity_id: str
    label: str
    kind: str
    primary_key: str
    key_fields: tuple[str, ...]
    crosswalk_count: int


@dataclass(frozen=True)
class DomainMaturityRow:
    domain_id: str
    dir_name: str
    title: str
    qualifier_profile: str
    asof: str
    bundle_sha256: str
    check_report: CheckReport
    entity_count: int
    crosswalk_count: int
    caliber_count: int
    policy_count: int
    action_gate_count: int
    bypass_rule_count: int
    fact_count: int
    supplied_policy_count: int
    enforced_count: int
    shadow_audit_count: int
    hold_pending_signoff_count: int
    draft_count: int
    todo_confirm_blocker_count: int
    bypass_tracked_debt_rules: int
    bypass_clean_rules: int
    bypass_max_allowed_total: int
    bypass_actual_total: int | None
    mcp_uris: tuple[str, ...]
    mcp_meta: dict[str, dict[str, Any]]
    bypass_details: tuple[dict[str, Any], ...]

    @property
    def total_items(self) -> int:
        return (
            self.entity_count
            + self.crosswalk_count
            + self.caliber_count
            + self.policy_count
            + self.action_gate_count
            + self.bypass_rule_count
        )


@dataclass
class PortfolioReport:
    exit_code: int  # 0=PASS, 1=FAIL, 2=PRECONDITION_UNMET
    status: str
    domains_root: Path
    domain_rows: list[DomainMaturityRow] = field(default_factory=list)
    federation_errors: list[CheckFinding] = field(default_factory=list)
    shared_entities: dict[str, list[EntityOccurrence]] = field(default_factory=dict)
    all_entities: dict[str, list[EntityOccurrence]] = field(default_factory=dict)
    out_path: Path | None = None

    def format_lines(self) -> list[str]:
        total_domains = len(self.domain_rows)
        domain_err_count = sum(len(r.check_report.errors) for r in self.domain_rows)
        fed_err_count = len(self.federation_errors)
        shared_count = len(self.shared_entities)
        total_uris = sum(len(r.mcp_uris) for r in self.domain_rows)
        lines = [
            f"PORTFOLIO: {self.status} (domains={total_domains}, domain_errors={domain_err_count}, "
            f"federation_errors={fed_err_count}, shared_entities={shared_count}, mcp_uris={total_uris})"
        ]
        for row in self.domain_rows:
            r = row.check_report
            bypass_str = (
                f"{row.bypass_actual_total}/{row.bypass_max_allowed_total}"
                if row.bypass_actual_total is not None
                else f"-/{row.bypass_max_allowed_total}"
            )
            lines.append(
                f" [DOMAIN:{r.status}] {row.domain_id} (items={row.total_items}, "
                f"fact={row.fact_count}, supplied={row.supplied_policy_count}, "
                f"enforced={row.enforced_count}, shadow={row.shadow_audit_count}, "
                f"hold={row.hold_pending_signoff_count}, blockers={row.todo_confirm_blocker_count}, "
                f"bypass={bypass_str})"
            )
            for err in r.errors:
                lines.append(f"   [ERROR:{err.code}] {row.domain_id}/{err.item_id}: {err.message}")
            for warn in r.warnings:
                lines.append(f"   [WARN:{warn.code}] {row.domain_id}/{warn.item_id}: {warn.message}")
        for ferr in self.federation_errors:
            lines.append(f" [ERROR:{ferr.code}] {ferr.item_id}: {ferr.message}")
        if self.out_path is not None:
            lines.append(f" matrix_written={_display_portfolio_path(self.out_path)}")
        return lines


def _count_todo_strings(obj: Any) -> int:
    if isinstance(obj, str):
        return 1 if _TODO_RE.match(obj) else 0
    if isinstance(obj, dict):
        return sum(_count_todo_strings(v) for v in obj.values())
    if isinstance(obj, list):
        return sum(_count_todo_strings(v) for v in obj)
    return 0


def _compute_fallback_blockers(raw: dict[str, Any]) -> int:
    count = 0
    for cal in raw.get("calibers") or []:
        if isinstance(cal, dict):
            count += _count_todo_strings(cal.get("qualifiers"))
    for pol in raw.get("policies") or []:
        if isinstance(pol, dict):
            count += _count_todo_strings(pol.get("value"))
            cb = pol.get("conflict_binding")
            if isinstance(cb, dict) and cb.get("resolution_state") == "pending":
                count += 1
    return count


def render_portfolio_matrix_markdown(report: PortfolioReport) -> str:
    """Render enterprise-wide federated ontology governance matrix in Markdown."""
    rows = report.domain_rows
    tot_ent = sum(r.entity_count for r in rows)
    tot_cw = sum(r.crosswalk_count for r in rows)
    tot_cal = sum(r.caliber_count for r in rows)
    tot_pol = sum(r.policy_count for r in rows)
    tot_gate = sum(r.action_gate_count for r in rows)
    tot_bp = sum(r.bypass_rule_count for r in rows)
    tot_items = sum(r.total_items for r in rows)
    tot_fact = sum(r.fact_count for r in rows)
    tot_sup = sum(r.supplied_policy_count for r in rows)
    tot_enf = sum(r.enforced_count for r in rows)
    tot_shd = sum(r.shadow_audit_count for r in rows)
    tot_hld = sum(r.hold_pending_signoff_count for r in rows)
    tot_blk = sum(r.todo_confirm_blocker_count for r in rows)
    tot_bp_max = sum(r.bypass_max_allowed_total for r in rows)
    has_live_bp = bool(rows) and all(r.bypass_actual_total is not None for r in rows)
    tot_bp_act_str = (
        f"{sum(r.bypass_actual_total or 0 for r in rows)} / {tot_bp_max}"
        if has_live_bp
        else f"— / {tot_bp_max}"
    )
    total_uris = sum(len(r.mcp_uris) for r in rows)
    uri_conflicts = sum(1 for e in report.federation_errors if e.code == "FEDERATION_MCP_URI_CONFLICT")
    key_mismatches = sum(1 for e in report.federation_errors if e.code == "FEDERATION_ENTITY_KEY_MISMATCH")

    lines: list[str] = [
        "<!-- AUTO-GENERATED BY ontokit portfolio — DO NOT EDIT MANUALLY -->",
        "# 企业全域轻量本体联邦资产总表 (Federated Ontology Portfolio Matrix)",
        "",
        f"- **Portfolio Verdict**: `{report.status}` (`exit_code={report.exit_code}`)",
        f"- **Federated Domains**: `{len(rows)}` · **Total Governed Items**: `{tot_items}` "
        f"(`entities={tot_ent}`, `crosswalks={tot_cw}`, `calibers={tot_cal}`, `policies={tot_pol}`, "
        f"`action_gates={tot_gate}`, `forbidden_bypasses={tot_bp}`)",
        f"- **MCP Resource Namespace**: `{total_uris}` `ontology://` URIs · **URI Conflicts**: `{uri_conflicts}`",
        f"- **Shared Core Entities**: `{len(report.shared_entities)}` · **Primary-Key Mismatches**: `{key_mismatches}`",
        f"- **Epistemic Split (Policies)**: `fact={tot_fact}` vs `supplied_policy={tot_sup}`",
        f"- **Governance Maturity (Calibers + Policies)**: `enforced={tot_enf}`, `shadow_audit={tot_shd}`, "
        f"`hold_pending_signoff={tot_hld}` · **Active `TODO-confirm`/Pending Blockers**: `{tot_blk}`",
        f"- **Hardcoded Bypass Debt Watermark**: `{tot_bp_act_str}`",
        "",
        "## 1. 全域业务语义域治理成熟度总表 (Domain Governance Maturity Matrix)",
        "",
        "| Domain ID | Qualifier Profile | Check | Entities / Crosswalks | Calibers / Policies / Gates | Epistemic (`fact` / `supplied`) | Governance (`enforced` / `shadow` / `hold`) | `TODO` Blockers | Bypass Debt (`actual/max`) | Bundle SHA-256 |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]

    for r in rows:
        bp_cell = (
            f"`{r.bypass_actual_total}/{r.bypass_max_allowed_total}`"
            if r.bypass_actual_total is not None
            else f"`—/{r.bypass_max_allowed_total}`"
        )
        sha_short = f"`{r.bundle_sha256[:12]}…`" if len(r.bundle_sha256) >= 12 else f"`{r.bundle_sha256 or '—'}`"
        lines.append(
            f"| `{r.domain_id}` | `{r.qualifier_profile}` | `{r.check_report.status}` | "
            f"{r.entity_count} / {r.crosswalk_count} | "
            f"{r.caliber_count} / {r.policy_count} / {r.action_gate_count} | "
            f"{r.fact_count} / {r.supplied_policy_count} | "
            f"{r.enforced_count} / {r.shadow_audit_count} / {r.hold_pending_signoff_count} | "
            f"{r.todo_confirm_blocker_count} | {bp_cell} | {sha_short} |"
        )

    lines.append(
        f"| **PORTFOLIO TOTAL ({len(rows)} Domains)** | — | **`{report.status}`** | "
        f"**{tot_ent} / {tot_cw}** | **{tot_cal} / {tot_pol} / {tot_gate}** | "
        f"**{tot_fact} / {tot_sup}** | **{tot_enf} / {tot_shd} / {tot_hld}** | "
        f"**{tot_blk}** | **`{tot_bp_act_str}`** | — |"
    )

    lines += [
        "",
        "## 2. 共享核心实体与主键联邦对齐映射表 (Entity Federation & Primary-Key Alignment)",
        "",
        "| Entity ID | Scope | `kind` | Primary Key (`key_fields[0]`) | All `key_fields` | Participating Domains | Bound Crosswalks | Alignment |",
        "|---|---|---|---|---|---|---|---|",
    ]

    ordered_eids = sorted(
        report.all_entities.keys(),
        key=lambda eid: (0 if len(report.all_entities[eid]) >= 2 else 1, eid),
    )
    for eid in ordered_eids:
        occs = report.all_entities[eid]
        kinds = sorted({o.kind for o in occs})
        pks = sorted({o.primary_key for o in occs})
        all_kf = sorted({", ".join(o.key_fields) for o in occs})
        dom_list = ", ".join(f"`{o.domain_id}`" for o in occs)
        cw_sum = sum(o.crosswalk_count for o in occs)
        is_shared = len(occs) >= 2
        scope_tag = f"SHARED ({len(occs)} domains)" if is_shared else "DOMAIN_LOCAL"
        aligned = len(kinds) == 1 and len(pks) == 1
        align_tag = "`ALIGNED`" if aligned else "`FEDERATION_ENTITY_KEY_MISMATCH`"
        lines.append(
            f"| `{eid}` | {scope_tag} | `{ ' | '.join(kinds) }` | `{ ' | '.join(pks) }` | "
            f"`{ ' ; '.join(all_kf) }` | {dom_list} | {cw_sum} | {align_tag} |"
        )

    lines += [
        "",
        "## 3. 联邦 MCP 资源命名空间目录 (`ontology://` URI Zero-Conflict Registry)",
        "",
        "| MCP Resource URI | Owner Domain | Exported Items | Excluded Hold Items | Bundle SHA-256 Prefix | Namespace Status |",
        "|---|---|---|---|---|---|",
    ]
    uri_owner_counts: dict[str, int] = {}
    for r in rows:
        for u in r.mcp_uris:
            uri_owner_counts[u] = uri_owner_counts.get(u, 0) + 1
    for r in rows:
        sha_short = f"`{r.bundle_sha256[:12]}…`" if len(r.bundle_sha256) >= 12 else "`—`"
        for u in r.mcp_uris:
            meta = r.mcp_meta.get(u, {})
            exp_cnt = meta.get("exported_count", "—")
            exc_cnt = meta.get("excluded_count", 0)
            ns_status = "`ZERO_CONFLICT`" if uri_owner_counts.get(u, 0) == 1 else "`URI_CONFLICT`"
            lines.append(f"| `{u}` | `{r.domain_id}` | {exp_cnt} | {exc_cnt} | {sha_short} | {ns_status} |")

    lines += [
        "",
        "## 4. 全域硬编码旁路债务棘轮总览 (Hardcoded Bypass Debt Ratchet Watermark)",
        "",
        "| Domain ID | Bypass ID | Target Repo & Glob | Pattern (`kind`) | Actual / Max Allowed | Debt Status |",
        "|---|---|---|---|---|---|",
    ]
    for r in rows:
        for bp in r.bypass_details:
            act_str = str(bp["actual"]) if bp["actual"] is not None else "—"
            lines.append(
                f"| `{r.domain_id}` | `{bp['id']}` | `{bp['repo']}:{bp['file_glob']}` | "
                f"`{bp['pattern']}` (`{bp['pattern_kind']}`) | `{act_str} / {bp['max_allowed']}` | `{bp['debt_status']}` |"
            )

    lines += ["", "## 5. 联邦一致性复核结论 (Federation Invariant Audit Log)", ""]
    if not report.federation_errors and report.exit_code == 0:
        lines.append("- **PASS**: 全部业务域通过零共享独立校验，跨域 `domain_id` 与 `ontology://` MCP URI 100% 零冲突，共享核心实体主键（`kind` + `key_fields[0]`）严格一致。")
    else:
        for ferr in report.federation_errors:
            lines.append(f"- **[ERROR:{ferr.code}]** `{ferr.item_id}`: {ferr.message}")
        for r in rows:
            for derr in r.check_report.errors:
                lines.append(f"- **[DOMAIN_ERROR:{derr.code}]** `{r.domain_id}/{derr.item_id}`: {derr.message}")
    lines.append("")
    return "\n".join(lines)


def check_portfolio(
    domains_root: Path | str,
    *,
    sage_hub: Path | str | None = None,
    strict: bool = False,
    out_path: Path | str | None = None,
    schema_path: Path | str | None = None,
) -> PortfolioReport:
    """Discover all domains under domains_root, run independent_checker, and enforce federation invariants."""
    root = Path(domains_root).resolve()
    if not root.is_dir():
        return PortfolioReport(
            exit_code=2,
            status="PRECONDITION_UNMET",
            domains_root=root,
            federation_errors=[
                CheckFinding("PRECONDITION_UNMET", str(root), f"domains_root directory does not exist: {root}")
            ],
        )

    domain_dirs = sorted(
        (p for p in root.iterdir() if p.is_dir() and (p / "domain.yaml").is_file()),
        key=lambda p: p.name,
    )
    if not domain_dirs:
        return PortfolioReport(
            exit_code=2,
            status="PRECONDITION_UNMET",
            domains_root=root,
            federation_errors=[
                CheckFinding("PRECONDITION_UNMET", str(root), f"no domain subdirectories containing domain.yaml under {root}")
            ],
        )

    hub_resolved: Path | None = Path(sage_hub).resolve() if sage_hub is not None else None
    domain_rows: list[DomainMaturityRow] = []
    federation_errors: list[CheckFinding] = []
    seen_domain_ids: dict[str, str] = {}
    seen_mcp_uris: dict[str, list[str]] = {}
    all_entities: dict[str, list[EntityOccurrence]] = {}

    any_exit_2 = False
    any_exit_1 = False

    for d_dir in domain_dirs:
        chk = check_domain(d_dir, sage_hub=sage_hub, strict=strict, schema_path=schema_path)
        if chk.exit_code == 2:
            any_exit_2 = True
        elif chk.exit_code != 0:
            any_exit_1 = True

        try:
            raw = yaml.safe_load((d_dir / "domain.yaml").read_text(encoding="utf-8"))
        except Exception:
            raw = {}
        if not isinstance(raw, dict):
            raw = {}

        manifest = raw.get("manifest") if isinstance(raw.get("manifest"), dict) else {}
        domain_id = str(manifest.get("domain_id") or d_dir.name)
        title = str(manifest.get("title") or domain_id)
        profile = str(manifest.get("qualifier_profile") or "unknown")
        asof = str(manifest.get("asof") or "—")

        # Invariant 1a: Global domain_id uniqueness
        if domain_id in seen_domain_ids:
            federation_errors.append(
                CheckFinding(
                    "FEDERATION_DUPLICATE_DOMAIN_ID",
                    domain_id,
                    f"duplicate domain_id '{domain_id}' declared in both '{seen_domain_ids[domain_id]}' and '{d_dir.name}'",
                )
            )
        else:
            seen_domain_ids[domain_id] = d_dir.name

        ent_cw = raw.get("entities_and_crosswalks") if isinstance(raw.get("entities_and_crosswalks"), dict) else {}
        entities = [e for e in (ent_cw.get("entities") or []) if isinstance(e, dict)]
        crosswalks = [c for c in (ent_cw.get("crosswalks") or []) if isinstance(c, dict)]
        calibers = [c for c in (raw.get("calibers") or []) if isinstance(c, dict)]
        policies = [p for p in (raw.get("policies") or []) if isinstance(p, dict)]
        gates = [g for g in (raw.get("action_gates") or []) if isinstance(g, dict)]
        bypasses = [b for b in (raw.get("forbidden_bypasses") or []) if isinstance(b, dict)]

        cw_by_entity: dict[str, int] = {}
        for cw in crosswalks:
            eid = str(cw.get("entity_id") or "")
            if eid:
                cw_by_entity[eid] = cw_by_entity.get(eid, 0) + 1

        for ent in entities:
            eid = str(ent.get("id") or "")
            kfs = tuple(str(x) for x in (ent.get("key_fields") or []) if isinstance(x, str))
            if not eid or not kfs:
                continue
            occ = EntityOccurrence(
                domain_id=domain_id,
                entity_id=eid,
                label=str(ent.get("label") or eid),
                kind=str(ent.get("kind") or ""),
                primary_key=kfs[0],
                key_fields=kfs,
                crosswalk_count=cw_by_entity.get(eid, 0),
            )
            all_entities.setdefault(eid, []).append(occ)

        # Read lockfile & mcp_resources if present
        bundle_sha = ""
        blocker_count: int | None = None
        lock_path = d_dir / "dist" / "ontology.lock.json"
        if lock_path.is_file():
            try:
                lock_obj = json.loads(lock_path.read_text(encoding="utf-8"))
                if isinstance(lock_obj, dict):
                    bundle_sha = str(lock_obj.get("bundle_sha256") or "")
                    if isinstance(lock_obj.get("todo_confirm_blockers"), list):
                        blocker_count = len(lock_obj["todo_confirm_blockers"])
            except Exception:
                pass
        if blocker_count is None:
            blocker_count = _compute_fallback_blockers(raw)

        mcp_uris_list: list[str] = []
        mcp_meta: dict[str, dict[str, Any]] = {}
        mcp_path = d_dir / "dist" / "mcp_resources.json"
        if mcp_path.is_file():
            try:
                mcp_obj = json.loads(mcp_path.read_text(encoding="utf-8"))
                if isinstance(mcp_obj, dict):
                    for uri_key, payload in sorted(mcp_obj.items()):
                        uri_str = str(uri_key)
                        if isinstance(payload, dict) and isinstance(payload.get("uri"), str):
                            uri_str = payload["uri"]
                        mcp_uris_list.append(uri_str)
                        seen_mcp_uris.setdefault(uri_str, []).append(domain_id)
                        if isinstance(payload, dict):
                            if "items" in payload and isinstance(payload["items"], list):
                                exp_n = len(payload["items"])
                            elif "crosswalks" in payload and isinstance(payload["crosswalks"], list):
                                exp_n = len(payload["crosswalks"])
                            else:
                                exp_n = 0
                            exc_n = len(payload.get("excluded_hold_ids") or [])
                            mcp_meta[uri_str] = {"exported_count": exp_n, "excluded_count": exc_n}
            except Exception:
                pass

        gov_items = calibers + policies
        fact_count = sum(1 for p in policies if p.get("epistemic_kind") == "fact")
        sup_count = sum(1 for p in policies if p.get("epistemic_kind") == "supplied_policy")
        enf_count = sum(1 for x in gov_items if x.get("governance_state") == "enforced")
        shd_count = sum(1 for x in gov_items if x.get("governance_state") == "shadow_audit")
        hld_count = sum(1 for x in gov_items if x.get("governance_state") == "hold_pending_signoff")
        drf_count = sum(1 for x in gov_items if x.get("governance_state") == "draft")

        bp_max_total = sum(int(b.get("max_allowed_occurrences") or 0) for b in bypasses if not isinstance(b.get("max_allowed_occurrences"), bool))
        bp_tracked = sum(1 for b in bypasses if b.get("debt_status") == "tracked_debt")
        bp_clean = sum(1 for b in bypasses if b.get("debt_status") == "clean")

        bp_actual_sum: int | None = 0 if (hub_resolved is not None and not any_exit_2) else None
        bp_details: list[dict[str, Any]] = []
        for b in bypasses:
            b_repo = str(b.get("repo") or "")
            act_val: int | None = None
            if hub_resolved is not None and b_repo and (hub_resolved / b_repo).is_dir():
                try:
                    scan = scan_forbidden_bypass(hub_resolved / b_repo, b)
                    act_val = scan.actual_count
                    if bp_actual_sum is not None:
                        bp_actual_sum += act_val
                except Exception:
                    bp_actual_sum = None
            else:
                bp_actual_sum = None
            bp_details.append(
                {
                    "id": str(b.get("id") or ""),
                    "repo": b_repo,
                    "file_glob": str(b.get("file_glob") or ""),
                    "pattern_kind": str(b.get("pattern_kind") or ""),
                    "pattern": str(b.get("pattern") or ""),
                    "max_allowed": int(b.get("max_allowed_occurrences") or 0),
                    "actual": act_val,
                    "debt_status": str(b.get("debt_status") or ""),
                }
            )

        domain_rows.append(
            DomainMaturityRow(
                domain_id=domain_id,
                dir_name=d_dir.name,
                title=title,
                qualifier_profile=profile,
                asof=asof,
                bundle_sha256=bundle_sha,
                check_report=chk,
                entity_count=len(entities),
                crosswalk_count=len(crosswalks),
                caliber_count=len(calibers),
                policy_count=len(policies),
                action_gate_count=len(gates),
                bypass_rule_count=len(bypasses),
                fact_count=fact_count,
                supplied_policy_count=sup_count,
                enforced_count=enf_count,
                shadow_audit_count=shd_count,
                hold_pending_signoff_count=hld_count,
                draft_count=drf_count,
                todo_confirm_blocker_count=blocker_count,
                bypass_tracked_debt_rules=bp_tracked,
                bypass_clean_rules=bp_clean,
                bypass_max_allowed_total=bp_max_total,
                bypass_actual_total=bp_actual_sum,
                mcp_uris=tuple(mcp_uris_list),
                mcp_meta=mcp_meta,
                bypass_details=tuple(bp_details),
            )
        )

    # Invariant 1b: Global ontology:// MCP URI zero-conflict
    for uri, owners in sorted(seen_mcp_uris.items()):
        if not uri.startswith("ontology://"):
            federation_errors.append(
                CheckFinding(
                    "FEDERATION_INVALID_MCP_URI",
                    uri,
                    f"MCP resource URI must start with 'ontology://', got {uri!r} in {owners}",
                )
            )
        if len(owners) > 1:
            federation_errors.append(
                CheckFinding(
                    "FEDERATION_MCP_URI_CONFLICT",
                    uri,
                    f"MCP resource URI '{uri}' collides across multiple domains: {sorted(owners)}",
                )
            )

    # Invariant 2: Shared core entity kind & key_fields[0] alignment
    shared_entities: dict[str, list[EntityOccurrence]] = {
        eid: occs for eid, occs in sorted(all_entities.items()) if len(occs) >= 2
    }
    for eid, occs in shared_entities.items():
        distinct_kinds = {o.kind for o in occs}
        distinct_pks = {o.primary_key for o in occs}
        if len(distinct_kinds) > 1 or len(distinct_pks) > 1:
            breakdown = ", ".join(
                f"{o.domain_id}(kind={o.kind!r}, key_fields[0]={o.primary_key!r})" for o in occs
            )
            federation_errors.append(
                CheckFinding(
                    "FEDERATION_ENTITY_KEY_MISMATCH",
                    eid,
                    f"shared entity '{eid}' must align kind and key_fields[0] across domains; got {breakdown}",
                )
            )

    if any_exit_2:
        exit_code = 2
        status = "PRECONDITION_UNMET"
    elif any_exit_1 or federation_errors:
        exit_code = 1
        status = "FAIL"
    else:
        exit_code = 0
        status = "PASS"

    resolved_out = Path(out_path).resolve() if out_path is not None else None
    report = PortfolioReport(
        exit_code=exit_code,
        status=status,
        domains_root=root,
        domain_rows=domain_rows,
        federation_errors=federation_errors,
        shared_entities=shared_entities,
        all_entities=all_entities,
        out_path=resolved_out,
    )

    if resolved_out is not None and exit_code != 2:
        resolved_out.parent.mkdir(parents=True, exist_ok=True)
        resolved_out.write_text(render_portfolio_matrix_markdown(report), encoding="utf-8")

    return report
