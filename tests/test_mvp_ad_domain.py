"""End-to-end Wave 4 tests for MVP domain `domains/ad_performance_attribution` and read-only shadow replay."""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import unittest
from pathlib import Path

from ontokit.blast_radius import analyze_blast_radius
from ontokit.compiler import compile_domain
from ontokit.independent_checker import check_domain
from ontokit.loss_report import compute_loss_report
from ontokit.mutate_runner import run_mutation_suite

REPO_ROOT = Path(__file__).resolve().parents[1]
DOMAIN_DIR = REPO_ROOT / "domains" / "ad_performance_attribution"
DIST_DIR = DOMAIN_DIR / "dist"
INTEGRATION_DIR = DOMAIN_DIR / "integration"
DEFAULT_SAGE_HUB = Path(os.environ.get("SAGE_HUB", str(REPO_ROOT.parent))).resolve()


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestMvpAdPerformanceDomain(unittest.TestCase):
    def test_domain_compiles_deterministically_and_passes_offline_checks(self) -> None:
        # Verify dist/ is up-to-date and deterministic without rewriting files
        res = compile_domain(DOMAIN_DIR, check_diff=True)
        self.assertEqual(res.domain_id, "ad_performance_attribution")
        self.assertGreaterEqual(len(res.todo_confirm_blockers), 20)

        chk = check_domain(DOMAIN_DIR, sage_hub=None, strict=True, require_dist=True)
        self.assertEqual(chk.exit_code, 0, chk.format_lines())
        self.assertEqual(chk.errors, [])

        # Offline mutation suite also catches 6/6 operators
        mut = run_mutation_suite(DOMAIN_DIR, sage_hub=None)
        self.assertEqual(mut.exit_code, 0, mut.format_lines())
        self.assertTrue(all(r.caught for r in mut.results))

    def test_locked_contracts_handshake_and_domain_invariants(self) -> None:
        contracts_mod = _load_module("mvp_contracts", DIST_DIR / "contracts.py")
        lock = contracts_mod.load_locked_ontology(DIST_DIR / "ontology.lock.json")

        # Entities >= 7, Crosswalks >= 20, Calibers >= 24, Policies >= 10, ActionGates >= 4, Bypasses == 5
        entities = lock["entities_and_crosswalks"]["entities"]
        crosswalks = lock["entities_and_crosswalks"]["crosswalks"]
        calibers = lock["calibers"]
        policies = lock["policies"]
        gates = lock["action_gates"]
        bypasses = lock["forbidden_bypasses"]

        for required_ent in (
            "SKU",
            "AdCampaign",
            "AdSet",
            "AdCreative",
            "AttributionOrder",
            "KnowledgeCard",
            "ConflictRecord",
        ):
            self.assertIn(required_ent, entities)
        self.assertGreaterEqual(len(crosswalks), 20)
        self.assertGreaterEqual(len(calibers), 24)
        self.assertGreaterEqual(len(policies), 10)
        self.assertGreaterEqual(len(gates), 4)
        self.assertEqual(len(bypasses), 5)

        # Dual-caliber disambiguation groups exist with mandatory badges
        roas_group = [c for c in calibers.values() if c.get("disambiguation_group") == "roas_reporting_caliber_group"]
        tcpl_group = [c for c in calibers.values() if c.get("disambiguation_group") == "tcpl_calculation_group"]
        self.assertGreaterEqual(len(roas_group), 3)
        self.assertGreaterEqual(len(tcpl_group), 3)
        for item in roas_group + tcpl_group:
            self.assertTrue(item.get("qualifier_badge"))

        # MCP resources automatically exclude hold_pending_signoff items
        mcp_res = json.loads((DIST_DIR / "mcp_resources.json").read_text(encoding="utf-8"))
        self.assertIn("sgcs_offsite_roas_unverified", mcp_res["ontology://ad_performance_attribution/calibers"]["excluded_hold_ids"])
        self.assertIn("policy_tcpl_c24_formula_signoff", mcp_res["ontology://ad_performance_attribution/policies"]["excluded_hold_ids"])

        # Unknown SKU fail-closed receipt uses entailed_from_facts + VIOLATION
        rec_violation = contracts_mod.build_provenance_receipt(
            applied_caliber_ids=["tcpl_anchor_usd"],
            evaluated_policy_ids=["policy_unknown_sku_fail_closed"],
            gate_verdict="VIOLATION",
            lock=lock,
            error_code="VIOLATION_UNKNOWN_SKU_OR_UNSIGNED_TCPL",
        )
        self.assertEqual(rec_violation["epistemic_verdict"], "entailed_from_facts")
        self.assertEqual(rec_violation["gate_verdict"], "VIOLATION")

    def test_blast_radius_and_projection_loss_preserve_entailment(self) -> None:
        for item_id in ("ceo_roas_green_min", "tcpl_anchor_usd", "policy_kb_hold_card_isolation"):
            br = analyze_blast_radius(DOMAIN_DIR, item_id)
            self.assertEqual(br["risk_level"], "CRITICAL")
            self.assertGreaterEqual(len(br["affected_action_gates"]), 1)

        for proj in ("guest_public", "bot_prompt", "mcp_compact"):
            lr = compute_loss_report(DOMAIN_DIR, proj)
            self.assertTrue(lr["entailment_preserved"], lr["entailment_violations"])
            if proj in {"guest_public", "bot_prompt"}:
                held_ids = {h["item_id"] for h in lr["held_items"]}
                self.assertIn("sgcs_offsite_roas_unverified", held_ids)
                self.assertIn("policy_tcpl_c24_formula_signoff", held_ids)

    def test_cross_repo_shadow_replay_and_wiring_patches_when_sibling_repos_exist(self) -> None:
        if os.environ.get("ONTOKIT_OFFLINE_ONLY") == "1":
            self.skipTest("ONTOKIT_OFFLINE_ONLY=1 forces pure single-repo offline test mode")
        ad_growth = DEFAULT_SAGE_HUB / "AD-Growth"
        ad_agent = DEFAULT_SAGE_HUB / "AD-Agent"
        if not (ad_growth.is_dir() and ad_agent.is_dir()):
            self.skipTest("Sibling repos AD-Growth / AD-Agent not present under configured SAGE_HUB")

        # 1. Strict cross-repo AST/conflict/bypass check passes with 0 errors and 0 warnings
        chk = check_domain(DOMAIN_DIR, sage_hub=DEFAULT_SAGE_HUB, strict=True, require_dist=True)
        self.assertEqual(chk.exit_code, 0, chk.format_lines())
        self.assertEqual(chk.errors, [])
        self.assertEqual(chk.warnings, [])

        # 2. Read-only shadow replay proves all 3 production governance cases
        replay_mod = _load_module("mvp_shadow_replay", INTEGRATION_DIR / "shadow_replay.py")
        report = replay_mod.run_shadow_replay(DEFAULT_SAGE_HUB)
        self.assertEqual(report["status"], "PASS")

        ca = report["case_a_feishu_bot_hold_isolation"]
        self.assertEqual(ca["total_cards_scanned"], 115)
        self.assertEqual(ca["legacy_bot_indexed_cards"], 115)
        self.assertEqual(ca["gated_bot_retained_cards"], 88)
        self.assertEqual(ca["gated_filtered_hold_cards"], 27)
        self.assertEqual(ca["_provenance"]["gate_verdict"], "FILTERED")
        self.assertEqual(ca["_provenance"]["epistemic_verdict"], "entailed_under_supplied_policy")

        cb = report["case_b_tcpl_dual_formula_guard"]
        self.assertEqual(cb["formula_a_economics_tcpl_usd"], 67.50)
        self.assertEqual(cb["formula_b_constitution_step1_tcpl_usd"], 103.50)
        self.assertAlmostEqual(cb["delta_pct"], 53.33, places=2)
        self.assertTrue(cb["in_todo_confirm_blockers"])
        self.assertTrue(cb["enforced_single_truth_blocked"])

        cc = report["case_c_unknown_sku_fail_closed"]
        self.assertEqual(cc["input_sku"], "UNKNOWN_SKU_X99")
        self.assertEqual(cc["gated_verdict"], "VIOLATION")
        self.assertEqual(cc["error_code"], "VIOLATION_UNKNOWN_SKU_OR_UNSIGNED_TCPL")

        # 3. Dual-mode verification: verify embedded tri-repo lockfile SHA-256 parity when hot-wired,
        #    or read-only `git apply --check` when sibling repo is on unwired baseline.
        dist_lock_bytes = (DIST_DIR / "ontology.lock.json").read_bytes()
        dist_contracts_bytes = (DIST_DIR / "contracts.py").read_bytes()
        canonical_sha = json.loads(dist_lock_bytes.decode("utf-8"))["bundle_sha256"]
        for repo_dir, embedded_rel, diff_name in (
            (ad_growth, Path("ad_growth/ontokit_ad_attribution"), "ad_growth_wiring.diff"),
            (ad_agent, Path("src/ontokit_ad_attribution"), "ad_agent_wiring.diff"),
        ):
            emb_lock = repo_dir / embedded_rel / "ontology.lock.json"
            emb_contracts = repo_dir / embedded_rel / "contracts.py"
            if emb_lock.is_file():
                self.assertEqual(emb_lock.read_bytes(), dist_lock_bytes)
                self.assertEqual(json.loads(emb_lock.read_text(encoding="utf-8"))["bundle_sha256"], canonical_sha)
                self.assertEqual(emb_contracts.read_bytes(), dist_contracts_bytes)
            else:
                proc = subprocess.run(
                    ["git", "-C", str(repo_dir), "apply", "--check", str(INTEGRATION_DIR / diff_name)],
                    capture_output=True,
                    text=True,
                    check=False,
                )
                self.assertEqual(proc.returncode, 0, f"{diff_name} failed git apply --check: {proc.stderr}")


if __name__ == "__main__":
    unittest.main()
