"""Cross-border multi-domain compilation, runtime contract handshake, projection, and federation tests."""
from __future__ import annotations

import copy
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import ModuleType

import yaml

from ontokit.compiler import compile_domain
from ontokit.independent_checker import check_domain
from ontokit.loss_report import VALID_PROJECTIONS, compute_loss_report
from ontokit.mutate_runner import run_mutation_suite
from ontokit.portfolio import check_portfolio

REPO_ROOT = Path(__file__).resolve().parents[1]
DOMAINS_ROOT = REPO_ROOT / "domains"
BIN_ONTOKIT = REPO_ROOT / "bin" / "ontokit"
ADJACENT_SAGE_HUB = Path(os.environ.get("SAGE_HUB", str(REPO_ROOT.parent))).resolve()

EXPECTED_FOUR_DOMAINS = (
    "ad_performance_attribution",
    "affiliate_brand_guard",
    "compliance_sku_qualification",
    "omnichannel_margin_inventory",
)


def _has_live_sibling_repos() -> bool:
    if os.environ.get("ONTOKIT_OFFLINE_ONLY") == "1":
        return False
    return (ADJACENT_SAGE_HUB / "AD-Growth").is_dir() and (ADJACENT_SAGE_HUB / "AD-Agent").is_dir()


def _load_contracts_module(domain_id: str, contracts_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(f"ontokit_dist_contracts_{domain_id}", contracts_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestCrossBorderDomainsAndPortfolio(unittest.TestCase):
    def test_all_four_domains_deterministic_compile_and_offline_strict_check(self) -> None:
        discovered = tuple(
            sorted(p.name for p in DOMAINS_ROOT.iterdir() if p.is_dir() and (p / "domain.yaml").is_file())
        )
        self.assertEqual(discovered, EXPECTED_FOUR_DOMAINS)

        for domain_id in EXPECTED_FOUR_DOMAINS:
            domain_dir = DOMAINS_ROOT / domain_id
            res = compile_domain(domain_dir, check_diff=True)
            self.assertEqual(res.domain_id, domain_id)
            self.assertEqual(len(res.bundle_sha256), 64)

            chk = check_domain(domain_dir, sage_hub=None, strict=True)
            self.assertEqual(chk.exit_code, 0, f"{domain_id} offline check failed: {chk.format_lines()}")
            self.assertEqual(len(chk.errors), 0)
            self.assertEqual(len(chk.warnings), 0)

            mut = run_mutation_suite(domain_dir, sage_hub=None)
            self.assertEqual(mut.exit_code, 0, f"{domain_id} offline mutate-test failed: {mut.format_lines()}")
            self.assertEqual(len(mut.results), 6)
            self.assertTrue(all(r.caught for r in mut.results))
            forbidden_prefix = "/" + "Users" + "/"
            for line in mut.format_lines():
                self.assertNotIn(forbidden_prefix, line)

    def test_all_four_domains_stdlib_contracts_handshake_and_provenance(self) -> None:
        for domain_id in EXPECTED_FOUR_DOMAINS:
            dist_dir = DOMAINS_ROOT / domain_id / "dist"
            mod = _load_contracts_module(domain_id, dist_dir / "contracts.py")
            lock = mod.load_locked_ontology(dist_dir / "ontology.lock.json")
            self.assertEqual(lock["domain_id"], domain_id)
            self.assertEqual(lock["bundle_sha256"], mod.EXPECTED_BUNDLE_SHA256)

            cal_ids = sorted(lock["calibers"].keys())
            fact_pids = sorted(pid for pid, p in lock["policies"].items() if p["epistemic_kind"] == "fact")
            sup_pids = sorted(pid for pid, p in lock["policies"].items() if p["epistemic_kind"] == "supplied_policy")
            self.assertGreaterEqual(len(cal_ids), 1)
            self.assertGreaterEqual(len(fact_pids), 1)
            self.assertGreaterEqual(len(sup_pids), 1)

            fact_receipt = mod.build_provenance_receipt(
                applied_caliber_ids=[cal_ids[0]],
                evaluated_policy_ids=[fact_pids[0]],
                gate_verdict="ALLOWED",
                lock=lock,
            )
            self.assertEqual(fact_receipt["domain_id"], domain_id)
            self.assertEqual(fact_receipt["bundle_sha256"], lock["bundle_sha256"])
            self.assertEqual(fact_receipt["epistemic_verdict"], "entailed_from_facts")

            sup_receipt = mod.build_provenance_receipt(
                applied_caliber_ids=[cal_ids[0]],
                evaluated_policy_ids=[fact_pids[0], sup_pids[0]],
                gate_verdict="FILTERED",
                filtered_items=[{"item_id": sup_pids[0], "reason": "shadow_or_reroute"}],
                lock=lock,
            )
            self.assertEqual(sup_receipt["epistemic_verdict"], "entailed_under_supplied_policy")
            self.assertEqual(sup_receipt["gate_verdict"], "FILTERED")

            # Tampered lockfile must fail-closed with deterministic error_code
            with tempfile.TemporaryDirectory() as tmp:
                bad_lock = Path(tmp) / "tampered.lock.json"
                tampered_obj = copy.deepcopy(lock)
                tampered_obj["policies"][fact_pids[0]]["unit"] = "__CORRUPTED__"
                bad_lock.write_text(json.dumps(tampered_obj), encoding="utf-8")
                with self.assertRaises(mod.OntologyContractError) as ctx:
                    mod.load_locked_ontology(bad_lock)
                self.assertEqual(ctx.exception.error_code, "ONTOLOGY_LOCK_TAMPERED")

    def test_all_four_domains_preserve_projection_entailment(self) -> None:
        for domain_id in EXPECTED_FOUR_DOMAINS:
            domain_dir = DOMAINS_ROOT / domain_id
            for proj in VALID_PROJECTIONS:
                rep = compute_loss_report(domain_dir, proj)
                self.assertTrue(
                    rep["entailment_preserved"],
                    f"{domain_id} lost entailment under {proj}: {rep['entailment_violations']}",
                )

    def test_portfolio_federation_zero_uri_conflict_and_entity_key_mismatch_interception(self) -> None:
        offline_rep = check_portfolio(DOMAINS_ROOT, sage_hub=None, strict=True)
        self.assertEqual(offline_rep.exit_code, 0, offline_rep.format_lines())
        self.assertEqual(len(offline_rep.domain_rows), 4)
        self.assertIn("SKU", offline_rep.shared_entities)
        self.assertEqual(len(offline_rep.shared_entities["SKU"]), 4)

        all_uris = [u for row in offline_rep.domain_rows for u in row.mcp_uris]
        self.assertEqual(len(all_uris), 16)
        self.assertEqual(len(set(all_uris)), 16)

        # Mutate shared entity SKU primary key in one domain inside a temp copy -> FEDERATION_ENTITY_KEY_MISMATCH
        with tempfile.TemporaryDirectory() as tmp:
            tmp_domains = Path(tmp) / "domains"
            tmp_domains.mkdir(parents=True, exist_ok=True)
            for dom in ("ad_performance_attribution", "omnichannel_margin_inventory"):
                shutil.copytree(DOMAINS_ROOT / dom, tmp_domains / dom)

            mut_dir = tmp_domains / "omnichannel_margin_inventory"
            raw = yaml.safe_load((mut_dir / "domain.yaml").read_text(encoding="utf-8"))
            for ent in raw["entities_and_crosswalks"]["entities"]:
                if ent["id"] == "SKU":
                    ent["key_fields"] = ["asin_override", "sku_code"]
            (mut_dir / "domain.yaml").write_text(
                yaml.safe_dump(raw, sort_keys=False, allow_unicode=True),
                encoding="utf-8",
            )
            compile_domain(mut_dir)

            mismatch_rep = check_portfolio(tmp_domains, sage_hub=None, strict=True)
            self.assertEqual(mismatch_rep.exit_code, 1)
            fed_codes = {e.code for e in mismatch_rep.federation_errors}
            self.assertIn("FEDERATION_ENTITY_KEY_MISMATCH", fed_codes)

            # Verify CLI exit code propagation (exit 1 on mismatch, exit 2 on missing sage_hub)
            proc_mismatch = subprocess.run(
                [sys.executable, "-I", str(BIN_ONTOKIT), "portfolio", str(tmp_domains), "--strict"],
                cwd=str(REPO_ROOT),
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc_mismatch.returncode, 1, proc_mismatch.stdout + proc_mismatch.stderr)
            self.assertIn("FEDERATION_ENTITY_KEY_MISMATCH", proc_mismatch.stdout)

            proc_missing_hub = subprocess.run(
                [
                    sys.executable,
                    "-I",
                    str(BIN_ONTOKIT),
                    "portfolio",
                    str(tmp_domains),
                    "--sage-hub",
                    str(Path(tmp) / "nonexistent_hub"),
                ],
                cwd=str(REPO_ROOT),
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc_missing_hub.returncode, 2)

    def test_portfolio_mcp_uri_conflict_interception(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_domains = Path(tmp) / "domains"
            tmp_domains.mkdir(parents=True, exist_ok=True)
            for dom in ("compliance_sku_qualification", "affiliate_brand_guard"):
                shutil.copytree(DOMAINS_ROOT / dom, tmp_domains / dom)

            # Inject a colliding ontology:// URI in mcp_resources.json (and check portfolio catches it)
            mcp_file = tmp_domains / "affiliate_brand_guard" / "dist" / "mcp_resources.json"
            mcp_data = json.loads(mcp_file.read_text(encoding="utf-8"))
            colliding_uri = "ontology://compliance_sku_qualification/calibers"
            sample_payload = next(iter(mcp_data.values()))
            mcp_data[colliding_uri] = {**sample_payload, "uri": colliding_uri}
            mcp_file.write_text(json.dumps(mcp_data, indent=2), encoding="utf-8")

            rep = check_portfolio(tmp_domains, sage_hub=None, strict=False)
            self.assertEqual(rep.exit_code, 1)
            fed_codes = {e.code for e in rep.federation_errors}
            self.assertIn("FEDERATION_MCP_URI_CONFLICT", fed_codes)

    @unittest.skipUnless(_has_live_sibling_repos(), "Adjacent AD-Growth and AD-Agent repos not mounted")
    def test_live_cross_repo_strict_portfolio_and_calibrated_m6_precision(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            matrix_out = Path(tmp) / "PORTFOLIO_MATRIX.md"
            rep = check_portfolio(DOMAINS_ROOT, sage_hub=ADJACENT_SAGE_HUB, strict=True, out_path=matrix_out)
            self.assertEqual(rep.exit_code, 0, rep.format_lines())
            self.assertTrue(matrix_out.is_file())
            matrix_txt = matrix_out.read_text(encoding="utf-8")
            self.assertIn("PORTFOLIO TOTAL (4 Domains)", matrix_txt)
            self.assertIn("`SKU`", matrix_txt)
            self.assertIn("`ALIGNED`", matrix_txt)

        mvp_mut = run_mutation_suite(DOMAINS_ROOT / "ad_performance_attribution", sage_hub=ADJACENT_SAGE_HUB)
        self.assertEqual(mvp_mut.exit_code, 0, mvp_mut.format_lines())
        m6_res = next(r for r in mvp_mut.results if r.operator_id == "M6_BYPASS_RATCHET_BREACH")
        self.assertTrue(m6_res.caught)
        self.assertIn("actual=20 > max_allowed=19", m6_res.detail)


if __name__ == "__main__":
    unittest.main()
