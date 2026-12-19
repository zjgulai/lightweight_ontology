"""Regression tests for independent_checker and ast_probes sealing all Wave 1 vulnerabilities."""
from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

import yaml

from ontokit.ast_probes import probe_ast_dict_key, probe_json_pointer
from ontokit.compiler import compile_domain
from ontokit.independent_checker import check_domain


def _create_sandbox_hub(root: Path) -> Path:
    hub = root / "sage_hub"
    # AD-Growth sandbox files
    ps_file = hub / "AD-Growth/ad_growth/parameter_schema.py"
    ps_file.parent.mkdir(parents=True, exist_ok=True)
    ps_file.write_text(
        '''PARAMETER_SCHEMA: list[dict] = [
    {
        "key": "ceo_roas_green_min",
        "default": 4.0,
        "unit": "x",
        "source": "momcozy-internal-metrics",
    },
    {
        "key": "amazon_stop_loss_roas_2d",
        "default": 1.0,
        "unit": "x",
        "source": "momcozy-internal-metrics",
    },
]
''',
        encoding="utf-8",
    )
    dh_file = hub / "AD-Growth/ad_growth/data_hub_store.py"
    dh_file.write_text(
        'DEFAULT_POLICY = {"daily_workspace_cap_usd": 5.00, "per_run_cap_usd": 0.50}\n',
        encoding="utf-8",
    )
    eng_file = hub / "AD-Growth/ad_growth/decision_engine.py"
    eng_file.write_text(
        "def generate_tickets(daily_budget_usd: float = 1500.0):\n    return daily_budget_usd\n",
        encoding="utf-8",
    )

    # AD-Agent sandbox files (including multi-line + trailing-comma rules.json!)
    conflicts_file = hub / "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md"
    conflicts_file.parent.mkdir(parents=True, exist_ok=True)
    conflicts_file.write_text(
        """# Conflicts
| # | 冲突点 | 口径 A | 口径 B | 性质判定 | 卡片现状 |
|---|---|---|---|---|---|
| C1 | **EQ（事件质量）P0 阈值** | EQ<4=P0 | EQ<6=P0 | 内部矛盾 | ✅ 已裁决 |
| C19 | **ROAS 健康阈值** | 内部 4.0 | 外部 2.2-4.5x | 口径差异 | ✅ 已裁决 |
| C24 | **目标 ROAS / TCPL 倒推公式** | A式 | B式 | 数学不一致 | ⏳ 待裁决 |
""",
        encoding="utf-8",
    )
    rules_file = hub / "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json"
    rules_file.parent.mkdir(parents=True, exist_ok=True)
    rules_file.write_text(
        """{
  "schema_version": "0.1.0",
  "rules": [
    {
      "id": "ad:rule:eq-primary",
      "type": "ad:ThresholdRule",
      "statement": "EQ<4=P0 停止诊断",
      "status": "pending_business",
    },
  ],
}
""",
        encoding="utf-8",
    )
    return hub


def _valid_sandbox_domain() -> dict:
    return {
        "manifest": {
            "schema_version": "ontokit.domain/v1",
            "domain_id": "ad_sandbox",
            "title": "Sandbox Ad Domain",
            "qualifier_profile": "ad_performance_attribution",
            "asof": "2026-12-19",
            "owners": ["growth-owner"],
            "target_repos": [
                {"repo": "AD-Growth", "verified_rev": "4029f0f"},
                {"repo": "AD-Agent", "verified_rev": "b1a8a3a"},
            ],
        },
        "entities_and_crosswalks": {
            "entities": [
                {
                    "id": "entity:campaign",
                    "label": "Campaign",
                    "kind": "ad_object",
                    "key_fields": ["campaign_name"],
                    "description": "Campaign canonical entity",
                }
            ],
            "crosswalks": [
                {
                    "id": "cw:cap_usd",
                    "entity_id": "entity:campaign",
                    "external_system": "DataHub",
                    "granularity": "Workspace",
                    "external_term": "daily_workspace_cap_usd",
                    "internal_term": "daily_workspace_cap_usd",
                    "match_precision": "exact",
                    "bindings": [
                        {
                            "repo": "AD-Growth",
                            "path": "ad_growth/data_hub_store.py",
                            "locator_kind": "ast_dict_key",
                            "locator_expr": 'DEFAULT_POLICY["daily_workspace_cap_usd"]',
                            "pinned_line": 1,
                            "binding_state": "verified_present",
                        }
                    ],
                }
            ],
        },
        "calibers": [
            {
                "id": "caliber:ceo_roas",
                "name": "CEO ROAS",
                "description": "Aggregate ROAS",
                "formula_expr": "SUM(sales_amount)/SUM(ABS(total_ad_cost))",
                "numerator": "SUM(sales_amount)",
                "denominator": "SUM(ABS(total_ad_cost))",
                "value_type": "float",
                "unit": "x",
                "qualifiers": {
                    "currency": "RMB",
                    "cost_scope": "media_plus_gtm",
                    "tax_included": "pre_tax",
                    "attribution_window": "7d1d",
                },
                "disambiguation_group": "roas_group",
                "qualifier_badge": "RMB全口径",
                "governance_state": "enforced",
                "conflict_flags": [],
                "bindings": [
                    {
                        "repo": "AD-Growth",
                        "path": "ad_growth/parameter_schema.py",
                        "locator_kind": "ast_dict_key",
                        "locator_expr": "PARAMETER_SCHEMA[key=ceo_roas_green_min]",
                        "pinned_line": 3,
                        "binding_state": "verified_present",
                    }
                ],
            }
        ],
        "policies": [
            {
                "id": "policy:ceo_roas_green",
                "name": "CEO ROAS Green",
                "epistemic_kind": "supplied_policy",
                "governance_state": "enforced",
                "rule_kind": "threshold_min",
                "value": 4.0,
                "unit": "x",
                "applies_to_scope": {"channels": ["shopify_dtc"]},
                "owner": "growth-owner",
                "review_cycle_days": 90,
                "conflict_binding": {
                    "conflict_id": "CONFLICTS#C19",
                    "expected_topic_keywords": ["ROAS", "健康阈值"],
                    "resolution_state": "resolved",
                    "upstream_raw_source_ref": "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:5",
                },
                "conflict_flags": [],
                "bindings": [
                    {
                        "repo": "AD-Growth",
                        "path": "ad_growth/parameter_schema.py",
                        "locator_kind": "ast_dict_key",
                        "locator_expr": "PARAMETER_SCHEMA[key=ceo_roas_green_min]",
                        "pinned_line": 3,
                        "binding_state": "verified_present",
                    }
                ],
            },
            {
                "id": "policy:eq_rule_ref",
                "name": "EQ Rule Pointer",
                "epistemic_kind": "fact",
                "governance_state": "shadow_audit",
                "rule_kind": "exact_lock",
                "value": "EQ<4",
                "unit": "score",
                "applies_to_scope": {"markets": ["NA"]},
                "conflict_binding": {
                    "conflict_id": "ad:rule:eq-primary",
                    "expected_topic_keywords": ["EQ<4", "停止诊断"],
                    "resolution_state": "resolved",
                    "upstream_raw_source_ref": "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json",
                },
                "conflict_flags": [],
                "bindings": [
                    {
                        "repo": "AD-Agent",
                        "path": "docs/knowledge/ad-agent-qa/graph/schema/rules.json",
                        "locator_kind": "json_pointer",
                        "locator_expr": "/rules[id=ad:rule:eq-primary]/id",
                        "binding_state": "verified_present",
                    }
                ],
            },
        ],
        "action_gates": [
            {
                "id": "gate:decision_engine",
                "name": "Decision Engine Gate",
                "surface_type": "patrol_cli",
                "target_identifier": "generate_tickets",
                "min_rbac_role": "operator",
                "evaluated_policies": ["policy:ceo_roas_green", "policy:eq_rule_ref"],
                "required_calibers": ["caliber:ceo_roas"],
                "verdict_contract": {
                    "allowed": {"condition": "roas >= 4.0"},
                    "filtered": {"condition": "hold cards hidden", "require_loss_report": True},
                    "violation": {"condition": "eq < 4.0", "error_code": "P0_HALT_FROZEN"},
                    "fail_closed": True,
                },
                "bindings": [
                    {
                        "repo": "AD-Growth",
                        "path": "ad_growth/decision_engine.py",
                        "locator_kind": "ast_func",
                        "locator_expr": "generate_tickets",
                        "pinned_line": 1,
                        "binding_state": "verified_present",
                    }
                ],
            }
        ],
        "forbidden_bypasses": [
            {
                "id": "bypass:budget_1500",
                "description": "Track 1500.0 hardcoded budget debt",
                "repo": "AD-Growth",
                "file_glob": "ad_growth/**/*.py",
                "pattern_kind": "ast_literal",
                "pattern": "1500.0",
                "exclude_paths": ["tests/"],
                "max_allowed_occurrences": 1,
                "debt_status": "tracked_debt",
            }
        ],
    }


class TestIndependentCheckerAndProbes(unittest.TestCase):
    def test_clean_sandbox_passes_and_probes_work(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            hub = _create_sandbox_hub(root)
            dom_dir = root / "domain"
            dom_dir.mkdir()
            (dom_dir / "domain.yaml").write_text(
                yaml.safe_dump(_valid_sandbox_domain(), sort_keys=False, allow_unicode=True),
                encoding="utf-8",
            )
            compile_domain(dom_dir)

            # Direct probe tests: list-of-dicts + trailing-comma multiline JSON
            ps_res = probe_ast_dict_key(
                hub / "AD-Growth/ad_growth/parameter_schema.py",
                "PARAMETER_SCHEMA[key=ceo_roas_green_min]",
            )
            self.assertTrue(ps_res.found)
            self.assertEqual(ps_res.value["default"], 4.0)

            jp_res = probe_json_pointer(
                hub / "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json",
                "/rules[id=ad:rule:eq-primary]/id",
            )
            self.assertTrue(jp_res.found)
            self.assertEqual(jp_res.value, "ad:rule:eq-primary")

            rep = check_domain(dom_dir, sage_hub=hub, strict=True)
            self.assertEqual(rep.exit_code, 0, rep.format_lines())

    def test_bool_cannot_masquerade_as_numeric_threshold(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            hub = _create_sandbox_hub(root)
            dom_dir = root / "domain"
            dom_dir.mkdir()
            doc = _valid_sandbox_domain()
            # Point policy to amazon_stop_loss_roas_2d (default 1.0) but supply boolean True!
            doc["policies"][0]["value"] = True
            doc["policies"][0]["bindings"][0]["locator_expr"] = "PARAMETER_SCHEMA[key=amazon_stop_loss_roas_2d]"
            (dom_dir / "domain.yaml").write_text(yaml.safe_dump(doc, sort_keys=False), encoding="utf-8")

            rep = check_domain(dom_dir, sage_hub=hub, require_dist=False)
            self.assertEqual(rep.exit_code, 1)
            codes = {e.code for e in rep.errors}
            self.assertIn("BOOL_THRESHOLD_FORBIDDEN", codes)
            self.assertIn("BOOL_VALUE_MISMATCH", codes)

    def test_conflict_topic_mismatch_and_pending_state_caught(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            hub = _create_sandbox_hub(root)
            dom_dir = root / "domain"
            dom_dir.mkdir()
            doc = _valid_sandbox_domain()
            # Point ROAS policy to C1 (EQ!) with ROAS keywords -> MUST FAIL topic check!
            doc["policies"][0]["conflict_binding"]["conflict_id"] = "CONFLICTS#C1"
            (dom_dir / "domain.yaml").write_text(yaml.safe_dump(doc, sort_keys=False), encoding="utf-8")
            rep1 = check_domain(dom_dir, sage_hub=hub, require_dist=False)
            self.assertEqual(rep1.exit_code, 1)
            self.assertIn("CONFLICT_TOPIC_MISMATCH", {e.code for e in rep1.errors})

            # Point to C24 (⏳ 待裁决) while falsely claiming resolution_state="resolved"
            doc2 = _valid_sandbox_domain()
            doc2["policies"][0]["conflict_binding"]["conflict_id"] = "CONFLICTS#C24"
            doc2["policies"][0]["conflict_binding"]["expected_topic_keywords"] = ["TCPL"]
            (dom_dir / "domain.yaml").write_text(yaml.safe_dump(doc2, sort_keys=False), encoding="utf-8")
            rep2 = check_domain(dom_dir, sage_hub=hub, require_dist=False)
            self.assertEqual(rep2.exit_code, 1)
            self.assertIn("CONFLICT_PENDING_STATE_MISMATCH", {e.code for e in rep2.errors})

    def test_todo_promotion_and_bypass_ratchet_and_exit2_precondition(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            hub = _create_sandbox_hub(root)
            dom_dir = root / "domain"
            dom_dir.mkdir()

            # 1. TODO-confirm illegally promoted to enforced
            doc_todo = _valid_sandbox_domain()
            doc_todo["calibers"][0]["qualifiers"]["tax_included"] = "TODO-confirm: 未确认含税"
            doc_todo["calibers"][0]["governance_state"] = "enforced"
            (dom_dir / "domain.yaml").write_text(yaml.safe_dump(doc_todo, sort_keys=False), encoding="utf-8")
            rep_todo = check_domain(dom_dir, sage_hub=None, require_dist=False)
            self.assertEqual(rep_todo.exit_code, 1)
            self.assertIn("ILLEGAL_TODO_PROMOTION", {e.code for e in rep_todo.errors})

            # 2. Bypass ratchet breach when second 1500.0 is injected
            doc_clean = _valid_sandbox_domain()
            (dom_dir / "domain.yaml").write_text(yaml.safe_dump(doc_clean, sort_keys=False), encoding="utf-8")
            extra_py = hub / "AD-Growth/ad_growth/extra_bypass.py"
            extra_py.write_text("X = 1500.0\n", encoding="utf-8")
            rep_bp = check_domain(dom_dir, sage_hub=hub, require_dist=False)
            self.assertEqual(rep_bp.exit_code, 1)
            self.assertIn("BYPASS_RATCHET_BREACH", {e.code for e in rep_bp.errors})

            # 3. Missing --sage-hub directory returns exact exit 2 (PRECONDITION_UNMET)
            rep_exit2 = check_domain(dom_dir, sage_hub=root / "does_not_exist", require_dist=False)
            self.assertEqual(rep_exit2.exit_code, 2)
            self.assertEqual(rep_exit2.status, "PRECONDITION_UNMET")


if __name__ == "__main__":
    unittest.main()
