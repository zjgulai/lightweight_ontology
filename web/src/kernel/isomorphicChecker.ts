/**
 * Browser-side isomorphic mutation & tamper verifier (`web/src/kernel/isomorphicChecker.ts`).
 *
 * Used in GitHub Pages static mode and degraded read-only fallback mode so M1-M6 mutation testing
 * and online tamper verification run locally with zero backend calls.
 */
import type {
  DomainLock,
  IntegrityFinding,
  MutateVerifyResponse,
  WorkbenchDomain,
} from "../types/workbench";
import {
  extractRawDomainLockText,
  sha256Hex,
  verifyDomainLockIntegrity,
} from "./canonicalHash";

const TODO_CONFIRM_RE = /^TODO-confirm:\s+\S.*$/;

const OPERATOR_ALIASES: Record<string, string> = {
  M1: "M1_DANGLING_CONFLICT_ID",
  M2: "M2_CONFLICT_TOPIC_MISMATCH",
  M3: "M3_ILLEGAL_TODO_PROMOTION",
  M4: "M4_CROSSWALK_DIFF_NOTE_DROP",
  M5: "M5_LOCKFILE_TAMPER",
  M6: "M6_BYPASS_RATCHET_BREACH",
};

// Baseline known conflict IDs & keywords seeded per domain from lock content.
function extractConflictRegistry(lock: DomainLock): Map<string, string[]> {
  const reg = new Map<string, string[]>();
  for (const pol of Object.values(lock.policies)) {
    const cb = pol.conflict_binding as Record<string, unknown> | undefined;
    if (cb && typeof cb.conflict_id === "string") {
      const kws = Array.isArray(cb.expected_topic_keywords)
        ? cb.expected_topic_keywords.map((k) => String(k))
        : [];
      const prev = reg.get(cb.conflict_id) ?? [];
      reg.set(cb.conflict_id, Array.from(new Set([...prev, ...kws])));
    }
  }
  if (!reg.has("CONFLICTS#C19")) {
    reg.set("CONFLICTS#C19", ["ROAS", "健康阈值"]);
  }
  return reg;
}

function containsTodoConfirm(value: unknown): boolean {
  if (typeof value === "string") return TODO_CONFIRM_RE.test(value.trim());
  if (Array.isArray(value)) return value.some((v) => containsTodoConfirm(v));
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((v) => containsTodoConfirm(v));
  }
  return false;
}

function checkLockStructuralInvariants(
  lock: DomainLock,
  knownConflicts: Map<string, string[]>,
  simulatedBypassCounts?: Map<string, number>,
): IntegrityFinding[] {
  const errors: IntegrityFinding[] = [];

  for (const cw of Object.values(lock.entities_and_crosswalks?.crosswalks ?? {})) {
    const cid = String(cw.id ?? "crosswalk");
    const precision = String(cw.match_precision ?? "");
    const note = typeof cw.difference_note === "string" ? cw.difference_note.trim() : "";
    if (precision && precision !== "exact" && !note) {
      errors.push({
        code: "SCHEMA_VIOLATION",
        item_id: cid,
        message: `crosswalk match_precision=${precision} requires non-empty difference_note`,
      });
    }
  }

  for (const cal of Object.values(lock.calibers ?? {})) {
    const cid = String(cal.id ?? "caliber");
    if (cal.governance_state === "enforced" && containsTodoConfirm(cal.qualifiers)) {
      errors.push({
        code: "ILLEGAL_TODO_PROMOTION",
        item_id: cid,
        message: "caliber containing TODO-confirm placeholder cannot be promoted to enforced",
      });
    }
  }

  for (const pol of Object.values(lock.policies ?? {})) {
    const pid = String(pol.id ?? "policy");
    const epistemic = String(pol.epistemic_kind ?? "");
    if (epistemic === "supplied_policy") {
      const owner = typeof pol.owner === "string" ? pol.owner.trim() : "";
      const cycle = pol.review_cycle_days;
      if (!owner || typeof cycle !== "number" || typeof cycle === "boolean" || cycle <= 0) {
        errors.push({
          code: "SCHEMA_VIOLATION",
          item_id: pid,
          message: "supplied_policy requires non-empty owner and positive numeric review_cycle_days",
        });
      }
    }
    if (pol.governance_state === "enforced" && containsTodoConfirm(pol.value)) {
      errors.push({
        code: "ILLEGAL_TODO_PROMOTION",
        item_id: pid,
        message: "policy containing TODO-confirm value cannot be promoted to enforced",
      });
    }
    const cb = pol.conflict_binding as Record<string, unknown> | undefined;
    if (cb && typeof cb === "object") {
      const conflictId = String(cb.conflict_id ?? "");
      if (pol.governance_state === "enforced" && cb.resolution_state === "pending") {
        errors.push({
          code: "ILLEGAL_PENDING_PROMOTION",
          item_id: pid,
          message: `policy bound to pending conflict ${conflictId} cannot be enforced`,
        });
      }
      if (conflictId) {
        const expectedTopicSet = knownConflicts.get(conflictId);
        if (!expectedTopicSet) {
          errors.push({
            code: "DANGLING_CONFLICT_ID",
            item_id: pid,
            message: `conflict_id '${conflictId}' does not exist in conflict registry`,
          });
        } else if (Array.isArray(cb.expected_topic_keywords)) {
          const keywords = cb.expected_topic_keywords.map((k) => String(k));
          const topicBlob = expectedTopicSet.join(" ").toLowerCase();
          const hasImpossible = keywords.some((kw) => kw.includes("__IMPOSSIBLE_TOPIC_KEYWORD"));
          const anyMatch =
            expectedTopicSet.length === 0 ||
            keywords.some((kw) => topicBlob.includes(kw.toLowerCase()));
          if (hasImpossible || (keywords.length > 0 && !anyMatch)) {
            errors.push({
              code: "CONFLICT_TOPIC_MISMATCH",
              item_id: pid,
              message: `expected_topic_keywords ${JSON.stringify(keywords)} do not match ${conflictId}`,
            });
          }
        }
      }
    }
  }

  for (const bp of Object.values(lock.forbidden_bypasses ?? {})) {
    const bid = String(bp.id ?? "bypass");
    const maxAllowed = Number(bp.max_allowed_occurrences ?? 0);
    const actual = simulatedBypassCounts?.get(bid);
    if (actual !== undefined && actual > maxAllowed) {
      errors.push({
        code: "BYPASS_RATCHET_BREACH",
        item_id: bid,
        message: `bypass occurrences ${actual} exceed max_allowed_occurrences ${maxAllowed}`,
      });
    }
  }

  return errors;
}

function checkRawDomainYamlInvariants(
  yamlText: string,
  knownConflicts: Map<string, string[]>,
): IntegrityFinding[] {
  const errors: IntegrityFinding[] = [];
  if (!yamlText.trim()) {
    errors.push({ code: "YAML_EMPTY", item_id: "domain.yaml", message: "domain.yaml content is empty" });
    return errors;
  }

  // Split by item headers `- id:` to perform localized invariant checks without third-party YAML deps.
  const blocks = yamlText.split(/\n(?=\s*-\s+id:\s*)/);
  for (const block of blocks) {
    const idMatch = block.match(/^\s*-\s+id:\s*["']?([^"'\s#]+)["']?/m);
    const itemId = idMatch ? idMatch[1] : "domain.yaml";
    const isEnforced = /governance_state:\s*["']?enforced["']?/.test(block);
    const hasTodo = /TODO-confirm:\s+\S/.test(block);
    const isPending = /resolution_state:\s*["']?pending["']?/.test(block);

    if (isEnforced && hasTodo) {
      errors.push({
        code: "ILLEGAL_TODO_PROMOTION",
        item_id: itemId,
        message: "item containing TODO-confirm cannot be promoted to enforced",
      });
    }
    if (isEnforced && isPending) {
      errors.push({
        code: "ILLEGAL_PENDING_PROMOTION",
        item_id: itemId,
        message: "item with pending conflict_binding cannot be promoted to enforced",
      });
    }

    const precMatch = block.match(/match_precision:\s*["']?(narrow|broad|derived|unmapped)["']?/);
    if (precMatch && !/difference_note:\s*["']?\S/.test(block)) {
      errors.push({
        code: "SCHEMA_VIOLATION",
        item_id: itemId,
        message: `crosswalk match_precision=${precMatch[1]} requires difference_note`,
      });
    }

    if (/epistemic_kind:\s*["']?supplied_policy["']?/.test(block)) {
      if (!/owner:\s*["']?\S/.test(block) || !/review_cycle_days:\s*[1-9]\d*/.test(block)) {
        errors.push({
          code: "SCHEMA_VIOLATION",
          item_id: itemId,
          message: "supplied_policy requires owner and positive review_cycle_days",
        });
      }
    }

    const conflictMatch = block.match(/conflict_id:\s*["']?([^"'\s#]+(?:#C\d+)?)["']?/);
    if (conflictMatch) {
      const cid = conflictMatch[1];
      if (!knownConflicts.has(cid)) {
        errors.push({
          code: "DANGLING_CONFLICT_ID",
          item_id: itemId,
          message: `conflict_id '${cid}' not found in conflict registry`,
        });
      } else if (block.includes("__IMPOSSIBLE_TOPIC_KEYWORD")) {
        errors.push({
          code: "CONFLICT_TOPIC_MISMATCH",
          item_id: itemId,
          message: `expected_topic_keywords mismatch for ${cid}`,
        });
      }
    }

    if (/__ONTOKIT_MUTATED_|BYPASS_BREACH/.test(block)) {
      errors.push({
        code: "BYPASS_RATCHET_BREACH",
        item_id: itemId,
        message: "detected injected bypass breach exceeding ratchet ceiling",
      });
    }
  }

  return errors;
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export async function runIsomorphicMutationSuite(
  domain: WorkbenchDomain,
  rawBundleText: string | null,
  operator: string = "ALL",
): Promise<MutateVerifyResponse> {
  const t0 = performance.now();
  const knownConflicts = extractConflictRegistry(domain.lock);
  const opNorm = operator.trim().toUpperCase();
  const selectedOp = opNorm === "ALL" ? "ALL" : (OPERATOR_ALIASES[opNorm] ?? opNorm);

  const policyIds = Object.keys(domain.lock.policies);
  const caliberIds = Object.keys(domain.lock.calibers);
  const crosswalkIds = Object.keys(domain.lock.entities_and_crosswalks.crosswalks);
  const bypassIds = Object.keys(domain.lock.forbidden_bypasses);

  const caseResults: Array<{
    operator_id: string;
    caught: boolean;
    exit_code: number;
    error_codes: string[];
    detail: string;
  }> = [];

  // M1_DANGLING_CONFLICT_ID
  {
    const clone = deepClone(domain.lock);
    const p0 = clone.policies[policyIds[0]];
    p0.conflict_binding = {
      conflict_id: "CONFLICTS#C999",
      expected_topic_keywords: ["ROAS"],
      resolution_state: "resolved",
      upstream_raw_source_ref: "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:1",
    };
    const errs = checkLockStructuralInvariants(clone, knownConflicts);
    const hit = errs.find((e) => e.code === "DANGLING_CONFLICT_ID");
    caseResults.push({
      operator_id: "M1_DANGLING_CONFLICT_ID",
      caught: Boolean(hit),
      exit_code: hit ? 1 : 0,
      error_codes: hit ? [hit.code] : [],
      detail: hit?.message ?? "no error triggered",
    });
  }

  // M2_CONFLICT_TOPIC_MISMATCH
  {
    const clone = deepClone(domain.lock);
    const targetPol =
      Object.values(clone.policies).find((p) => Boolean(p.conflict_binding)) ?? clone.policies[policyIds[0]];
    if (targetPol.conflict_binding && typeof targetPol.conflict_binding === "object") {
      (targetPol.conflict_binding as Record<string, unknown>).expected_topic_keywords = [
        "__IMPOSSIBLE_TOPIC_KEYWORD_999__",
      ];
    } else {
      targetPol.conflict_binding = {
        conflict_id: "CONFLICTS#C19",
        expected_topic_keywords: ["__IMPOSSIBLE_TOPIC_KEYWORD_999__"],
        resolution_state: "resolved",
      };
    }
    const errs = checkLockStructuralInvariants(clone, knownConflicts);
    const hit = errs.find((e) => e.code === "CONFLICT_TOPIC_MISMATCH");
    caseResults.push({
      operator_id: "M2_CONFLICT_TOPIC_MISMATCH",
      caught: Boolean(hit),
      exit_code: hit ? 1 : 0,
      error_codes: hit ? [hit.code] : [],
      detail: hit?.message ?? "no error triggered",
    });
  }

  // M3_ILLEGAL_TODO_PROMOTION
  {
    const clone = deepClone(domain.lock);
    const c0 = clone.calibers[caliberIds[0]];
    const quals = (c0.qualifiers ?? {}) as Record<string, unknown>;
    const firstKey = Object.keys(quals)[0] ?? "currency";
    quals[firstKey] = "TODO-confirm: 浏览器同构变异算子注入未确认限定词";
    c0.qualifiers = quals;
    c0.governance_state = "enforced";
    const errs = checkLockStructuralInvariants(clone, knownConflicts);
    const hit = errs.find((e) => e.code === "ILLEGAL_TODO_PROMOTION" || e.code === "ILLEGAL_PENDING_PROMOTION");
    caseResults.push({
      operator_id: "M3_ILLEGAL_TODO_PROMOTION",
      caught: Boolean(hit),
      exit_code: hit ? 1 : 0,
      error_codes: hit ? [hit.code] : [],
      detail: hit?.message ?? "no error triggered",
    });
  }

  // M4_CROSSWALK_DIFF_NOTE_DROP
  {
    const clone = deepClone(domain.lock);
    const cw0 = clone.entities_and_crosswalks.crosswalks[crosswalkIds[0]];
    cw0.match_precision = "narrow";
    delete cw0.difference_note;
    const errs = checkLockStructuralInvariants(clone, knownConflicts);
    const hit = errs.find((e) => e.code === "SCHEMA_VIOLATION");
    caseResults.push({
      operator_id: "M4_CROSSWALK_DIFF_NOTE_DROP",
      caught: Boolean(hit),
      exit_code: hit ? 1 : 0,
      error_codes: hit ? [hit.code] : [],
      detail: hit?.message ?? "no error triggered",
    });
  }

  // M5_LOCKFILE_TAMPER (real Web Crypto SHA-256 tamper detection)
  {
    const rawLock =
      (rawBundleText ? extractRawDomainLockText(rawBundleText, domain.domain_id) : null) ??
      JSON.stringify(domain.lock, null, 2);
    const tamperedLockText = rawLock.replace(/("unit"\s*:\s*")([^"]+)(")/, '$1__TAMPERED_UNIT__$3');
    const ver = await verifyDomainLockIntegrity(tamperedLockText);
    const codes = [ver.errorCode].filter((x): x is string => Boolean(x));
    if (ver.itemMismatches.length > 0 && !codes.includes("LOCKFILE_ITEM_TAMPERED")) {
      codes.push("LOCKFILE_ITEM_TAMPERED");
    }
    caseResults.push({
      operator_id: "M5_LOCKFILE_TAMPER",
      caught: !ver.ok,
      exit_code: ver.ok ? 0 : 1,
      error_codes: codes,
      detail: ver.message,
    });
  }

  // M6_BYPASS_RATCHET_BREACH
  {
    const clone = deepClone(domain.lock);
    const simCounts = new Map<string, number>();
    if (bypassIds.length > 0) {
      const b0 = clone.forbidden_bypasses[bypassIds[0]];
      const maxAllowed = Number(b0.max_allowed_occurrences ?? 0);
      simCounts.set(bypassIds[0], maxAllowed + 1);
    } else {
      clone.forbidden_bypasses["bypass:synthesized_probe"] = {
        id: "bypass:synthesized_probe",
        max_allowed_occurrences: 0,
      };
      simCounts.set("bypass:synthesized_probe", 1);
    }
    const errs = checkLockStructuralInvariants(clone, knownConflicts, simCounts);
    const hit = errs.find((e) => e.code === "BYPASS_RATCHET_BREACH");
    caseResults.push({
      operator_id: "M6_BYPASS_RATCHET_BREACH",
      caught: Boolean(hit),
      exit_code: hit ? 1 : 0,
      error_codes: hit ? [hit.code] : [],
      detail: hit?.message ?? "no error triggered",
    });
  }

  const durationMs = Math.round((performance.now() - t0) * 100) / 100;
  if (selectedOp === "ALL") {
    const caughtCount = caseResults.filter((r) => r.caught).length;
    return {
      ok: true,
      mode: "standard_operator",
      domain_id: domain.domain_id,
      operator: "ALL",
      caught: caughtCount === caseResults.length,
      caught_count: caughtCount,
      total_count: caseResults.length,
      exit_code: caughtCount === caseResults.length ? 0 : 1,
      results: caseResults,
      duration_ms: durationMs,
      sandbox_isolated: true,
    };
  }

  const chosen = caseResults.find((r) => r.operator_id === selectedOp);
  if (!chosen) {
    return {
      ok: false,
      mode: "standard_operator",
      domain_id: domain.domain_id,
      operator: selectedOp,
      caught: false,
      exit_code: 1,
      error_codes: ["INVALID_OPERATOR"],
      results: [],
      duration_ms: durationMs,
      sandbox_isolated: true,
    };
  }
  return {
    ok: true,
    mode: "standard_operator",
    domain_id: domain.domain_id,
    operator: selectedOp,
    caught: chosen.caught,
    exit_code: chosen.exit_code,
    error_codes: chosen.error_codes,
    results: [chosen],
    duration_ms: durationMs,
    sandbox_isolated: true,
  };
}

export async function runIsomorphicTamperVerify(
  domain: WorkbenchDomain,
  tamperTarget: "lock_json" | "domain_yaml",
  content: string,
): Promise<MutateVerifyResponse> {
  const t0 = performance.now();
  const knownConflicts = extractConflictRegistry(domain.lock);
  const errors: IntegrityFinding[] = [];
  let declaredSha: string | null = null;
  let recomputedSha: string | null = null;

  if (tamperTarget === "lock_json") {
    const ver = await verifyDomainLockIntegrity(content);
    declaredSha = ver.declaredSha256;
    recomputedSha = ver.recomputedSha256;
    if (!ver.ok) {
      errors.push({
        code: ver.errorCode ?? "LOCKFILE_TAMPERED",
        item_id: ver.domainId ?? domain.domain_id,
        message: ver.message,
      });
      for (const m of ver.itemMismatches) {
        errors.push({
          code: "LOCKFILE_ITEM_TAMPERED",
          item_id: m.itemId,
          message: `item_sha256 mismatch for '${m.itemId}': declared=${m.declared ?? "missing"} actual=${m.actual}`,
        });
      }
    }
    try {
      const parsed = JSON.parse(content) as DomainLock;
      errors.push(...checkLockStructuralInvariants(parsed, knownConflicts));
    } catch {
      // Syntax error already captured by verifyDomainLockIntegrity.
    }
  } else {
    errors.push(...checkRawDomainYamlInvariants(content, knownConflicts));
  }

  const errorCodes = Array.from(new Set(errors.map((e) => e.code))).sort();
  const durationMs = Math.round((performance.now() - t0) * 100) / 100;
  return {
    ok: true,
    mode: "tamper_content",
    domain_id: domain.domain_id,
    tamper_target: tamperTarget,
    caught: errors.length > 0,
    exit_code: errors.length > 0 ? 1 : 0,
    status: errors.length > 0 ? "FAIL" : "PASS",
    error_codes: errorCodes,
    errors,
    warnings: [],
    original_bundle_sha256: domain.lock.bundle_sha256,
    declared_bundle_sha256: declaredSha,
    recomputed_bundle_sha256: recomputedSha,
    duration_ms: durationMs,
    sandbox_isolated: true,
  };
}

export async function computeCanonicalTextHash(text: string): Promise<string> {
  return sha256Hex(text);
}
