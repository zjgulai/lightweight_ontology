"""New-domain scaffolder generating Draft 2020-12 compliant domain.yaml templates."""
from __future__ import annotations

import datetime as dt
import re
from pathlib import Path
from typing import Any

import yaml

_SLUG_RE = re.compile(r"^[a-z][a-z0-9_-]{1,62}$")

_PROFILE_DEFAULTS: dict[str, dict[str, Any]] = {
    "ad_performance_attribution": {
        "title": "广告投放、预算宪法与双口径归因域",
        "entity": {
            "id": "entity:ad_campaign",
            "label": "广告系列",
            "kind": "ad_object",
            "key_fields": ["campaign_name"],
            "description": "跨平台广告投放系列对象主键",
        },
        "qualifiers": {
            "currency": "RMB",
            "cost_scope": "media_plus_gtm",
            "tax_included": "TODO-confirm: 请财务 owner 确认销售额是否含税",
            "attribution_window": "TODO-confirm: 请投放 owner 确认归因窗口",
        },
        "caliber_unit": "x",
        "formula_expr": "SUM(sales_amount) / SUM(ABS(total_ad_cost))",
        "numerator": "SUM(sales_amount)",
        "denominator": "SUM(ABS(total_ad_cost))",
        "badge": "RMB全口径考核线",
        "scope": {"channels": ["shopify_dtc"], "markets": ["NA", "EU"]},
        "conflict_id": "CONFLICTS#C19",
        "conflict_keywords": ["ROAS", "健康阈值"],
        "conflict_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:41",
    },
    "compliance_sku_qualification": {
        "title": "全球营销合规、医疗禁令词与 SKU 硬件参数锁域",
        "entity": {
            "id": "entity:sku_trust_profile",
            "label": "SKU 合规事实档案",
            "kind": "product_compliance",
            "key_fields": ["sku_code"],
            "description": "SKU 客观硬件参数与区域合规准入事实主键",
        },
        "qualifiers": {
            "market_regime": "NA_FDA_FTC",
            "claim_class": "medical",
            "disclosure_required": "TODO-confirm: 请法务 owner 确认对应投放场景披露要求",
        },
        "caliber_unit": "count",
        "formula_expr": "COUNT(matched_p0_veto_terms)",
        "numerator": "COUNT(matched_p0_veto_terms)",
        "denominator": "1",
        "badge": "NA_FDA_FTC医疗否决口径",
        "scope": {"markets": ["NA", "EU"], "categories": ["wearable_breast_pump"]},
        "conflict_id": "CONFLICTS#C1",
        "conflict_keywords": ["EQ", "P0"],
        "conflict_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:23",
    },
    "affiliate_brand_guard": {
        "title": "多国多联盟品牌词防劫持与白名单门禁域",
        "entity": {
            "id": "entity:affiliate_domain",
            "label": "联盟跳转着陆域名",
            "kind": "brand_guard_object",
            "key_fields": ["registrable_domain"],
            "description": "付费搜索品牌词着陆页与联盟归属域名实体",
        },
        "qualifiers": {
            "country_market": "US",
            "keyword_tier": "TM_CORE",
            "evidence_grade": "TODO-confirm: 请风控 owner 确认拒付最低证据等级",
        },
        "caliber_unit": "USD",
        "formula_expr": "prior_clicks * market_factor * position_factor * cvr * aov * commission_pct",
        "numerator": "estimated_commission_bleed_usd",
        "denominator": "1",
        "badge": "US品牌核心词启发式口径",
        "scope": {"markets": ["US", "GB", "DE"]},
        "conflict_id": "CONFLICTS#C19",
        "conflict_keywords": ["ROAS"],
        "conflict_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:41",
    },
    "omnichannel_margin_inventory": {
        "title": "全渠道税费剥离净贡献与库存水位联动域",
        "entity": {
            "id": "entity:channel_sku_unit",
            "label": "渠道 SKU 经营单元",
            "kind": "margin_inventory_unit",
            "key_fields": ["sku_code", "channel"],
            "description": "全渠道毛利与库存安全水位联合约束主键",
        },
        "qualifiers": {
            "sales_channel": "shopify_dtc",
            "tax_regime": "NA_PRE_TAX",
            "margin_basis": "TODO-confirm: 请财务 owner 确认折扣与佣金扣除范围",
        },
        "caliber_unit": "%",
        "formula_expr": "base_gross_margin_pct - proposed_discount_pct",
        "numerator": "net_contribution_margin",
        "denominator": "net_of_tax_revenue",
        "badge": "NA税前净毛利口径",
        "scope": {"channels": ["shopify_dtc", "tiktok_shop", "amazon_halo"]},
        "conflict_id": "CONFLICTS#C21",
        "conflict_keywords": ["ROAS", "TikTok"],
        "conflict_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:43",
    },
    "custom": {
        "title": "自定义轻量本体业务域",
        "entity": {
            "id": "entity:core_object",
            "label": "核心业务实体",
            "kind": "business_object",
            "key_fields": ["object_id"],
            "description": "领域核心业务对象主键",
        },
        "qualifiers": {
            "scope": "TODO-confirm: 请业务 owner 确认自定义限定词口径",
        },
        "caliber_unit": "count",
        "formula_expr": "COUNT(valid_events)",
        "numerator": "COUNT(valid_events)",
        "denominator": "1",
        "badge": "默认自定义口径",
        "scope": {"surfaces": ["mcp_tool"]},
        "conflict_id": "CONFLICTS#C1",
        "conflict_keywords": ["P0"],
        "conflict_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:23",
    },
}


class ScaffoldError(RuntimeError):
    """Raised on invalid scaffold inputs or existing target path."""


def scaffold_domain(domain_id: str, profile: str, out_dir: Path | str = "domains") -> Path:
    """Create <out_dir>/<domain_id>/domain.yaml that compiles & checks cleanly out of the box."""
    if not _SLUG_RE.match(domain_id):
        raise ScaffoldError(f"invalid domain_id '{domain_id}': must match {_SLUG_RE.pattern}")
    if profile not in _PROFILE_DEFAULTS:
        raise ScaffoldError(f"unsupported profile '{profile}': choose from {sorted(_PROFILE_DEFAULTS)}")

    target_dir = Path(out_dir).resolve() / domain_id
    target_yaml = target_dir / "domain.yaml"
    if target_yaml.exists():
        raise ScaffoldError(f"refusing to overwrite existing {target_yaml}")

    cfg = _PROFILE_DEFAULTS[profile]
    today = dt.date.today().isoformat()
    sample_binding = {
        "repo": "AD-Growth",
        "path": "ad_growth/parameter_schema.py",
        "locator_kind": "ast_dict_key",
        "locator_expr": "PARAMETER_SCHEMA[key=ceo_roas_green_min]",
        "binding_state": "planned_target",
        "note": "Scaffold placeholder binding; replace with target repo verified AST symbol.",
    }

    doc: dict[str, Any] = {
        "manifest": {
            "schema_version": "ontokit.domain/v1",
            "domain_id": domain_id,
            "title": f"{cfg['title']} ({domain_id})",
            "qualifier_profile": profile,
            "asof": today,
            "owners": ["domain-owner"],
            "target_repos": [
                {"repo": "AD-Growth", "verified_rev": "4029f0f", "notes": "Scaffold baseline target"},
                {"repo": "AD-Agent", "verified_rev": "b1a8a3a", "notes": "Scaffold baseline target"},
            ],
        },
        "entities_and_crosswalks": {
            "entities": [cfg["entity"]],
            "crosswalks": [
                {
                    "id": f"cw:{domain_id}_exact_key",
                    "entity_id": cfg["entity"]["id"],
                    "external_system": "PrimaryPlatform",
                    "granularity": "PrimaryObject",
                    "external_term": cfg["entity"]["key_fields"][0],
                    "internal_term": cfg["entity"]["key_fields"][0],
                    "match_precision": "exact",
                    "bindings": [sample_binding],
                },
                {
                    "id": f"cw:{domain_id}_narrow_alias",
                    "entity_id": cfg["entity"]["id"],
                    "external_system": "SecondaryPlatform",
                    "granularity": "ReportingSlice",
                    "external_term": f"{cfg['entity']['key_fields'][0]}_slice",
                    "internal_term": cfg["entity"]["key_fields"][0],
                    "match_precision": "narrow",
                    "difference_note": "外部报表字段粒度窄于内部统一主键，仅作子集映射",
                    "bindings": [sample_binding],
                },
            ],
        },
        "calibers": [
            {
                "id": f"caliber:{domain_id}_primary",
                "name": f"{domain_id} 主口径",
                "description": "脚手架起步主口径定义（含待确认限定词，默认 shadow_audit 不得越级 enforced）",
                "formula_expr": cfg["formula_expr"],
                "numerator": cfg["numerator"],
                "denominator": cfg["denominator"],
                "value_type": "float",
                "unit": cfg["caliber_unit"],
                "qualifiers": cfg["qualifiers"],
                "disambiguation_group": f"{domain_id}_primary_group",
                "qualifier_badge": cfg["badge"],
                "governance_state": "shadow_audit",
                "conflict_flags": [],
                "bindings": [sample_binding],
            }
        ],
        "policies": [
            {
                "id": f"policy:{domain_id}_fact_baseline",
                "name": f"{domain_id} 客观事实基准",
                "epistemic_kind": "fact",
                "governance_state": "shadow_audit",
                "rule_kind": "exact_lock",
                "value": "verified_contract_baseline",
                "unit": "enum",
                "applies_to_scope": cfg["scope"],
                "conflict_binding": {
                    "conflict_id": cfg["conflict_id"],
                    "expected_topic_keywords": cfg["conflict_keywords"],
                    "resolution_state": "resolved",
                    "upstream_raw_source_ref": cfg["conflict_ref"],
                },
                "conflict_flags": [],
                "bindings": [sample_binding],
            },
            {
                "id": f"policy:{domain_id}_supplied_guard",
                "name": f"{domain_id} 管理假设阈值（待确认）",
                "epistemic_kind": "supplied_policy",
                "governance_state": "shadow_audit",
                "rule_kind": "threshold_min",
                "value": "TODO-confirm: 请业务 owner 确认生产阈值，禁止脚手架杜撰数值",
                "unit": cfg["caliber_unit"],
                "applies_to_scope": cfg["scope"],
                "owner": "domain-owner",
                "review_cycle_days": 90,
                "conflict_flags": [],
                "bindings": [sample_binding],
            },
        ],
        "action_gates": [
            {
                "id": f"gate:{domain_id}_entry",
                "name": f"{domain_id} 消费面三态门禁",
                "surface_type": "mcp_tool",
                "target_identifier": f"{domain_id}_mcp_entrypoint",
                "min_rbac_role": "guest",
                "evaluated_policies": [
                    f"policy:{domain_id}_fact_baseline",
                    f"policy:{domain_id}_supplied_guard",
                ],
                "required_calibers": [f"caliber:{domain_id}_primary"],
                "verdict_contract": {
                    "allowed": {"condition": "all enforced policies pass and lock sha256 verified"},
                    "filtered": {
                        "condition": "hold_pending_signoff or pending-conflict items excluded",
                        "require_loss_report": True,
                    },
                    "violation": {
                        "condition": "unknown key/enum, lock tampered, or P0 policy breached",
                        "error_code": "ONTOLOGY_GATE_VIOLATION",
                    },
                    "fail_closed": True,
                },
                "bindings": [sample_binding],
            }
        ],
        "forbidden_bypasses": [
            {
                "id": f"bypass:{domain_id}_hardcoded_sentinel",
                "description": "禁止在业务代码中硬编码未经注册表纳管的临时魔法值",
                "repo": "AD-Growth",
                "file_glob": "ad_growth/**/*.py",
                "pattern_kind": "ast_literal",
                "pattern": "99999.5",
                "exclude_paths": ["tmp/", "tests/"],
                "max_allowed_occurrences": 0,
                "debt_status": "clean",
            }
        ],
    }

    target_dir.mkdir(parents=True, exist_ok=True)
    target_yaml.write_text(
        yaml.safe_dump(doc, sort_keys=False, allow_unicode=True),
        encoding="utf-8",
    )
    return target_yaml
