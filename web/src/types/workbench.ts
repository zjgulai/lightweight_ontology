export type StudioRoute =
  | "welcome"
  | "ecosystem"
  | "portfolio"
  | "contracts"
  | "blast-radius"
  | "mutation-lab"
  | "scaffolder"
  | "runtime-spec";

export type AudienceLens = "business" | "architect";

export type ContractTab = "calibers" | "policies" | "crosswalks" | "action_gates" | "forbidden_bypasses";

export interface StudioNavTarget {
  route: StudioRoute;
  domainId?: string;
  tab?: ContractTab;
  filter?: string;
  itemId?: string;
  replayCase?: "case_c_unknown_sku" | "case_a_feishu_hold_isolation" | "case_b_tcpl_dual_formula";
  lens?: AudienceLens;
}

export type RuntimeEngineState =
  | "tencent_cloud_live"
  | "gh_pages_static"
  | "local_sage_hub_dev"
  | "degraded_readonly_fallback";

export type GovernanceState = "enforced" | "shadow_audit" | "hold_pending_signoff" | "draft";
export type EpistemicKind = "fact" | "supplied_policy";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type ProjectionName = "bot_prompt" | "guest_public" | "mcp_compact";
export type GateVerdict = "ALLOWED" | "FILTERED" | "VIOLATION";
export type QualifierProfileName =
  | "ad_performance_attribution"
  | "compliance_sku_qualification"
  | "affiliate_brand_guard"
  | "omnichannel_margin_inventory"
  | "custom";

export interface KernelProof {
  compiler_closure: string[];
  checker_closure: string[];
  intersection: string[];
  zero_shared_logic_verified: boolean;
  reverse_import_violations: string[];
  zero_reverse_import_verified: boolean;
  orchestration_modules: string[];
}

export interface McpUriSummary {
  uri: string;
  domain_id: string;
  exported_count: number;
  excluded_hold_count: number;
  bundle_sha256_prefix: string;
  status: string;
}

export interface BypassZeroedDetail {
  domain_id: string;
  id: string;
  repo: string;
  file_glob: string;
  baseline_wave6: number;
  current_max_allowed: number;
  actual_count: number | null;
  debt_status: string;
  remediation_summary: string;
}

export interface BypassRuleSummary {
  domain_id: string;
  id: string;
  repo: string;
  file_glob: string;
  pattern_kind: string;
  pattern: string;
  description: string;
  actual_count: number | null;
  max_allowed_occurrences: number;
  debt_status: string;
}

export interface SharedCoreEntity {
  entity_id: string;
  kind: string;
  primary_key: string;
  key_fields: string[];
  participating_domains: string[];
  domain_coverage: string;
  alignment: string;
  bound_crosswalk_count: number;
}

export interface DomainSummaryRow {
  domain_id: string;
  title: string;
  qualifier_profile: QualifierProfileName;
  asof: string;
  check_status: string;
  bundle_sha256: string;
  bundle_sha256_prefix: string;
  total_items: number;
  entity_count: number;
  crosswalk_count: number;
  caliber_count: number;
  policy_count: number;
  action_gate_count: number;
  forbidden_bypass_count: number;
  fact_count: number;
  supplied_policy_count: number;
  enforced_count: number;
  shadow_audit_count: number;
  hold_pending_signoff_count: number;
  todo_confirm_blocker_count: number;
  bypass_actual_total: number | null;
  bypass_max_allowed_total: number;
}

export interface TriRepoParityRepo {
  repo: string;
  lock_path: string;
  contracts_path: string;
  embedded: boolean | null;
  bundle_sha256: string | null;
  lock_byte_identical: boolean | null;
  contracts_byte_identical: boolean | null;
  parity: string;
}

export interface HotwireHighlight {
  id: string;
  repo: string;
  path: string;
  bypass_id: string;
  before: string;
  after: string;
}

export interface GateCatalogItem {
  gate_id: string;
  name: string;
  kill_criteria: string[];
  invariant: string;
  offline_behavior: string;
}

export interface PortfolioSummary {
  verdict: string;
  domain_count: number;
  total_governed_items: number;
  asset_counts: {
    entities: number;
    crosswalks: number;
    calibers: number;
    policies: number;
    action_gates: number;
    forbidden_bypasses: number;
  };
  epistemic_split: {
    fact: number;
    supplied_policy: number;
  };
  governance_distribution: {
    enforced: number;
    shadow_audit: number;
    hold_pending_signoff: number;
    draft: number;
  };
  todo_confirm_blockers_total: number;
  mcp_uri_count: number;
  mcp_uri_conflicts: number;
  mcp_uris: McpUriSummary[];
  bypass_ratchet: {
    current_actual_total: number | null;
    current_max_allowed_total: number;
    initial_baseline_total: number;
    wave_a1_zeroed_total: number;
    wave_a1_zeroed_details: BypassZeroedDetail[];
    rules: BypassRuleSummary[];
  };
  shared_core_entities: SharedCoreEntity[];
  primary_key_mismatches: number;
  domain_rows: DomainSummaryRow[];
  tri_repo_lock_parity: {
    primary_domain_id: string;
    primary_bundle_sha256: string;
    primary_bundle_sha256_prefix: string;
    parity_status: string;
    repos: TriRepoParityRepo[];
    wave_a1_hotwire_highlights: HotwireHighlight[];
  };
  gates_catalog: GateCatalogItem[];
}

export interface GraphNode {
  id: string;
  kind: string;
  label: string;
  governance_state: string | null;
  epistemic_kind: string | null;
  is_target: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
}

export interface LayeredBlastRadius {
  domain_id: string;
  target_item: string;
  target_kind: string;
  risk_level: RiskLevel;
  direct_impact: string[];
  transitive_impact: string[];
  affected_action_gates: string[];
  affected_surfaces: string[];
  affected_code_bindings: string[];
  affected_conflict_bindings: string[];
  layer_1_source: GraphNode[];
  layer_2_policies_conflicts: GraphNode[];
  layer_3_action_gates: GraphNode[];
  layer_4_code_mcp_surfaces: GraphNode[];
  edges: GraphEdge[];
  markdown_report: string;
}

export interface HeldItem {
  item_id: string;
  item_kind: string;
  governance_state: string;
  reason: string;
}

export interface FeishuCardsSummary {
  scanned_total: number;
  allowed_review: number;
  filtered_hold_pending_signoff: number;
  sample_filtered_card_ids: string[];
  source: string;
}

export interface ProjectionReport {
  domain_id: string;
  projection: ProjectionName;
  total_items: number;
  retained_count: number;
  dropped_count: number;
  dropped_items: string[];
  held_items: HeldItem[];
  fields_before: number;
  fields_after: number;
  field_retention_ratio: number;
  entailment_preserved: boolean;
  entailment_violations: string[];
  retained_item_ids: string[];
  markdown_report: string;
  feishu_cards_summary?: FeishuCardsSummary;
}

export interface MutationCatalogEntry {
  operator_id: string;
  title: string;
  description: string;
  mutation_target: string;
  tamper_diff_example: string;
  expected_error_codes: string[];
  severity: string;
}

export interface LockBlocker {
  item_id: string;
  field: string;
  reason: string;
  max_allowed_state: string;
}

export interface DomainLock {
  lock_version: string;
  domain_id: string;
  qualifier_profile: QualifierProfileName;
  asof: string;
  source_domain_sha256: string;
  bundle_sha256: string;
  manifest: Record<string, unknown>;
  epistemic_summary: Record<string, number>;
  todo_confirm_blockers: LockBlocker[];
  item_sha256: Record<string, string>;
  mcp_resources: Record<string, unknown>;
  entities_and_crosswalks: {
    entities: Record<string, Record<string, unknown>>;
    crosswalks: Record<string, Record<string, unknown>>;
  };
  calibers: Record<string, Record<string, unknown>>;
  policies: Record<string, Record<string, unknown>>;
  action_gates: Record<string, Record<string, unknown>>;
  forbidden_bypasses: Record<string, Record<string, unknown>>;
}

export interface WorkbenchDomain {
  domain_id: string;
  manifest: {
    schema_version: string;
    domain_id: string;
    title: string;
    qualifier_profile: QualifierProfileName;
    asof: string;
    owners: string[];
    target_repos: Array<{ repo: string; verified_rev: string; notes?: string }>;
  };
  lock: DomainLock;
  mcp_resources: Record<string, unknown>;
  raw_domain_yaml: string;
  contracts_py_source: string;
  blast_radius_index: Record<string, LayeredBlastRadius>;
  projections: Record<ProjectionName, ProjectionReport>;
  mutation_catalog: MutationCatalogEntry[];
}

export interface SkuProfile {
  sku_code: string;
  display_name: string;
  tactical_role: string;
  aov_usd: number;
  base_gross_margin_pct: number;
  tiktok_net_margin_pct: number;
}

export interface TcplDualFormulaCalc {
  sku_code: string;
  inputs: {
    aov_usd: number;
    base_gross_margin_pct: number;
    shopify_target_roas: number;
    refund_rate_pct: number;
    target_net_margin_pct: number;
  };
  formula_a_economics_tcpl_usd: number;
  formula_b_constitution_step1_tcpl_usd: number;
  delta_usd: number;
  delta_pct: number;
}

export interface ShadowReplayPresets {
  case_a_feishu_hold_isolation: {
    surface: string;
    gate_id: string;
    policy_id: string;
    scanned_total: number;
    allowed_review: number;
    filtered_hold_pending_signoff: number;
    status_distribution: Record<string, number>;
    sample_filtered_card_ids: string[];
    filtered_card_ids: string[];
    error_code: string;
    epistemic_verdict: string;
    source: string;
  };
  case_b_tcpl_dual_formula: {
    default_sku_code: string;
    conflict_id: string;
    policy_id: string;
    formula_a_label: string;
    formula_b_label: string;
    m9_summary: TcplDualFormulaCalc;
    global_params: {
      shopify_target_roas: number;
      refund_rate_pct: number;
      target_net_margin_pct: number;
    };
    sku_profiles: Record<string, SkuProfile>;
    error_code: string;
    epistemic_verdict: string;
    source: string;
  };
  case_c_unknown_sku: {
    default_probe_sku: string;
    canonical_whitelist: string[];
    alias_map: Record<string, string>;
    policy_id: string;
    gate_id: string;
    error_code: string;
    gate_error_code: string;
    epistemic_verdict: string;
    legacy_fallbacks: Record<string, string>;
  };
}

export interface QualifierProfileSpec {
  required_keys: string[];
  enums: Record<string, string[]>;
  default_title: string;
  default_qualifiers: Record<string, string>;
  default_scope: Record<string, string[]>;
}

export interface SearchIndexEntry {
  doc_id: string;
  domain_id: string;
  item_id: string;
  item_kind: string;
  title: string;
  description: string;
  governance_state: string | null;
  epistemic_kind: string | null;
  conflict_ids: string[];
  mcp_uri: string | null;
  code_bindings: string[];
  keywords: string[];
}

export interface WorkbenchBundle {
  bundle_format: "ontokit.workbench/v1";
  version: string;
  workbench_sha256: string;
  kernel_proof: KernelProof;
  portfolio_summary: PortfolioSummary;
  domains: WorkbenchDomain[];
  shadow_replay_presets: ShadowReplayPresets;
  qualifier_profiles: Record<QualifierProfileName, QualifierProfileSpec>;
  search_index: SearchIndexEntry[];
}

export interface HealthzResponse {
  ok: boolean;
  status: string;
  version: string;
  runtime_mode: "tencent_cloud_sandbox" | "local_sage_hub_dev";
  visitor_write_protected: boolean;
  sage_hub_connected: boolean;
  primary_bundle_sha256: string | null;
  workbench_sha256: string | null;
  workbench_sha256_verified: boolean | null;
  domain_count: number;
  total_governed_items: number;
  tri_repo_lock_parity: string;
}

export interface IntegrityFinding {
  code: string;
  item_id: string;
  message: string;
}

export interface MutateVerifyResponse {
  ok: boolean;
  mode: "standard_operator" | "tamper_content";
  domain_id: string;
  operator?: string;
  tamper_target?: "lock_json" | "domain_yaml";
  caught: boolean;
  caught_count?: number;
  total_count?: number;
  exit_code: number;
  status?: string;
  error_codes?: string[];
  errors?: IntegrityFinding[];
  warnings?: IntegrityFinding[];
  results?: Array<{
    operator_id: string;
    caught: boolean;
    exit_code: number;
    error_codes: string[];
    detail: string;
  }>;
  original_bundle_sha256?: string | null;
  declared_bundle_sha256?: string | null;
  recomputed_bundle_sha256?: string | null;
  duration_ms: number;
  sandbox_isolated: boolean;
}

export interface ProvenanceReceipt {
  domain_id: string;
  asof: string;
  bundle_sha256: string;
  applied_caliber_ids: string[];
  evaluated_policy_ids: string[];
  item_sha256: Record<string, string>;
  epistemic_verdict: "entailed_from_facts" | "entailed_under_supplied_policy";
  gate_verdict: GateVerdict;
  filtered_items: Array<Record<string, unknown>>;
  error_code: string | null;
}

export interface ShadowReplayResponse {
  ok: boolean;
  case: "case_c_unknown_sku" | "case_a_feishu_hold_isolation" | "case_b_tcpl_dual_formula";
  gate_verdict: GateVerdict;
  epistemic_verdict: "entailed_from_facts" | "entailed_under_supplied_policy";
  error_code: string | null;
  _provenance: ProvenanceReceipt;
  [key: string]: unknown;
}

export interface ScaffoldPreviewInput {
  domain_id: string;
  title?: string;
  qualifier_profile: QualifierProfileName;
  requested_governance_state?: GovernanceState;
  crosswalk?: {
    external_system?: string;
    external_term?: string;
    internal_term?: string;
    match_precision?: "exact" | "narrow" | "broad" | "derived" | "unmapped";
    difference_note?: string;
  };
  caliber?: {
    name?: string;
    formula_expr?: string;
    unit?: string;
    qualifier_badge?: string;
    qualifiers?: Record<string, string>;
  };
  policy?: {
    name?: string;
    epistemic_kind?: EpistemicKind;
    rule_kind?: string;
    value?: string | number;
    unit?: string;
  };
}

export interface ScaffoldPreviewResponse {
  ok: boolean;
  domain_id: string;
  qualifier_profile: QualifierProfileName;
  requested_governance_state: GovernanceState;
  validation: {
    ok: boolean;
    compile_ok: boolean;
    check_exit_code: number;
    errors: IntegrityFinding[];
    warnings: IntegrityFinding[];
    todo_confirm_blockers: LockBlocker[];
    enforced_promotion_locked: boolean;
    lock_reason: string;
  };
  domain_yaml: string;
  contracts_py: string | null;
  lock_json: string | null;
}
