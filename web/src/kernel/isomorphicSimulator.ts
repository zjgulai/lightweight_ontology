/**
 * Browser-side isomorphic Shadow Replay & Scaffold Preview engine.
 *
 * Produces responses, `_provenance` receipts, and 100% pure Python stdlib `contracts.py`
 * aligned with `src/ontokit/server.py` and `src/ontokit/compiler.py` without backend calls.
 */
import type {
  GovernanceState,
  LockBlocker,
  ProvenanceReceipt,
  ScaffoldPreviewInput,
  ScaffoldPreviewResponse,
  ShadowReplayResponse,
  WorkbenchBundle,
} from "../types/workbench";
import { serializeCanonicalAst, parseJsonAst, sha256Hex } from "./canonicalHash";

const PRIMARY_DOMAIN_ID = "ad_performance_attribution";
const SLUG_RE = /^[a-z][a-z0-9_-]{1,62}$/;
const TODO_RE = /^TODO-confirm:\s+\S.*$/;

export function normalizeSkuCode(rawSku: string | null | undefined, aliasMap: Record<string, string>): string {
  const cleaned = String(rawSku ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return aliasMap[cleaned] ?? cleaned;
}

function buildProvenance(
  bundle: WorkbenchBundle,
  appliedCaliberIds: string[],
  evaluatedPolicyIds: string[],
  gateVerdict: "ALLOWED" | "FILTERED" | "VIOLATION",
  filteredItems: Array<Record<string, unknown>> = [],
  errorCode: string | null = null,
): ProvenanceReceipt {
  const primaryDomain = bundle.domains.find((d) => d.domain_id === PRIMARY_DOMAIN_ID) ?? bundle.domains[0];
  const lock = primaryDomain.lock;
  const itemHashes: Record<string, string> = {};
  for (const cid of appliedCaliberIds) {
    if (lock.item_sha256[cid]) itemHashes[cid] = lock.item_sha256[cid];
  }
  const kinds = new Set<string>();
  for (const pid of evaluatedPolicyIds) {
    const pol = lock.policies[pid];
    if (pol && typeof pol.epistemic_kind === "string") kinds.add(pol.epistemic_kind);
    if (lock.item_sha256[pid]) itemHashes[pid] = lock.item_sha256[pid];
  }
  const epistemicVerdict: "entailed_from_facts" | "entailed_under_supplied_policy" = kinds.has("supplied_policy")
    ? "entailed_under_supplied_policy"
    : "entailed_from_facts";
  return {
    domain_id: lock.domain_id,
    asof: lock.asof,
    bundle_sha256: lock.bundle_sha256,
    applied_caliber_ids: [...appliedCaliberIds],
    evaluated_policy_ids: [...evaluatedPolicyIds],
    item_sha256: itemHashes,
    epistemic_verdict: epistemicVerdict,
    gate_verdict: gateVerdict,
    filtered_items: filteredItems,
    error_code: errorCode,
  };
}

export function runIsomorphicShadowReplay(
  bundle: WorkbenchBundle,
  payload: {
    case: "case_c_unknown_sku" | "case_a_feishu_hold_isolation" | "case_b_tcpl_dual_formula";
    sku_code?: string;
    surface?: string;
  },
): ShadowReplayResponse {
  const presets = bundle.shadow_replay_presets;

  if (payload.case === "case_c_unknown_sku") {
    const c = presets.case_c_unknown_sku;
    const rawSku = payload.sku_code ?? c.default_probe_sku;
    const normalized = normalizeSkuCode(rawSku, c.alias_map);
    const whitelist = c.canonical_whitelist.map((s) => s.toUpperCase());
    if (whitelist.includes(normalized)) {
      const prov = buildProvenance(
        bundle,
        ["tcpl_anchor_usd"],
        ["policy_unknown_sku_fail_closed"],
        "ALLOWED",
        [],
        null,
      );
      return {
        ok: true,
        case: payload.case,
        input_sku: rawSku,
        normalized_sku: normalized,
        allowed: true,
        gate_verdict: "ALLOWED",
        epistemic_verdict: prov.epistemic_verdict,
        error_code: null,
        canonical_whitelist: whitelist,
        sku_profile: presets.case_b_tcpl_dual_formula.sku_profiles[normalized] ?? null,
        legacy_comparison: "旧逻辑依赖散落子串匹配，别名不一致时存在回落风险；新门禁经白名单归一化后安全放行。",
        _provenance: prov,
      };
    }

    const prov = buildProvenance(
      bundle,
      ["tcpl_anchor_usd"],
      ["policy_unknown_sku_fail_closed"],
      "VIOLATION",
      [],
      "VIOLATION_UNKNOWN_SKU",
    );
    return {
      ok: true,
      case: payload.case,
      input_sku: rawSku,
      normalized_sku: normalized,
      allowed: false,
      gate_verdict: "VIOLATION",
      epistemic_verdict: prov.epistemic_verdict,
      error_code: "VIOLATION_UNKNOWN_SKU",
      gate_error_code: c.gate_error_code,
      canonical_whitelist: whitelist,
      legacy_comparison: "旧逻辑 economics.py 静默回落 'M9'、meta_preflight.py 与 kb_bridge.py 静默回落 'M5'；新门禁 Fail-Closed 阻断。",
      _provenance: prov,
    };
  }

  if (payload.case === "case_a_feishu_hold_isolation") {
    const a = presets.case_a_feishu_hold_isolation;
    const filteredItems = a.filtered_card_ids.map((cardPath) => ({
      card_path: cardPath,
      status: "hold_pending_signoff",
      gate_id: a.gate_id,
      error_code: a.error_code,
    }));
    const prov = buildProvenance(
      bundle,
      ["ceo_roas_green_min", "sgcs_roas_usd_all_promo", "sgcs_roas_rmb_media_only"],
      [a.policy_id],
      "FILTERED",
      filteredItems,
      a.error_code,
    );
    return {
      ok: true,
      case: payload.case,
      surface: payload.surface ?? a.surface,
      scanned_total: a.scanned_total,
      allowed_review: a.allowed_review,
      filtered_hold_pending_signoff: a.filtered_hold_pending_signoff,
      status_distribution: a.status_distribution,
      filtered_card_ids: a.filtered_card_ids,
      sample_filtered_card_ids: a.sample_filtered_card_ids,
      source: "browser_isomorphic_bundle",
      gate_verdict: "FILTERED",
      epistemic_verdict: prov.epistemic_verdict,
      error_code: prov.error_code,
      _provenance: prov,
    };
  }

  // case_b_tcpl_dual_formula
  const b = presets.case_b_tcpl_dual_formula;
  const c = presets.case_c_unknown_sku;
  const rawSku = payload.sku_code ?? b.default_sku_code;
  const normalized = normalizeSkuCode(rawSku, c.alias_map);
  const profile = b.sku_profiles[normalized];
  if (!profile) {
    const prov = buildProvenance(
      bundle,
      ["tcpl_anchor_usd"],
      ["policy_unknown_sku_fail_closed"],
      "VIOLATION",
      [],
      "VIOLATION_UNKNOWN_SKU",
    );
    return {
      ok: true,
      case: payload.case,
      input_sku: rawSku,
      normalized_sku: normalized,
      gate_verdict: "VIOLATION",
      epistemic_verdict: prov.epistemic_verdict,
      error_code: "VIOLATION_UNKNOWN_SKU",
      _provenance: prov,
    };
  }

  const aovUsd = profile.aov_usd;
  const gmPct = profile.base_gross_margin_pct;
  const roas = b.global_params.shopify_target_roas;
  const refundPct = b.global_params.refund_rate_pct;
  const targetNetPct = b.global_params.target_net_margin_pct;

  const formulaA = Math.round((aovUsd / roas) * 100) / 100;
  const effAov = Math.round(aovUsd * (1 - refundPct / 100) * 100) / 100;
  const allowableMargin = Math.max(0.02, (gmPct - targetNetPct) / 100);
  const formulaB = Math.round(effAov * allowableMargin * 100) / 100;
  const deltaUsd = Math.round((formulaB - formulaA) * 100) / 100;
  const deltaPct = formulaA ? Math.round((deltaUsd / formulaA) * 10000) / 100 : 0;

  const prov = buildProvenance(
    bundle,
    ["tcpl_anchor_usd", "tcpl_economics_target_roas_usd", "tcpl_constitution_step1_real_usd"],
    [b.policy_id],
    "FILTERED",
    [
      {
        item_id: "tcpl_anchor_usd",
        sku_code: normalized,
        formula_a_usd: formulaA,
        formula_b_usd: formulaB,
        delta_pct: deltaPct,
        reason: "Blocked from single-truth enforced promotion by TODO-confirm & pending CONFLICTS#C24",
      },
    ],
    b.error_code,
  );

  return {
    ok: true,
    case: payload.case,
    input_sku: rawSku,
    normalized_sku: normalized,
    sku_code: normalized,
    inputs: {
      aov_usd: aovUsd,
      base_gross_margin_pct: gmPct,
      shopify_target_roas: roas,
      refund_rate_pct: refundPct,
      target_net_margin_pct: targetNetPct,
    },
    formula_a_economics_tcpl_usd: formulaA,
    formula_b_constitution_step1_tcpl_usd: formulaB,
    delta_usd: deltaUsd,
    delta_pct: deltaPct,
    conflict_id: b.conflict_id,
    in_todo_confirm_blockers: true,
    enforced_single_truth_blocked: true,
    source: "browser_isomorphic_bundle",
    gate_verdict: "FILTERED",
    epistemic_verdict: prov.epistemic_verdict,
    error_code: prov.error_code,
    _provenance: prov,
  };
}

function renderPureStdlibContractsPy(domainId: string, asof: string, bundleSha256: string): string {
  return `"""AUTO-GENERATED BY ontokit compile — DO NOT EDIT MANUALLY.

Pure Python stdlib runtime contract bindings for domain \`${domainId}\` (asof ${asof}).
Zero third-party dependencies. Fail-closed on lock tampering or unknown IDs.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

DOMAIN_ID = '${domainId}'
LOCK_VERSION = 'ontokit.lock/v1'
EXPECTED_BUNDLE_SHA256 = '${bundleSha256}'
DEFAULT_LOCK_PATH = Path(__file__).resolve().with_name("ontology.lock.json")
VALID_GATE_VERDICTS = frozenset({"ALLOWED", "FILTERED", "VIOLATION"})


class OntologyContractError(RuntimeError):
    """Fail-closed exception carrying a deterministic machine error code."""

    def __init__(self, error_code: str, message: str) -> None:
        self.error_code = error_code
        super().__init__(f"{error_code}: {message}")


def _canonical_sha256(obj: Any) -> str:
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def load_locked_ontology(lock_path: Path | str | None = None) -> dict[str, Any]:
    """Load and cryptographically verify ontology.lock.json (fail-closed)."""
    target = Path(lock_path) if lock_path is not None else DEFAULT_LOCK_PATH
    if not target.is_file():
        raise OntologyContractError("ONTOLOGY_LOCK_MISSING", f"Lock file not found: {target}")
    try:
        lock = json.loads(target.read_text(encoding="utf-8"))
    except Exception as exc:
        raise OntologyContractError("ONTOLOGY_LOCK_CORRUPT", f"Invalid JSON in lock file: {exc}") from exc

    if lock.get("lock_version") != LOCK_VERSION or lock.get("domain_id") != DOMAIN_ID:
        raise OntologyContractError("ONTOLOGY_LOCK_MISMATCH", "lock_version or domain_id mismatch")

    declared_bundle = lock.get("bundle_sha256")
    body = {k: v for k, v in lock.items() if k != "bundle_sha256"}
    actual_bundle = _canonical_sha256(body)
    if not isinstance(declared_bundle, str) or actual_bundle != declared_bundle:
        raise OntologyContractError(
            "ONTOLOGY_LOCK_TAMPERED",
            f"bundle_sha256 mismatch: declared={declared_bundle} actual={actual_bundle}",
        )
    if declared_bundle != EXPECTED_BUNDLE_SHA256:
        raise OntologyContractError(
            "ONTOLOGY_LOCK_STALE",
            f"lock bundle_sha256 {declared_bundle} != contracts.py expected {EXPECTED_BUNDLE_SHA256}",
        )

    item_hashes = lock.get("item_sha256") or {}
    for section_items in (
        lock.get("entities_and_crosswalks", {}).get("entities", {}),
        lock.get("entities_and_crosswalks", {}).get("crosswalks", {}),
        lock.get("calibers", {}),
        lock.get("policies", {}),
        lock.get("action_gates", {}),
        lock.get("forbidden_bypasses", {}),
    ):
        for item_id, item_obj in section_items.items():
            if item_hashes.get(item_id) != _canonical_sha256(item_obj):
                raise OntologyContractError(
                    "ONTOLOGY_ITEM_TAMPERED",
                    f"item_sha256 mismatch for '{item_id}'",
                )
    return lock


def get_caliber(lock: dict[str, Any], caliber_id: str) -> dict[str, Any]:
    calibers = lock.get("calibers", {})
    if caliber_id not in calibers:
        raise OntologyContractError("UNKNOWN_CALIBER_ID", f"Caliber '{caliber_id}' not in locked ontology")
    return calibers[caliber_id]


def get_policy(lock: dict[str, Any], policy_id: str) -> dict[str, Any]:
    policies = lock.get("policies", {})
    if policy_id not in policies:
        raise OntologyContractError("UNKNOWN_POLICY_ID", f"Policy '{policy_id}' not in locked ontology")
    return policies[policy_id]


def get_action_gate(lock: dict[str, Any], gate_id: str) -> dict[str, Any]:
    gates = lock.get("action_gates", {})
    if gate_id not in gates:
        raise OntologyContractError("UNKNOWN_ACTION_GATE_ID", f"ActionGate '{gate_id}' not in locked ontology")
    return gates[gate_id]


def get_crosswalk(lock: dict[str, Any], crosswalk_id: str) -> dict[str, Any]:
    crosswalks = lock.get("entities_and_crosswalks", {}).get("crosswalks", {})
    if crosswalk_id not in crosswalks:
        raise OntologyContractError("UNKNOWN_CROSSWALK_ID", f"Crosswalk '{crosswalk_id}' not in locked ontology")
    return crosswalks[crosswalk_id]


def build_provenance_receipt(
    applied_caliber_ids: list[str],
    evaluated_policy_ids: list[str],
    gate_verdict: str,
    filtered_items: list[dict[str, Any]] | None = None,
    *,
    lock: dict[str, Any] | None = None,
    error_code: str | None = None,
) -> dict[str, Any]:
    """Assemble runtime _provenance receipt with deterministic epistemic_verdict."""
    if gate_verdict not in VALID_GATE_VERDICTS:
        raise OntologyContractError("INVALID_GATE_VERDICT", f"Unsupported gate_verdict: {gate_verdict!r}")
    active_lock = lock if lock is not None else load_locked_ontology()
    item_hashes: dict[str, str] = {}
    for cid in applied_caliber_ids:
        get_caliber(active_lock, cid)
        item_hashes[cid] = active_lock["item_sha256"][cid]

    epistemic_kinds: set[str] = set()
    for pid in evaluated_policy_ids:
        pol = get_policy(active_lock, pid)
        epistemic_kinds.add(pol["epistemic_kind"])
        item_hashes[pid] = active_lock["item_sha256"][pid]

    epistemic_verdict = (
        "entailed_under_supplied_policy"
        if "supplied_policy" in epistemic_kinds
        else "entailed_from_facts"
    )
    return {
        "domain_id": active_lock["domain_id"],
        "asof": active_lock["asof"],
        "bundle_sha256": active_lock["bundle_sha256"],
        "applied_caliber_ids": list(applied_caliber_ids),
        "evaluated_policy_ids": list(evaluated_policy_ids),
        "item_sha256": item_hashes,
        "epistemic_verdict": epistemic_verdict,
        "gate_verdict": gate_verdict,
        "filtered_items": list(filtered_items or []),
        "error_code": error_code,
    }
`;
}

function yamlStr(val: string): string {
  return JSON.stringify(val);
}

export async function runIsomorphicScaffoldPreview(
  bundle: WorkbenchBundle,
  input: ScaffoldPreviewInput,
): Promise<ScaffoldPreviewResponse> {
  const domainId = input.domain_id.trim();
  const profile = input.qualifier_profile;
  const reqState: GovernanceState = input.requested_governance_state ?? "shadow_audit";
  const spec = bundle.qualifier_profiles[profile];
  const asof = "2026-12-19";

  if (!SLUG_RE.test(domainId)) {
    return {
      ok: true,
      domain_id: domainId,
      qualifier_profile: profile,
      requested_governance_state: reqState,
      validation: {
        ok: false,
        compile_ok: false,
        check_exit_code: 1,
        errors: [{ code: "INVALID_DOMAIN_ID", item_id: domainId, message: `domain_id must match ${SLUG_RE.source}` }],
        warnings: [],
        todo_confirm_blockers: [],
        enforced_promotion_locked: false,
        lock_reason: "",
      },
      domain_yaml: "",
      contracts_py: null,
      lock_json: null,
    };
  }

  const title = input.title?.trim() || `${spec?.default_title || profile} (${domainId})`;
  const qualifiers: Record<string, string> = {
    ...(spec?.default_qualifiers ?? {}),
    ...(input.caliber?.qualifiers ?? {}),
  };
  const cwPrecision = input.crosswalk?.match_precision ?? "exact";
  const cwExtSystem = input.crosswalk?.external_system ?? "PrimaryPlatform";
  const cwExtTerm = input.crosswalk?.external_term ?? "object_id";
  const cwIntTerm = input.crosswalk?.internal_term ?? "object_id";
  const cwDiffNote = input.crosswalk?.difference_note ?? "";
  const calId = `caliber:${domainId}_primary`;
  const calName = input.caliber?.name ?? `${domainId} 主口径`;
  const calFormula = input.caliber?.formula_expr ?? "SUM(numerator) / SUM(denominator)";
  const calUnit = input.caliber?.unit ?? "ratio";
  const polFactId = `policy:${domainId}_fact_baseline`;
  const polSupId = `policy:${domainId}_supplied_guard`;
  const polSupName = input.policy?.name ?? `${domainId} 管理假设阈值（待确认）`;
  const polSupValue = input.policy?.value ?? "TODO-confirm: 请业务 owner 确认生产阈值，禁止脚手架杜撰数值";

  const blockers: LockBlocker[] = [];
  for (const [qk, qv] of Object.entries(qualifiers).sort(([a], [b]) => a.localeCompare(b))) {
    if (TODO_RE.test(qv.trim())) {
      blockers.push({
        item_id: calId,
        field: `qualifiers.${qk}`,
        reason: qv,
        max_allowed_state: "shadow_audit",
      });
    }
  }
  if (typeof polSupValue === "string" && TODO_RE.test(polSupValue.trim())) {
    blockers.push({
      item_id: polSupId,
      field: "value",
      reason: polSupValue,
      max_allowed_state: "shadow_audit",
    });
  }

  const errors: Array<{ code: string; item_id: string; message: string }> = [];
  if (cwPrecision !== "exact" && !cwDiffNote.trim()) {
    errors.push({
      code: "SCHEMA_VIOLATION",
      item_id: `cw:${domainId}_exact_key`,
      message: `crosswalk match_precision=${cwPrecision} requires non-empty difference_note`,
    });
  }
  if (reqState === "enforced" && blockers.length > 0) {
    for (const blk of blockers) {
      errors.push({
        code: "ILLEGAL_TODO_PROMOTION",
        item_id: blk.item_id,
        message: `${blk.field} contains TODO-confirm placeholder and cannot be promoted to enforced`,
      });
    }
  }

  const qualYamlLines = Object.entries(qualifiers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `      ${k}: ${yamlStr(v)}`)
    .join("\n");

  const diffNoteLine = cwDiffNote.trim() ? `\n      difference_note: ${yamlStr(cwDiffNote.trim())}` : "";
  const domainYaml = `manifest:
  schema_version: ontokit.domain/v1
  domain_id: ${domainId}
  title: ${yamlStr(title)}
  qualifier_profile: ${profile}
  asof: '${asof}'
  owners:
    - domain-owner
  target_repos:
    - repo: AD-Growth
      verified_rev: 4029f0f
    - repo: AD-Agent
      verified_rev: b1a8a3a
entities_and_crosswalks:
  entities:
    - id: entity:${domainId}_core
      label: 核心业务实体
      kind: business_object
      key_fields:
        - ${cwIntTerm}
      description: 领域核心业务对象主键
  crosswalks:
    - id: cw:${domainId}_exact_key
      entity_id: entity:${domainId}_core
      external_system: ${yamlStr(cwExtSystem)}
      granularity: PrimaryObject
      external_term: ${yamlStr(cwExtTerm)}
      internal_term: ${yamlStr(cwIntTerm)}
      match_precision: ${cwPrecision}${diffNoteLine}
calibers:
  - id: ${calId}
    name: ${yamlStr(calName)}
    description: 脚手架起步主口径定义（未确认处保留 TODO-confirm）
    formula_expr: ${yamlStr(calFormula)}
    numerator: numerator
    denominator: denominator
    value_type: float
    unit: ${yamlStr(calUnit)}
    qualifiers:
${qualYamlLines}
    disambiguation_group: ${domainId}_primary_group
    qualifier_badge: ${yamlStr(input.caliber?.qualifier_badge ?? `${profile}起步口径`)}
    governance_state: ${reqState}
    conflict_flags: []
policies:
  - id: ${polFactId}
    name: ${yamlStr(`${domainId} 客观事实基准`)}
    epistemic_kind: fact
    governance_state: ${reqState}
    rule_kind: exact_lock
    value: verified_contract_baseline
    unit: enum
    applies_to_scope: {}
    conflict_flags: []
  - id: ${polSupId}
    name: ${yamlStr(polSupName)}
    epistemic_kind: ${input.policy?.epistemic_kind ?? "supplied_policy"}
    governance_state: ${reqState}
    rule_kind: ${input.policy?.rule_kind ?? "threshold_min"}
    value: ${typeof polSupValue === "string" ? yamlStr(polSupValue) : polSupValue}
    unit: ${yamlStr(input.policy?.unit ?? calUnit)}
    applies_to_scope: {}
    owner: domain-owner
    review_cycle_days: 90
    conflict_flags: []
action_gates:
  - id: gate:${domainId}_entry
    name: ${yamlStr(`${domainId} 消费面三态门禁`)}
    surface_type: mcp_tool
    target_identifier: ${domainId}_mcp_entrypoint
    min_rbac_role: guest
    evaluated_policies:
      - ${polFactId}
      - ${polSupId}
    required_calibers:
      - ${calId}
    verdict_contract:
      allowed:
        condition: all enforced policies pass and lock sha256 verified
      filtered:
        condition: hold_pending_signoff or pending-conflict items excluded
        require_loss_report: true
      violation:
        condition: unknown key/enum, lock tampered, or P0 policy breached
        error_code: ONTOLOGY_GATE_VIOLATION
      fail_closed: true
forbidden_bypasses: []
`;

  const compileOk = errors.length === 0;
  let contractsPy: string | null = null;
  let lockJson: string | null = null;

  if (compileOk) {
    const sourceSha = await sha256Hex(domainYaml);
    const lockBodyObj: Record<string, unknown> = {
      lock_version: "ontokit.lock/v1",
      domain_id: domainId,
      qualifier_profile: profile,
      asof,
      source_domain_sha256: sourceSha,
      manifest: { schema_version: "ontokit.domain/v1", domain_id: domainId, title, qualifier_profile: profile, asof },
      epistemic_summary: { fact_count: 1, supplied_policy_count: 1 },
      todo_confirm_blockers: blockers,
      item_sha256: {},
      mcp_resources: {},
      entities_and_crosswalks: {
        entities: { [`entity:${domainId}_core`]: { id: `entity:${domainId}_core`, kind: "business_object", key_fields: [cwIntTerm] } },
        crosswalks: { [`cw:${domainId}_exact_key`]: { id: `cw:${domainId}_exact_key`, match_precision: cwPrecision } },
      },
      calibers: { [calId]: { id: calId, name: calName, qualifiers, governance_state: reqState } },
      policies: {
        [polFactId]: { id: polFactId, epistemic_kind: "fact", governance_state: reqState },
        [polSupId]: { id: polSupId, epistemic_kind: input.policy?.epistemic_kind ?? "supplied_policy", governance_state: reqState, value: polSupValue },
      },
      action_gates: { [`gate:${domainId}_entry`]: { id: `gate:${domainId}_entry`, surface_type: "mcp_tool" } },
      forbidden_bypasses: {},
    };
    const bundleSha = await sha256Hex(serializeCanonicalAst(parseJsonAst(JSON.stringify(lockBodyObj))));
    const lockFull = { ...lockBodyObj, bundle_sha256: bundleSha };
    lockJson = JSON.stringify(lockFull, null, 2) + "\n";
    contractsPy = renderPureStdlibContractsPy(domainId, asof, bundleSha);
  }

  const enforcedLocked = blockers.length > 0;
  return {
    ok: true,
    domain_id: domainId,
    qualifier_profile: profile,
    requested_governance_state: reqState,
    validation: {
      ok: compileOk,
      compile_ok: compileOk,
      check_exit_code: compileOk ? 0 : 1,
      errors,
      warnings: [],
      todo_confirm_blockers: blockers,
      enforced_promotion_locked: enforcedLocked,
      lock_reason: enforcedLocked
        ? `检测到 ${blockers.length} 项未确认 TODO-confirm 占位符，晋升硬锁禁止设置为 enforced（请保持 shadow_audit 或先完成业务签核）。`
        : "",
    },
    domain_yaml: domainYaml,
    contracts_py: contractsPy,
    lock_json: lockJson,
  };
}
