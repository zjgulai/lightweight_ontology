"""Tests for Soul Bridge deterministic exporter, JSON Schema 2020-12 contract, and D04-05 + A3 zero-leak gate."""
from __future__ import annotations

import copy
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator

from ontokit.soul_bridge import (
    EXPECTED_BRIDGE_FILES,
    SellerSanitizationError,
    assert_seller_cards_sanitized,
    build_soul_bridge_payloads,
    export_soul_bridge,
    scan_seller_visible_forbidden_terms,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
BIN_ONTOKIT = REPO_ROOT / "bin" / "ontokit"
SCHEMA_PATH = REPO_ROOT / "schemas" / "sage-l2-semantic-pack-v1.schema.json"
SEAT_ID_RE = re.compile(r"^(MGT-00[1-3]|AGT-0(0[1-9]|[1-4][0-9]|50))$")
DECIMAL_OR_MISSING_RE = re.compile(r"^(?:-|[$€£¥]?[+-]?(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?%?(?:x)?)$")


class TestSoulBridge(unittest.TestCase):
    def test_consecutive_exports_are_byte_identical_and_schema_valid(self) -> None:
        schema_obj = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
        validator = Draft202012Validator(schema_obj)

        with tempfile.TemporaryDirectory(prefix="ontokit_soul_bridge_test_") as tmp:
            dir_a = Path(tmp) / "run_a"
            dir_b = Path(tmp) / "run_b"

            res_a = export_soul_bridge(REPO_ROOT / "domains", out_dir=dir_a)
            res_b = export_soul_bridge(REPO_ROOT / "domains", out_dir=dir_b)
            self.assertEqual(res_a["pack_count"], 4)
            self.assertEqual(res_a["card_count"], 4)
            self.assertTrue(res_a["d04_05_zero_leak_verified"])
            self.assertEqual(res_a["files"], list(EXPECTED_BRIDGE_FILES))
            self.assertEqual(res_b["files"], list(EXPECTED_BRIDGE_FILES))

            for fname in EXPECTED_BRIDGE_FILES:
                bytes_a = (dir_a / fname).read_bytes()
                bytes_b = (dir_b / fname).read_bytes()
                self.assertEqual(bytes_a, bytes_b, f"{fname} must be 100% byte-identical across runs")
                payload = json.loads(bytes_a.decode("utf-8"))
                errors = list(validator.iter_errors(payload))
                self.assertEqual(errors, [], f"Schema errors in {fname}: {errors}")

    def test_seller_cards_have_zero_d04_05_and_a3_forbidden_terms_and_catch_injections(self) -> None:
        built = build_soul_bridge_payloads(REPO_ROOT / "domains")
        seller_cards = built["seller_cards"]

        # 1) Clean export must have strictly 0 forbidden-term hits outside diagnostic_bundle_only
        hits = scan_seller_visible_forbidden_terms(seller_cards["cards"], path="$.cards")
        self.assertEqual(hits, [], f"Unexpected forbidden engineering terms in seller UI cards: {hits}")
        assert_seller_cards_sanitized(seller_cards)

        # 2) Injecting ANY D04-05 / A3 / OntoKit banned term must trigger SellerSanitizationError
        injected_terms = (
            "MCP",
            "DSH",
            "BVS-01",
            "Playbook",
            "Host",
            "Harness",
            "Provider",
            "AST",
            "SSSOM",
            "SHA-256",
            "YAML",
            "ratchet",
            "epistemic",
            "requestId",
            "connectionId",
            "AGT-032",
            "MGT-001",
            "AD-Growth",
            "paper_to_skills",
            "Apify",
        )
        for bad_term in injected_terms:
            tampered = copy.deepcopy(seller_cards)
            tampered["cards"][0]["summary"] = f"本条摘要错误混入了内部工程词 {bad_term} 需要拦截"
            with self.assertRaises(SellerSanitizationError, msg=f"Failed to catch banned term {bad_term!r}"):
                assert_seller_cards_sanitized(tampered)

    def test_exact_decimal_strings_missing_sentinel_and_immutable_seat_ids(self) -> None:
        built = build_soul_bridge_payloads(REPO_ROOT / "domains")

        # 1) All Store pack bound_seat_ids must be immutable MGT/AGT-xxx (never specialist-seat-*)
        for pack in built["store_packs"]["packs"]:
            self.assertGreaterEqual(len(pack["bound_seat_ids"]), 1)
            for seat_id in pack["bound_seat_ids"]:
                self.assertRegex(seat_id, SEAT_ID_RE, f"Invalid seat_id in {pack['pack_id']}: {seat_id}")
            self.assertEqual(pack["store_gate4_proof"]["three_power_separation"], "producer != verifier != publisher")
            self.assertTrue(pack["store_gate4_proof"]["zero_shared_kernel_verified"])

        # 2) Margin diagnostic card metrics must use exact decimal strings (no floats) and '-' for missing
        cards_by_id = {c["card_id"]: c for c in built["seller_cards"]["cards"]}
        margin_card = cards_by_id["card_margin_vat_inventory_diagnostic"]
        self.assertIn(margin_card["calculator_status"]["verdict"], ("PASS", "FAIL", "INDETERMINATE_MISSING_INPUT"))
        missing_seen = False
        for cell in margin_card["metrics"]:
            val = cell["value_decimal"]
            self.assertIsInstance(val, str, f"Metric value must be exact decimal string, not float: {cell}")
            self.assertRegex(val, DECIMAL_OR_MISSING_RE)
            if val == "-":
                missing_seen = True
        self.assertTrue(missing_seen, "Margin diagnostic card must explicitly represent missing input as '-'")

        # 3) Executive signoff card options must use exact decimal strings and 30-day review cycle
        signoff_card = cards_by_id["card_executive_caliber_signoff"]
        self.assertEqual(signoff_card["signoff_form"]["review_cycle_days"], 30)
        for opt in signoff_card["signoff_form"]["options"]:
            self.assertIsInstance(opt["value_decimal"], str)
            self.assertRegex(opt["value_decimal"], DECIMAL_OR_MISSING_RE)

        # 4) Every card's diagnostic_bundle_only seat_ids must match immutable SeatId regex
        for card in built["seller_cards"]["cards"]:
            for seat_id in card["diagnostic_bundle_only"]["seat_ids"]:
                self.assertRegex(seat_id, SEAT_ID_RE)

    def test_cli_export_soul_bridge_offline_exit_0(self) -> None:
        with tempfile.TemporaryDirectory(prefix="ontokit_cli_sb_") as tmp:
            proc = subprocess.run(
                [
                    sys.executable,
                    "-I",
                    str(BIN_ONTOKIT),
                    "export-soul-bridge",
                    "--domains-dir",
                    "domains",
                    "--out-dir",
                    tmp,
                ],
                cwd=str(REPO_ROOT),
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, msg=f"CLI failed:\n{proc.stdout}\n{proc.stderr}")
            self.assertIn("EXPORT-SOUL-BRIDGE: PASS", proc.stdout)
            self.assertIn("d04_05_zero_leak=True", proc.stdout)
            for fname in EXPECTED_BRIDGE_FILES:
                self.assertTrue((Path(tmp) / fname).is_file(), f"Missing exported file {fname}")


if __name__ == "__main__":
    unittest.main()
