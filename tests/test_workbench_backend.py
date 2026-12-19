"""End-to-end tests for `export-workbench` deterministic snapshots and pure-stdlib `ontokit serve`."""
from __future__ import annotations

import ast
import hashlib
import http.client
import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from ontokit.server import MAX_BODY_BYTES, ServerConfig, create_server
from ontokit.workbench_exporter import (
    BUNDLE_FORMAT,
    canonical_sha256,
    export_workbench_bundle,
    verify_bundle_sha256,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
DOMAINS_DIR = REPO_ROOT / "domains"
BUNDLE_PATH = REPO_ROOT / "artifacts" / "workbench" / "workbench-bundle.json"
SERVER_PY = REPO_ROOT / "src" / "ontokit" / "server.py"

_FORBIDDEN_PATH_TOKENS = (
    "/" + "Users" + "/",
    "/" + "private" + "/" + "tmp" + "/",
    "/" + "private" + "/" + "var" + "/" + "folders" + "/",
)


def _snapshot_domains_state(root: Path) -> dict[str, tuple[int, str]]:
    snap: dict[str, tuple[int, str]] = {}
    for f in sorted(root.rglob("*")):
        if not f.is_file() or "__pycache__" in f.parts or f.suffix == ".pyc":
            continue
        rel = f.relative_to(root).as_posix()
        st = f.stat()
        digest = hashlib.sha256(f.read_bytes()).hexdigest()
        snap[rel] = (st.st_mtime_ns, digest)
    return snap


def _http_json(
    base_url: str,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(f"{base_url}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


class TestWorkbenchExporter(unittest.TestCase):
    def test_consecutive_exports_are_byte_identical_and_sanitized(self) -> None:
        with tempfile.TemporaryDirectory(prefix="ontokit_wb_idem_") as tmp:
            out_a = Path(tmp) / "bundle_a.json"
            out_b = Path(tmp) / "bundle_b.json"
            bundle_a = export_workbench_bundle(DOMAINS_DIR, sage_hub=None, out_path=out_a)
            bundle_b = export_workbench_bundle(DOMAINS_DIR, sage_hub=None, out_path=out_b)

            bytes_a = out_a.read_bytes()
            bytes_b = out_b.read_bytes()
            self.assertEqual(bytes_a, bytes_b, "Two consecutive export-workbench runs must be byte-identical")

            ok, declared, actual = verify_bundle_sha256(bundle_a)
            self.assertTrue(ok, f"workbench_sha256 mismatch: declared={declared} actual={actual}")
            self.assertEqual(bundle_a["workbench_sha256"], bundle_b["workbench_sha256"])
            self.assertEqual(bundle_a["bundle_format"], BUNDLE_FORMAT)
            self.assertTrue(bundle_a["kernel_proof"]["zero_shared_logic_verified"])
            self.assertEqual(bundle_a["kernel_proof"]["intersection"], [])
            self.assertTrue(bundle_a["kernel_proof"]["zero_reverse_import_verified"])

            text_a = bytes_a.decode("utf-8")
            for tok in _FORBIDDEN_PATH_TOKENS:
                self.assertNotIn(tok, text_a)

            self.assertEqual(len(bundle_a["domains"]), 4)
            self.assertEqual(bundle_a["portfolio_summary"]["total_governed_items"], 173)
            self.assertEqual(len(bundle_a["search_index"]), 173)

    def test_committed_artifact_matches_live_schema_and_counts(self) -> None:
        self.assertTrue(BUNDLE_PATH.is_file(), "artifacts/workbench/workbench-bundle.json must exist")
        raw_text = BUNDLE_PATH.read_text(encoding="utf-8")
        for tok in _FORBIDDEN_PATH_TOKENS:
            self.assertNotIn(tok, raw_text)

        bundle = json.loads(raw_text)
        ok, declared, actual = verify_bundle_sha256(bundle)
        self.assertTrue(ok, f"committed workbench_sha256 invalid: {declared} != {actual}")
        self.assertEqual(bundle["bundle_format"], BUNDLE_FORMAT)

        ps = bundle["portfolio_summary"]
        self.assertEqual(ps["domain_count"], 4)
        self.assertEqual(ps["total_governed_items"], 173)
        self.assertEqual(
            ps["asset_counts"],
            {
                "entities": 22,
                "crosswalks": 45,
                "calibers": 43,
                "policies": 35,
                "action_gates": 13,
                "forbidden_bypasses": 15,
            },
        )
        self.assertEqual(ps["epistemic_split"], {"fact": 11, "supplied_policy": 24})
        self.assertEqual(
            ps["governance_distribution"],
            {"enforced": 41, "shadow_audit": 32, "hold_pending_signoff": 5, "draft": 0},
        )
        self.assertEqual(ps["todo_confirm_blockers_total"], 47)
        self.assertEqual(ps["mcp_uri_count"], 16)
        self.assertEqual(ps["bypass_ratchet"]["current_actual_total"], 37)
        self.assertEqual(ps["bypass_ratchet"]["current_max_allowed_total"], 37)
        self.assertEqual(ps["bypass_ratchet"]["initial_baseline_total"], 42)
        self.assertEqual(ps["bypass_ratchet"]["wave_a1_zeroed_total"], 5)
        self.assertEqual(ps["tri_repo_lock_parity"]["parity_status"], "VERIFIED_PARITY")
        self.assertEqual(len(ps["gates_catalog"]), 7)
        self.assertEqual(len(bundle["search_index"]), 173)
        self.assertIn("ad_performance_attribution", bundle["qualifier_profiles"])

        ad_dom = next(d for d in bundle["domains"] if d["domain_id"] == "ad_performance_attribution")
        tcpl_br = ad_dom["blast_radius_index"]["tcpl_anchor_usd"]
        self.assertEqual(tcpl_br["risk_level"], "CRITICAL")
        for layer_key in (
            "layer_1_source",
            "layer_2_policies_conflicts",
            "layer_3_action_gates",
            "layer_4_code_mcp_surfaces",
            "edges",
        ):
            self.assertIn(layer_key, tcpl_br)
        self.assertEqual(len(ad_dom["mutation_catalog"]), 6)

    def test_server_uses_zero_third_party_web_frameworks(self) -> None:
        tree = ast.parse(SERVER_PY.read_text(encoding="utf-8"), filename=str(SERVER_PY))
        top_imports: set[str] = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    top_imports.add(alias.name.split(".")[0])
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                top_imports.add(node.module.split(".")[0])
        forbidden_frameworks = {"fastapi", "flask", "uvicorn", "starlette", "tornado", "aiohttp", "django"}
        self.assertEqual(top_imports & forbidden_frameworks, set())
        allowed_non_stdlib = {"ontokit", "yaml"}
        extra = top_imports - set(sys.stdlib_module_names) - allowed_non_stdlib
        self.assertEqual(extra, set(), f"unexpected third-party imports in server.py: {extra}")


class TestWorkbenchServerEndToEnd(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._static_tmp = tempfile.TemporaryDirectory(prefix="ontokit_static_")
        static_root = Path(cls._static_tmp.name)
        (static_root / "index.html").write_text("<!doctype html><html><body>OntoKit SPA</body></html>", encoding="utf-8")
        (static_root / "app.js").write_text("console.log('ontokit');", encoding="utf-8")

        cls._domains_before = _snapshot_domains_state(DOMAINS_DIR)
        cfg = ServerConfig(
            host="127.0.0.1",
            port=0,
            domains_dir=DOMAINS_DIR,
            bundle_path=BUNDLE_PATH,
            static_dir=static_root,
            sage_hub=None,
            mode="sandbox",
        )
        cls._httpd = create_server(cfg, quiet=True)
        cls.port = cls._httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls._thread = threading.Thread(target=cls._httpd.serve_forever, daemon=True)
        cls._thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls._httpd.shutdown()
        cls._httpd.server_close()
        cls._thread.join(timeout=5)
        cls._static_tmp.cleanup()

    def test_01_healthz_and_workbench_bundle(self) -> None:
        st, health = _http_json(self.base_url, "GET", "/api/v1/healthz")
        self.assertEqual(st, 200)
        self.assertTrue(health["ok"])
        self.assertEqual(health["status"], "healthy")
        self.assertEqual(health["runtime_mode"], "tencent_cloud_sandbox")
        self.assertTrue(health["visitor_write_protected"])
        self.assertEqual(health["domain_count"], 4)
        self.assertEqual(health["total_governed_items"], 173)
        self.assertTrue(health["workbench_sha256_verified"])

        st_b, bundle = _http_json(self.base_url, "GET", "/api/v1/workbench-bundle")
        self.assertEqual(st_b, 200)
        self.assertEqual(bundle["bundle_format"], BUNDLE_FORMAT)
        self.assertEqual(bundle["workbench_sha256"], health["workbench_sha256"])

    def test_02_blast_radius_and_loss_report(self) -> None:
        st, br = _http_json(
            self.base_url,
            "GET",
            "/api/v1/blast-radius?domain=ad_performance_attribution&item=tcpl_anchor_usd",
        )
        self.assertEqual(st, 200)
        self.assertTrue(br["ok"])
        self.assertEqual(br["risk_level"], "CRITICAL")
        self.assertIn("gate_meta_preflight_campaign_guard", br["affected_action_gates"])
        self.assertTrue(br["edges"])
        self.assertIn("Blast Radius Report", br["markdown_report"])

        st_404, err = _http_json(
            self.base_url,
            "GET",
            "/api/v1/blast-radius?domain=ad_performance_attribution&item=nonexistent_item",
        )
        self.assertEqual(st_404, 404)
        self.assertFalse(err["ok"])

        st_lr, lr = _http_json(
            self.base_url,
            "GET",
            "/api/v1/loss-report?domain=ad_performance_attribution&projection=bot_prompt",
        )
        self.assertEqual(st_lr, 200)
        self.assertTrue(lr["entailment_preserved"])
        self.assertEqual(lr["feishu_cards_summary"]["scanned_total"], 115)
        self.assertEqual(lr["feishu_cards_summary"]["allowed_review"], 88)
        self.assertEqual(lr["feishu_cards_summary"]["filtered_hold_pending_signoff"], 27)

        st_bad, bad_lr = _http_json(
            self.base_url,
            "GET",
            "/api/v1/loss-report?domain=ad_performance_attribution&projection=invalid_proj",
        )
        self.assertEqual(st_bad, 400)
        self.assertFalse(bad_lr["ok"])

    def test_03_mutate_verify_operator_and_live_tamper_read_only(self) -> None:
        st_op, res_op = _http_json(
            self.base_url,
            "POST",
            "/api/v1/mutate-verify",
            {"domain_id": "ad_performance_attribution", "operator": "M5_LOCKFILE_TAMPER"},
        )
        self.assertEqual(st_op, 200)
        self.assertTrue(res_op["caught"])
        self.assertEqual(res_op["exit_code"], 1)
        self.assertTrue(res_op["sandbox_isolated"])
        self.assertTrue(set(res_op["error_codes"]) & {"LOCKFILE_TAMPERED", "LOCKFILE_ITEM_TAMPERED"})

        lock_path = DOMAINS_DIR / "ad_performance_attribution" / "dist" / "ontology.lock.json"
        lock_obj = json.loads(lock_path.read_text(encoding="utf-8"))
        orig_sha = lock_obj["bundle_sha256"]
        tampered_obj = json.loads(json.dumps(lock_obj))
        tampered_obj["policies"]["policy_ceo_roas_green_min"]["value"] = 2.5
        tampered_text = json.dumps(tampered_obj, indent=2, ensure_ascii=False)
        expected_recomputed = canonical_sha256({k: v for k, v in tampered_obj.items() if k != "bundle_sha256"})

        st_tp, res_tp = _http_json(
            self.base_url,
            "POST",
            "/api/v1/mutate-verify",
            {
                "domain_id": "ad_performance_attribution",
                "tamper_target": "lock_json",
                "content": tampered_text,
            },
        )
        self.assertEqual(st_tp, 200)
        self.assertTrue(res_tp["caught"])
        self.assertEqual(res_tp["exit_code"], 1)
        self.assertIn("LOCKFILE_TAMPERED", res_tp["error_codes"])
        self.assertEqual(res_tp["original_bundle_sha256"], orig_sha)
        self.assertEqual(res_tp["recomputed_bundle_sha256"], expected_recomputed)
        self.assertNotEqual(orig_sha, expected_recomputed)

        # Assert domains/ mtime and byte hashes are 100% untouched
        domains_after = _snapshot_domains_state(DOMAINS_DIR)
        self.assertEqual(self._domains_before, domains_after)

    def test_04_shadow_replay_all_three_cases(self) -> None:
        st_unk, res_unk = _http_json(
            self.base_url,
            "POST",
            "/api/v1/shadow-replay",
            {"case": "case_c_unknown_sku", "sku_code": "UNKNOWN_SKU_X99"},
        )
        self.assertEqual(st_unk, 200)
        self.assertEqual(res_unk["gate_verdict"], "VIOLATION")
        self.assertEqual(res_unk["error_code"], "VIOLATION_UNKNOWN_SKU")
        self.assertEqual(res_unk["epistemic_verdict"], "entailed_from_facts")
        self.assertEqual(res_unk["_provenance"]["error_code"], "VIOLATION_UNKNOWN_SKU")

        st_ok, res_ok = _http_json(
            self.base_url,
            "POST",
            "/api/v1/shadow-replay",
            {"case": "case_c_unknown_sku", "sku_code": "M9"},
        )
        self.assertEqual(st_ok, 200)
        self.assertEqual(res_ok["gate_verdict"], "ALLOWED")
        self.assertIsNone(res_ok["error_code"])

        st_alias, res_alias = _http_json(
            self.base_url,
            "POST",
            "/api/v1/shadow-replay",
            {"case": "case_c_unknown_sku", "sku_code": "Air 1"},
        )
        self.assertEqual(st_alias, 200)
        self.assertEqual(res_alias["normalized_sku"], "AIR_1")
        self.assertEqual(res_alias["gate_verdict"], "ALLOWED")

        st_a, res_a = _http_json(
            self.base_url,
            "POST",
            "/api/v1/shadow-replay",
            {"case": "case_a_feishu_hold_isolation", "surface": "feishu_bot_kb_retriever"},
        )
        self.assertEqual(st_a, 200)
        self.assertEqual(res_a["gate_verdict"], "FILTERED")
        self.assertEqual(res_a["scanned_total"], 115)
        self.assertEqual(res_a["allowed_review"], 88)
        self.assertEqual(res_a["filtered_hold_pending_signoff"], 27)
        self.assertEqual(res_a["epistemic_verdict"], "entailed_under_supplied_policy")
        self.assertEqual(len(res_a["filtered_card_ids"]), 27)

        st_b, res_b = _http_json(
            self.base_url,
            "POST",
            "/api/v1/shadow-replay",
            {"case": "case_b_tcpl_dual_formula", "sku_code": "M9"},
        )
        self.assertEqual(st_b, 200)
        self.assertEqual(res_b["formula_a_economics_tcpl_usd"], 67.5)
        self.assertEqual(res_b["formula_b_constitution_step1_tcpl_usd"], 103.5)
        self.assertEqual(res_b["delta_pct"], 53.33)
        self.assertEqual(res_b["conflict_id"], "CONFLICTS#C24")
        self.assertTrue(res_b["enforced_single_truth_blocked"])

    def test_05_scaffold_preview_promotion_lock_and_valid_shadow_audit(self) -> None:
        st_enf, res_enf = _http_json(
            self.base_url,
            "POST",
            "/api/v1/scaffold-preview",
            {
                "domain_id": "demo_locked_domain",
                "title": "Demo Locked",
                "qualifier_profile": "ad_performance_attribution",
                "requested_governance_state": "enforced",
            },
        )
        self.assertEqual(st_enf, 200)
        self.assertFalse(res_enf["validation"]["ok"])
        self.assertTrue(res_enf["validation"]["enforced_promotion_locked"])
        err_codes = {e["code"] for e in res_enf["validation"]["errors"]}
        self.assertIn("ILLEGAL_TODO_PROMOTION", err_codes)

        st_shd, res_shd = _http_json(
            self.base_url,
            "POST",
            "/api/v1/scaffold-preview",
            {
                "domain_id": "demo_shadow_domain",
                "title": "Demo Shadow",
                "qualifier_profile": "compliance_sku_qualification",
                "requested_governance_state": "shadow_audit",
            },
        )
        self.assertEqual(st_shd, 200)
        self.assertTrue(res_shd["validation"]["ok"], res_shd["validation"])
        self.assertTrue(res_shd["validation"]["enforced_promotion_locked"])
        self.assertIn("domain_id: demo_shadow_domain", res_shd["domain_yaml"])
        self.assertIn("EXPECTED_BUNDLE_SHA256", res_shd["contracts_py"])
        self.assertIn("bundle_sha256", res_shd["lock_json"])

    def test_06_cors_static_spa_traversal_and_payload_limit(self) -> None:
        # 1. CORS preflight
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.request("OPTIONS", "/api/v1/healthz", headers={"Origin": "http://localhost:5173"})
        resp = conn.getresponse()
        resp.read()
        self.assertEqual(resp.status, 204)
        self.assertEqual(resp.getheader("Access-Control-Allow-Origin"), "http://localhost:5173")

        # 2. SPA fallback on extensionless route + Cache-Control header policy
        conn.request("GET", "/graph/blast-radius")
        resp_spa = conn.getresponse()
        body_spa = resp_spa.read().decode("utf-8")
        self.assertEqual(resp_spa.status, 200)
        self.assertIn("OntoKit SPA", body_spa)
        self.assertEqual(resp_spa.getheader("Cache-Control"), "no-cache")

        conn.request("GET", "/api/v1/healthz")
        resp_api_cc = conn.getresponse()
        resp_api_cc.read()
        self.assertEqual(resp_api_cc.status, 200)
        self.assertEqual(resp_api_cc.getheader("Cache-Control"), "no-store")

        # 3. Directory traversal blocked (both raw and percent-encoded)
        for bad_path in ("/../pyproject.toml", "/%2e%2e/pyproject.toml"):
            conn.request("GET", bad_path)
            resp_bad = conn.getresponse()
            resp_bad.read()
            self.assertIn(resp_bad.status, (403, 404))
        conn.close()

        # 4. Oversized body (> MAX_BODY_BYTES) -> 413
        conn2 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn2.putrequest("POST", "/api/v1/mutate-verify")
        conn2.putheader("Content-Type", "application/json")
        conn2.putheader("Content-Length", str(MAX_BODY_BYTES + 1))
        conn2.endheaders()
        resp_413 = conn2.getresponse()
        payload_413 = json.loads(resp_413.read().decode("utf-8"))
        conn2.close()
        self.assertEqual(resp_413.status, 413)
        self.assertFalse(payload_413["ok"])
        self.assertEqual(payload_413["error_code"], "PAYLOAD_TOO_LARGE")

        # 5. Final check: domains/ remained strictly untouched
        self.assertEqual(self._domains_before, _snapshot_domains_state(DOMAINS_DIR))


if __name__ == "__main__":
    unittest.main()
