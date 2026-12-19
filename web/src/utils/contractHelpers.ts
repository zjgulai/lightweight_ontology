import type { ContractTab, LockBlocker, WorkbenchBundle, WorkbenchDomain } from "../types/workbench";

export const DOMAIN_LABELS: Record<string, { zh: string; en: string }> = {
  ad_performance_attribution: { zh: "广告投放与双口径归因", en: "Ad Performance & Attribution" },
  affiliate_brand_guard: { zh: "联盟品牌词防劫持", en: "Affiliate Brand Guard" },
  compliance_sku_qualification: { zh: "合规禁词与硬件参数锁", en: "Compliance & SKU Qualification" },
  omnichannel_margin_inventory: { zh: "全渠道净贡献与库存水位", en: "Omnichannel Margin & Inventory" },
};

export interface NormalizedContractItem {
  id: string;
  kind: "entity" | "crosswalk" | "caliber" | "policy" | "action_gate" | "forbidden_bypass";
  tab: ContractTab;
  title: string;
  governanceState: string;
  epistemicKind: string | null;
  badgeText: string;
  formulaOrValue: string;
  conflictId: string | null;
  conflictResolutionState: string | null;
  disambiguationGroup: string | null;
  matchPrecision: string | null;
  differenceNote: string | null;
  itemSha256: string | null;
  blockers: LockBlocker[];
  hasPlannedBinding: boolean;
  isPromotionBlocked: boolean;
  raw: Record<string, unknown>;
}

const TODO_RE = /TODO-confirm:\s*\S/;

export function formatValueCompact(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") return Number.isInteger(val) ? String(val) : String(val);
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return val.map((x) => String(x)).join(", ");
  return JSON.stringify(val);
}

export function normalizeDomainItems(domain: WorkbenchDomain): NormalizedContractItem[] {
  const lock = domain.lock;
  const blockerMap = new Map<string, LockBlocker[]>();
  for (const blk of lock.todo_confirm_blockers ?? []) {
    const arr = blockerMap.get(blk.item_id) ?? [];
    arr.push(blk);
    blockerMap.set(blk.item_id, arr);
  }

  const out: NormalizedContractItem[] = [];

  for (const [id, raw] of Object.entries(lock.calibers ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const blockers = blockerMap.get(id) ?? [];
    const bindings = (raw.bindings as Array<Record<string, unknown>> | undefined) ?? [];
    const hasPlanned = bindings.some((b) => b.binding_state === "planned_target");
    const gov = String(raw.governance_state ?? "shadow_audit");
    const hasTodoInRaw = TODO_RE.test(JSON.stringify(raw.qualifiers ?? {}));
    out.push({
      id,
      kind: "caliber",
      tab: "calibers",
      title: String(raw.name ?? id),
      governanceState: gov,
      epistemicKind: null,
      badgeText: String(raw.qualifier_badge ?? raw.unit ?? "—"),
      formulaOrValue: String(raw.formula_expr ?? "—"),
      conflictId: null,
      conflictResolutionState: null,
      disambiguationGroup: typeof raw.disambiguation_group === "string" ? raw.disambiguation_group : null,
      matchPrecision: null,
      differenceNote: null,
      itemSha256: lock.item_sha256?.[id] ?? null,
      blockers,
      hasPlannedBinding: hasPlanned,
      isPromotionBlocked: gov !== "enforced" && (blockers.length > 0 || hasTodoInRaw || hasPlanned),
      raw,
    });
  }

  for (const [id, raw] of Object.entries(lock.policies ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const blockers = blockerMap.get(id) ?? [];
    const bindings = (raw.bindings as Array<Record<string, unknown>> | undefined) ?? [];
    const hasPlanned = bindings.some((b) => b.binding_state === "planned_target");
    const cb = (raw.conflict_binding as Record<string, unknown> | undefined) ?? undefined;
    const conflictId = cb && typeof cb.conflict_id === "string" ? cb.conflict_id : null;
    const conflictState = cb && typeof cb.resolution_state === "string" ? cb.resolution_state : null;
    const gov = String(raw.governance_state ?? "shadow_audit");
    const hasTodoInVal = typeof raw.value === "string" && TODO_RE.test(raw.value);
    out.push({
      id,
      kind: "policy",
      tab: "policies",
      title: String(raw.name ?? id),
      governanceState: gov,
      epistemicKind: typeof raw.epistemic_kind === "string" ? raw.epistemic_kind : null,
      badgeText: String(raw.rule_kind ?? raw.epistemic_kind ?? "—"),
      formulaOrValue: `${formatValueCompact(raw.value)}${raw.unit ? ` ${String(raw.unit)}` : ""}`,
      conflictId,
      conflictResolutionState: conflictState,
      disambiguationGroup: null,
      matchPrecision: null,
      differenceNote: null,
      itemSha256: lock.item_sha256?.[id] ?? null,
      blockers,
      hasPlannedBinding: hasPlanned,
      isPromotionBlocked:
        gov !== "enforced" && (blockers.length > 0 || hasTodoInVal || conflictState === "pending" || hasPlanned),
      raw,
    });
  }

  for (const [id, raw] of Object.entries(lock.entities_and_crosswalks?.crosswalks ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const precision = String(raw.match_precision ?? "exact");
    out.push({
      id,
      kind: "crosswalk",
      tab: "crosswalks",
      title: `${String(raw.external_system ?? "")}: ${String(raw.external_term ?? "")}`,
      governanceState: precision === "exact" ? "enforced" : "shadow_audit",
      epistemicKind: null,
      badgeText: precision,
      formulaOrValue: `${String(raw.external_term ?? "")} → ${String(raw.internal_term ?? "")}`,
      conflictId: null,
      conflictResolutionState: null,
      disambiguationGroup: null,
      matchPrecision: precision,
      differenceNote: typeof raw.difference_note === "string" ? raw.difference_note : null,
      itemSha256: lock.item_sha256?.[id] ?? null,
      blockers: [],
      hasPlannedBinding: false,
      isPromotionBlocked: false,
      raw,
    });
  }

  for (const [id, raw] of Object.entries(lock.action_gates ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const vc = (raw.verdict_contract as Record<string, Record<string, unknown>> | undefined) ?? {};
    out.push({
      id,
      kind: "action_gate",
      tab: "action_gates",
      title: String(raw.name ?? id),
      governanceState: "enforced",
      epistemicKind: null,
      badgeText: String(raw.surface_type ?? "gate"),
      formulaOrValue: String(vc.violation?.error_code ?? raw.target_identifier ?? "—"),
      conflictId: null,
      conflictResolutionState: null,
      disambiguationGroup: null,
      matchPrecision: null,
      differenceNote: null,
      itemSha256: lock.item_sha256?.[id] ?? null,
      blockers: [],
      hasPlannedBinding: false,
      isPromotionBlocked: false,
      raw,
    });
  }

  for (const [id, raw] of Object.entries(lock.forbidden_bypasses ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const maxAllowed = Number(raw.max_allowed_occurrences ?? 0);
    const debtStatus = String(raw.debt_status ?? "tracked_debt");
    out.push({
      id,
      kind: "forbidden_bypass",
      tab: "forbidden_bypasses",
      title: String(raw.description ?? id),
      governanceState: debtStatus,
      epistemicKind: null,
      badgeText: String(raw.pattern_kind ?? "regex"),
      formulaOrValue: `${String(raw.repo ?? "")}:${String(raw.file_glob ?? "")} (max=${maxAllowed})`,
      conflictId: null,
      conflictResolutionState: null,
      disambiguationGroup: null,
      matchPrecision: null,
      differenceNote: null,
      itemSha256: lock.item_sha256?.[id] ?? null,
      blockers: [],
      hasPlannedBinding: false,
      isPromotionBlocked: false,
      raw,
    });
  }

  return out;
}

export function findContractItemById(domain: WorkbenchDomain, itemId: string): NormalizedContractItem | null {
  const all = normalizeDomainItems(domain);
  const direct = all.find((x) => x.id === itemId);
  if (direct) return direct;
  const ent = domain.lock.entities_and_crosswalks?.entities?.[itemId];
  if (ent) {
    return {
      id: itemId,
      kind: "entity",
      tab: "crosswalks",
      title: String(ent.label ?? itemId),
      governanceState: "enforced",
      epistemicKind: null,
      badgeText: String(ent.kind ?? "entity"),
      formulaOrValue: `PK: ${Array.isArray(ent.key_fields) ? ent.key_fields.join(", ") : "—"}`,
      conflictId: null,
      conflictResolutionState: null,
      disambiguationGroup: null,
      matchPrecision: "exact",
      differenceNote: typeof ent.description === "string" ? ent.description : null,
      itemSha256: domain.lock.item_sha256?.[itemId] ?? null,
      blockers: [],
      hasPlannedBinding: false,
      isPromotionBlocked: false,
      raw: ent,
    };
  }
  return null;
}

export function findSiblingCalibers(domain: WorkbenchDomain, item: NormalizedContractItem): NormalizedContractItem[] {
  if (!item.disambiguationGroup) return [];
  return normalizeDomainItems(domain).filter(
    (other) => other.kind === "caliber" && other.disambiguationGroup === item.disambiguationGroup,
  );
}

export function mcpUriForItem(domainId: string, kind: NormalizedContractItem["kind"]): string | null {
  if (kind === "entity" || kind === "crosswalk") return `ontology://${domainId}/crosswalks`;
  if (kind === "caliber") return `ontology://${domainId}/calibers`;
  if (kind === "policy") return `ontology://${domainId}/policies`;
  if (kind === "action_gate") return `ontology://${domainId}/action-gates`;
  return null;
}

export function extractYamlSnippet(rawYaml: string, itemId: string): string {
  const escaped = itemId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blocks = rawYaml.split(/\n(?=\s*-\s+id:\s*)/);
  const hit = blocks.find((b) => new RegExp(`^\\s*-\\s+id:\\s*["']?${escaped}["']?\\s*$`, "m").test(b));
  return hit ? hit.trim() : `# 未定位到 ${itemId} 独立 YAML 块，可在完整域契约中检索。`;
}

export function resolveTabForKind(kind: string): ContractTab {
  if (kind === "caliber") return "calibers";
  if (kind === "policy") return "policies";
  if (kind === "action_gate") return "action_gates";
  if (kind === "forbidden_bypass") return "forbidden_bypasses";
  return "crosswalks";
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below.
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildHashUrl(target: {
  route: string;
  domainId?: string;
  tab?: string;
  filter?: string;
  itemId?: string;
  replayCase?: string;
}): string {
  const params = new URLSearchParams();
  if (target.domainId) params.set("domain", target.domainId);
  if (target.tab) params.set("tab", target.tab);
  if (target.filter) params.set("filter", target.filter);
  if (target.itemId) params.set("item", target.itemId);
  if (target.replayCase) params.set("case", target.replayCase);
  const qs = params.toString();
  return `#/${target.route}${qs ? `?${qs}` : ""}`;
}

export function getGlobalSearchCategory(kind: string, conflictIds: string[]): string {
  if (conflictIds.length > 0 && kind === "conflict") return "conflicts";
  if (kind === "caliber") return "calibers";
  if (kind === "policy" || kind === "action_gate") return "policies_gates";
  if (kind === "entity" || kind === "crosswalk" || kind === "forbidden_bypass") return "entities_bypasses";
  return "code_mcp";
}

export function summarizeBundleTotals(bundle: WorkbenchBundle): {
  entities: number;
  crosswalks: number;
  calibers: number;
  policies: number;
  gates: number;
  bypasses: number;
} {
  const ac = bundle.portfolio_summary.asset_counts;
  return {
    entities: ac.entities,
    crosswalks: ac.crosswalks,
    calibers: ac.calibers,
    policies: ac.policies,
    gates: ac.action_gates,
    bypasses: ac.forbidden_bypasses,
  };
}
