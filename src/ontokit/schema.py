"""Pydantic v2 compile-side domain contract models and DomainQualifierProfile definitions.

Compile-side module ONLY: independent_checker.py MUST NOT import this module.
"""
from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

TODO_CONFIRM_RE = re.compile(r"^TODO-confirm:\s+\S.*$")
SLUG_RE = re.compile(r"^[a-z][a-z0-9_-]{1,62}$")
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
CONFLICT_ID_RE = re.compile(r"^(CONFLICTS#C\d+|ad:term:[a-z0-9-]+|ad:rule:[a-z0-9-]+)$")
ERROR_CODE_RE = re.compile(r"^[A-Z][A-Z0-9_]{2,63}$")

QualifierProfileName = Literal[
    "ad_performance_attribution",
    "compliance_sku_qualification",
    "affiliate_brand_guard",
    "omnichannel_margin_inventory",
    "custom",
]
MatchPrecision = Literal["exact", "narrow", "broad", "derived", "unmapped"]
GovernanceState = Literal["enforced", "shadow_audit", "hold_pending_signoff", "draft"]
EpistemicKind = Literal["fact", "supplied_policy"]
ValueType = Literal["float", "int", "decimal", "ratio", "score", "boolean", "string"]
RuleKind = Literal[
    "threshold_min",
    "threshold_max",
    "exact_lock",
    "forbidden_terms",
    "whitelist_domain",
    "derived_formula",
    "visibility_filter",
]
SurfaceType = Literal["mcp_tool", "bot_retriever", "patrol_cli", "http_endpoint"]
RbacRole = Literal["guest", "operator", "admin"]
LocatorKind = Literal[
    "ast_dict_key",
    "ast_assign",
    "ast_func",
    "json_pointer",
    "markdown_table_row",
    "regex_anchor",
]
BindingState = Literal["verified_present", "planned_target"]
PatternKind = Literal["regex", "ast_literal", "ast_func_def"]
DebtStatus = Literal["clean", "tracked_debt"]
ResolutionState = Literal["resolved", "pending", "clarified"]

# Built-in DomainQualifierProfile required keys and controlled value enums (SOP v4 §3.2)
PROFILE_QUALIFIER_SPECS: dict[str, dict[str, frozenset[str]]] = {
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


def _non_empty(value: str, field_name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field_name} must be a non-empty string")
    return value


def _contains_todo_confirm(obj: Any) -> bool:
    if isinstance(obj, str):
        return bool(TODO_CONFIRM_RE.match(obj))
    if isinstance(obj, list):
        return any(_contains_todo_confirm(x) for x in obj)
    if isinstance(obj, dict):
        return any(_contains_todo_confirm(v) for v in obj.values())
    return False


class _StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TargetRepo(_StrictModel):
    repo: str
    verified_rev: str
    notes: str | None = None

    @field_validator("repo", "verified_rev")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)


class Manifest(_StrictModel):
    schema_version: Literal["ontokit.domain/v1"]
    domain_id: str
    title: str
    qualifier_profile: QualifierProfileName
    asof: str
    owners: list[str] = Field(min_length=1)
    target_repos: list[TargetRepo] = Field(min_length=1)

    @field_validator("domain_id")
    @classmethod
    def _check_slug(cls, v: str) -> str:
        if not SLUG_RE.match(v):
            raise ValueError(f"domain_id '{v}' must match {SLUG_RE.pattern}")
        return v

    @field_validator("asof")
    @classmethod
    def _check_asof(cls, v: str) -> str:
        if not ISO_DATE_RE.match(v):
            raise ValueError(f"asof '{v}' must be ISO YYYY-MM-DD")
        return v

    @field_validator("title")
    @classmethod
    def _check_title(cls, v: str) -> str:
        return _non_empty(v, "title")

    @field_validator("owners")
    @classmethod
    def _check_owners(cls, v: list[str]) -> list[str]:
        if len(set(v)) != len(v):
            raise ValueError("owners must be unique")
        return [_non_empty(o, "owner") for o in v]


class CodeBinding(_StrictModel):
    repo: str
    path: str
    locator_kind: LocatorKind
    locator_expr: str
    pinned_line: int | None = Field(default=None, ge=1)
    binding_state: BindingState
    note: str | None = None

    @field_validator("repo", "path", "locator_expr")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)

    @field_validator("pinned_line")
    @classmethod
    def _reject_bool_line(cls, v: int | None) -> int | None:
        if isinstance(v, bool):
            raise ValueError("pinned_line cannot be a boolean")
        return v


class EntitySpec(_StrictModel):
    id: str
    label: str
    kind: str
    key_fields: list[str] = Field(min_length=1)
    description: str
    bindings: list[CodeBinding] | None = None

    @field_validator("id", "label", "kind", "description")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)


class CrosswalkSpec(_StrictModel):
    id: str
    entity_id: str
    external_system: str
    granularity: str
    external_term: str
    internal_term: str
    match_precision: MatchPrecision
    difference_note: str | None = None
    bindings: list[CodeBinding] = Field(min_length=1)

    @field_validator("id", "entity_id", "external_system", "granularity", "external_term", "internal_term")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)

    @model_validator(mode="after")
    def _check_difference_note(self) -> CrosswalkSpec:
        if self.match_precision != "exact":
            if not self.difference_note or not self.difference_note.strip():
                raise ValueError(
                    f"crosswalk '{self.id}' with match_precision='{self.match_precision}' requires non-empty difference_note"
                )
        return self


class EntitiesAndCrosswalks(_StrictModel):
    entities: list[EntitySpec]
    crosswalks: list[CrosswalkSpec]


class CaliberSpec(_StrictModel):
    id: str
    name: str
    description: str
    formula_expr: str
    numerator: str
    denominator: str
    value_type: ValueType
    unit: str
    qualifiers: dict[str, str] = Field(min_length=1)
    disambiguation_group: str | None = None
    qualifier_badge: str | None = None
    governance_state: GovernanceState
    conflict_flags: list[str]
    bindings: list[CodeBinding] = Field(min_length=1)

    @field_validator("id", "name", "description", "formula_expr", "numerator", "denominator", "unit")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)

    @field_validator("qualifiers")
    @classmethod
    def _check_qualifier_strings(cls, v: dict[str, str]) -> dict[str, str]:
        for qk, qv in v.items():
            _non_empty(qv, f"qualifiers.{qk}")
            if qv.startswith("TODO-confirm") and not TODO_CONFIRM_RE.match(qv):
                raise ValueError(f"qualifiers.{qk} has malformed TODO-confirm placeholder: {qv!r}")
        return v

    @model_validator(mode="after")
    def _check_disambiguation_and_todo(self) -> CaliberSpec:
        if self.disambiguation_group and (not self.qualifier_badge or not self.qualifier_badge.strip()):
            raise ValueError(
                f"caliber '{self.id}' with disambiguation_group='{self.disambiguation_group}' requires qualifier_badge"
            )
        if self.governance_state == "enforced" and _contains_todo_confirm(self.qualifiers):
            raise ValueError(f"caliber '{self.id}' contains TODO-confirm and cannot be promoted to 'enforced'")
        return self


class ScopeSpec(_StrictModel):
    markets: list[str] | None = None
    categories: list[str] | None = None
    channels: list[str] | None = None
    surfaces: list[str] | None = None

    @model_validator(mode="after")
    def _check_at_least_one(self) -> ScopeSpec:
        if not any([self.markets, self.categories, self.channels, self.surfaces]):
            raise ValueError("applies_to_scope must specify at least one non-empty scope list")
        return self


class ConflictBinding(_StrictModel):
    conflict_id: str
    expected_topic_keywords: list[str] = Field(min_length=1)
    resolution_state: ResolutionState
    upstream_raw_source_ref: str

    @field_validator("conflict_id")
    @classmethod
    def _check_conflict_id(cls, v: str) -> str:
        if not CONFLICT_ID_RE.match(v):
            raise ValueError(f"conflict_id '{v}' does not match {CONFLICT_ID_RE.pattern}")
        return v

    @field_validator("upstream_raw_source_ref")
    @classmethod
    def _check_ref(cls, v: str) -> str:
        return _non_empty(v, "upstream_raw_source_ref")


class PolicyRuleSpec(_StrictModel):
    id: str
    name: str
    epistemic_kind: EpistemicKind
    governance_state: GovernanceState
    rule_kind: RuleKind
    value: Any
    unit: str
    applies_to_scope: ScopeSpec
    owner: str | None = None
    review_cycle_days: int | None = Field(default=None, ge=1)
    conflict_binding: ConflictBinding | None = None
    conflict_flags: list[str]
    bindings: list[CodeBinding] = Field(min_length=1)

    @field_validator("id", "name", "unit")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)

    @field_validator("review_cycle_days")
    @classmethod
    def _reject_bool_days(cls, v: int | None) -> int | None:
        if isinstance(v, bool):
            raise ValueError("review_cycle_days cannot be a boolean")
        return v

    @field_validator("value")
    @classmethod
    def _check_value(cls, v: Any) -> Any:
        if v is None:
            raise ValueError("policy value cannot be null")
        if isinstance(v, str):
            _non_empty(v, "value")
            if v.startswith("TODO-confirm") and not TODO_CONFIRM_RE.match(v):
                raise ValueError(f"policy value has malformed TODO-confirm placeholder: {v!r}")
        if isinstance(v, (list, dict)) and len(v) == 0:
            raise ValueError("policy list/dict value cannot be empty")
        return v

    @model_validator(mode="after")
    def _check_epistemic_and_promotion(self) -> PolicyRuleSpec:
        if self.epistemic_kind == "supplied_policy":
            if not self.owner or not self.owner.strip():
                raise ValueError(f"supplied_policy '{self.id}' requires non-empty owner")
            if self.review_cycle_days is None:
                raise ValueError(f"supplied_policy '{self.id}' requires positive integer review_cycle_days")
        if self.governance_state == "enforced":
            if _contains_todo_confirm(self.value):
                raise ValueError(f"policy '{self.id}' contains TODO-confirm and cannot be promoted to 'enforced'")
            if self.conflict_binding and self.conflict_binding.resolution_state == "pending":
                raise ValueError(f"policy '{self.id}' has pending conflict_binding and cannot be promoted to 'enforced'")
        return self


class AllowedVerdict(_StrictModel):
    condition: str
    notes: str | None = None


class FilteredVerdict(_StrictModel):
    condition: str
    require_loss_report: bool
    error_code: str | None = None

    @field_validator("error_code")
    @classmethod
    def _check_code(cls, v: str | None) -> str | None:
        if v is not None and not ERROR_CODE_RE.match(v):
            raise ValueError(f"invalid error_code '{v}'")
        return v


class ViolationVerdict(_StrictModel):
    condition: str
    error_code: str
    require_loss_report: bool | None = None

    @field_validator("error_code")
    @classmethod
    def _check_code(cls, v: str) -> str:
        if not ERROR_CODE_RE.match(v):
            raise ValueError(f"invalid error_code '{v}'")
        return v


class VerdictContract(_StrictModel):
    allowed: AllowedVerdict
    filtered: FilteredVerdict
    violation: ViolationVerdict
    fail_closed: Literal[True]


class ActionGateSpec(_StrictModel):
    id: str
    name: str
    surface_type: SurfaceType
    target_identifier: str
    min_rbac_role: RbacRole
    evaluated_policies: list[str]
    required_calibers: list[str]
    verdict_contract: VerdictContract
    bindings: list[CodeBinding] = Field(min_length=1)

    @field_validator("id", "name", "target_identifier")
    @classmethod
    def _check_non_empty(cls, v: str, info: Any) -> str:
        return _non_empty(v, info.field_name)


class BypassScanSpec(_StrictModel):
    id: str
    description: str
    repo: str
    file_glob: str
    pattern_kind: PatternKind
    pattern: str
    exclude_paths: list[str]
    max_allowed_occurrences: int = Field(ge=0)
    debt_status: DebtStatus

    @field_validator("max_allowed_occurrences")
    @classmethod
    def _reject_bool_occ(cls, v: int) -> int:
        if isinstance(v, bool):
            raise ValueError("max_allowed_occurrences cannot be boolean")
        return v

    @model_validator(mode="after")
    def _check_debt_consistency(self) -> BypassScanSpec:
        if self.debt_status == "clean" and self.max_allowed_occurrences != 0:
            raise ValueError(f"bypass '{self.id}' with debt_status='clean' must set max_allowed_occurrences=0")
        if self.debt_status == "tracked_debt" and self.max_allowed_occurrences < 1:
            raise ValueError(f"bypass '{self.id}' with debt_status='tracked_debt' must set max_allowed_occurrences>=1")
        return self


class DomainContract(_StrictModel):
    manifest: Manifest
    entities_and_crosswalks: EntitiesAndCrosswalks
    calibers: list[CaliberSpec]
    policies: list[PolicyRuleSpec]
    action_gates: list[ActionGateSpec]
    forbidden_bypasses: list[BypassScanSpec]

    @model_validator(mode="after")
    def _check_cross_references_and_profile(self) -> DomainContract:
        seen_ids: set[str] = set()
        entity_ids: set[str] = set()
        caliber_ids: set[str] = set()
        policy_ids: set[str] = set()

        def _register(item_id: str, bucket: set[str] | None = None) -> None:
            if item_id in seen_ids:
                raise ValueError(f"duplicate id detected across domain: '{item_id}'")
            seen_ids.add(item_id)
            if bucket is not None:
                bucket.add(item_id)

        for ent in self.entities_and_crosswalks.entities:
            _register(ent.id, entity_ids)
        for cw in self.entities_and_crosswalks.crosswalks:
            _register(cw.id)
            if cw.entity_id not in entity_ids:
                raise ValueError(f"crosswalk '{cw.id}' references unknown entity_id '{cw.entity_id}'")

        profile_spec = PROFILE_QUALIFIER_SPECS.get(self.manifest.qualifier_profile, {})
        for cal in self.calibers:
            _register(cal.id, caliber_ids)
            for req_key, allowed_vals in profile_spec.items():
                if req_key not in cal.qualifiers:
                    raise ValueError(
                        f"caliber '{cal.id}' missing required qualifier '{req_key}' "
                        f"for profile '{self.manifest.qualifier_profile}'"
                    )
                val = cal.qualifiers[req_key]
                if not TODO_CONFIRM_RE.match(val) and val not in allowed_vals:
                    raise ValueError(
                        f"caliber '{cal.id}' qualifier '{req_key}={val!r}' not in allowed enum "
                        f"{sorted(allowed_vals)} and not a valid TODO-confirm placeholder"
                    )

        for pol in self.policies:
            _register(pol.id, policy_ids)

        for gate in self.action_gates:
            _register(gate.id)
            for pid in gate.evaluated_policies:
                if pid not in policy_ids:
                    raise ValueError(f"action_gate '{gate.id}' references unknown policy '{pid}'")
            for cid in gate.required_calibers:
                if cid not in caliber_ids:
                    raise ValueError(f"action_gate '{gate.id}' references unknown caliber '{cid}'")

        for bp in self.forbidden_bypasses:
            _register(bp.id)

        return self
