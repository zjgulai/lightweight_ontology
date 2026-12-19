"""Tests for scaffold -> compile determinism and pure-stdlib contracts.py fail-closed runtime."""
from __future__ import annotations

import ast
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

from ontokit.compiler import CompileError, compile_domain
from ontokit.scaffolder import scaffold_domain


def _load_module_from_path(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestCompileAndContracts(unittest.TestCase):
    def test_all_four_profiles_scaffold_and_compile_deterministically(self) -> None:
        profiles = (
            "ad_performance_attribution",
            "compliance_sku_qualification",
            "affiliate_brand_guard",
            "omnichannel_margin_inventory",
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            for idx, profile in enumerate(profiles):
                dom_id = f"smoke_profile_{idx}"
                scaffold_domain(dom_id, profile, out_dir=tmp_path)
                dom_dir = tmp_path / dom_id
                res1 = compile_domain(dom_dir)
                snap1 = {p.name: p.read_text(encoding="utf-8") for p in res1.written_files}
                res2 = compile_domain(dom_dir)
                snap2 = {p.name: p.read_text(encoding="utf-8") for p in res2.written_files}
                self.assertEqual(res1.bundle_sha256, res2.bundle_sha256)
                self.assertEqual(snap1, snap2)
                self.assertEqual(
                    set(snap1.keys()),
                    {"ontology.lock.json", "contracts.py", "mcp_resources.json", "DICTIONARY.md"},
                )
                # --check-diff succeeds on clean dist
                compile_domain(dom_dir, check_diff=True)

    def test_generated_contracts_py_is_pure_stdlib_and_fail_closed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            scaffold_domain("demo_rt", "ad_performance_attribution", out_dir=tmp_path)
            dom_dir = tmp_path / "demo_rt"
            compile_domain(dom_dir)
            contracts_path = dom_dir / "dist" / "contracts.py"
            lock_path = dom_dir / "dist" / "ontology.lock.json"

            # Verify contracts.py imports ONLY Python stdlib
            tree = ast.parse(contracts_path.read_text(encoding="utf-8"))
            imported: set[str] = set()
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for a in node.names:
                        imported.add(a.name.split(".")[0])
                elif isinstance(node, ast.ImportFrom) and node.module:
                    imported.add(node.module.split(".")[0])
            non_stdlib = imported - set(sys.stdlib_module_names)
            self.assertEqual(non_stdlib, set(), f"contracts.py must be pure stdlib, found {non_stdlib}")

            mod = _load_module_from_path("demo_rt_contracts", contracts_path)
            lock = mod.load_locked_ontology()
            self.assertEqual(lock["domain_id"], "demo_rt")

            # Unknown ID raises OntologyContractError (fail-closed)
            with self.assertRaises(mod.OntologyContractError) as ctx:
                mod.get_policy(lock, "policy:nonexistent")
            self.assertEqual(ctx.exception.error_code, "UNKNOWN_POLICY_ID")

            # Provenance receipt: pure fact vs supplied_policy
            rec_fact = mod.build_provenance_receipt(
                ["caliber:demo_rt_primary"],
                ["policy:demo_rt_fact_baseline"],
                "ALLOWED",
                lock=lock,
            )
            self.assertEqual(rec_fact["epistemic_verdict"], "entailed_from_facts")
            self.assertEqual(rec_fact["gate_verdict"], "ALLOWED")
            self.assertEqual(rec_fact["bundle_sha256"], lock["bundle_sha256"])

            rec_policy = mod.build_provenance_receipt(
                ["caliber:demo_rt_primary"],
                ["policy:demo_rt_fact_baseline", "policy:demo_rt_supplied_guard"],
                "FILTERED",
                filtered_items=[{"id": "card:hold_1", "reason": "hold_pending_signoff"}],
                lock=lock,
            )
            self.assertEqual(rec_policy["epistemic_verdict"], "entailed_under_supplied_policy")
            self.assertEqual(rec_policy["gate_verdict"], "FILTERED")
            self.assertEqual(len(rec_policy["filtered_items"]), 1)

            # Tamper 1 byte in ontology.lock.json -> immediate fail-closed error
            raw_txt = lock_path.read_text(encoding="utf-8")
            tampered = raw_txt.replace("verified_contract_baseline", "verified_contract_baselinX", 1)
            self.assertNotEqual(raw_txt, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            with self.assertRaises(mod.OntologyContractError) as tam_ctx:
                mod.load_locked_ontology()
            self.assertEqual(tam_ctx.exception.error_code, "ONTOLOGY_LOCK_TAMPERED")

            # compile --check-diff also catches tamper
            with self.assertRaises(CompileError):
                compile_domain(dom_dir, check_diff=True)


if __name__ == "__main__":
    unittest.main()
