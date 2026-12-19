"""End-to-end CLI tests covering all 7 subcommands, `python3 -I ./bin/ontokit`, and `verify_all.py` fail-fast guards."""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[1]
BIN_ONTOKIT = REPO_ROOT / "bin" / "ontokit"
VERIFY_ALL_PY = REPO_ROOT / "scripts" / "verify_all.py"


def _run_cli(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-I", str(BIN_ONTOKIT), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=False,
    )


class TestCliCommands(unittest.TestCase):
    def test_help_works_under_isolated_python(self) -> None:
        proc = _run_cli("--help")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        for cmd in ("compile", "check", "blast-radius", "loss-report", "mutate-test", "scaffold", "portfolio"):
            self.assertIn(cmd, proc.stdout)

    def test_full_six_subcommand_pipeline(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp)
            dom_dir = out_dir / "cli_smoke"

            # 1. scaffold
            r_scaf = _run_cli("scaffold", "cli_smoke", "--profile", "ad_performance_attribution", "--out-dir", str(out_dir))
            self.assertEqual(r_scaf.returncode, 0, r_scaf.stderr)
            self.assertTrue((dom_dir / "domain.yaml").is_file())

            # 2. compile + --check-diff
            r_comp = _run_cli("compile", str(dom_dir))
            self.assertEqual(r_comp.returncode, 0, r_comp.stderr)
            self.assertIn("COMPILE: PASS", r_comp.stdout)
            r_diff = _run_cli("compile", str(dom_dir), "--check-diff")
            self.assertEqual(r_diff.returncode, 0, r_diff.stderr)

            # 3. check (offline) + check with missing --sage-hub -> exit 2
            r_chk = _run_cli("check", str(dom_dir))
            self.assertEqual(r_chk.returncode, 0, r_chk.stdout + r_chk.stderr)
            self.assertIn("CHECK: PASS", r_chk.stdout)

            r_chk2 = _run_cli("check", str(dom_dir), "--sage-hub", str(out_dir / "missing_hub"))
            self.assertEqual(r_chk2.returncode, 2, r_chk2.stdout + r_chk2.stderr)

            # 4. blast-radius (json + unknown item exit 1)
            r_br = _run_cli("blast-radius", str(dom_dir), "--item", "caliber:cli_smoke_primary", "--format", "json")
            self.assertEqual(r_br.returncode, 0, r_br.stderr)
            br_json = json.loads(r_br.stdout)
            self.assertIn("gate:cli_smoke_entry", br_json["affected_action_gates"])

            r_br_bad = _run_cli("blast-radius", str(dom_dir), "--item", "unknown:id")
            self.assertEqual(r_br_bad.returncode, 1)

            # 5. loss-report across all 3 projections (add a hold_pending_signoff policy to verify held queue)
            raw = yaml.safe_load((dom_dir / "domain.yaml").read_text(encoding="utf-8"))
            raw["policies"][1]["governance_state"] = "hold_pending_signoff"
            (dom_dir / "domain.yaml").write_text(yaml.safe_dump(raw, sort_keys=False, allow_unicode=True), encoding="utf-8")
            # Re-compile so dist/ stays in sync for mutate-test
            self.assertEqual(_run_cli("compile", str(dom_dir)).returncode, 0)

            for proj in ("guest_public", "bot_prompt", "mcp_compact"):
                r_lr = _run_cli("loss-report", str(dom_dir), "--projection", proj, "--format", "json", "--strict")
                self.assertEqual(r_lr.returncode, 0, r_lr.stdout + r_lr.stderr)
                lr_json = json.loads(r_lr.stdout)
                self.assertTrue(lr_json["entailment_preserved"])
                if proj in {"guest_public", "bot_prompt"}:
                    held_ids = {h["item_id"] for h in lr_json["held_items"]}
                    self.assertIn("policy:cli_smoke_supplied_guard", held_ids)

            # 6. mutate-test (all 6/6 operators caught -> exit 0)
            r_mut = _run_cli("mutate-test", str(dom_dir))
            self.assertEqual(r_mut.returncode, 0, r_mut.stdout + r_mut.stderr)
            self.assertIn("MUTATE-TEST: PASS (6/6 caught)", r_mut.stdout)

    def test_verify_all_fail_fast_preconditions_and_matrix_drift_guard(self) -> None:
        clean_env = {k: v for k, v in os.environ.items() if k != "SAGE_HUB"}
        r_req = subprocess.run(
            [sys.executable, "-I", str(VERIFY_ALL_PY), "--require-sage-hub"],
            cwd=str(REPO_ROOT),
            env=clean_env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(r_req.returncode, 1)
        self.assertIn("--require-sage-hub", r_req.stderr)

        spec = importlib.util.spec_from_file_location("verify_all_mod", VERIFY_ALL_PY)
        assert spec is not None and spec.loader is not None
        mod = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = mod
        spec.loader.exec_module(mod)

        matrix_txt = (REPO_ROOT / "domains" / "PORTFOLIO_MATRIX.md").read_text(encoding="utf-8")
        projected = mod._normalize_portfolio_matrix_to_offline(matrix_txt)
        self.assertIn("`— / 37`", projected)

        tampered = matrix_txt.replace("`37 / 37`", "`36 / 37`", 1)
        with self.assertRaises(mod.GateFailure):
            mod._normalize_portfolio_matrix_to_offline(tampered)

        with tempfile.TemporaryDirectory(prefix="ontokit_parity_") as tmp:
            fake_hub = Path(tmp)
            for r_name, rel_pkg in (
                ("AD-Growth", "ad_growth/ontokit_ad_attribution"),
                ("AD-Agent", "src/ontokit_ad_attribution"),
            ):
                pkg_d = fake_hub / r_name / rel_pkg
                pkg_d.mkdir(parents=True, exist_ok=True)
                dist_d = REPO_ROOT / "domains" / "ad_performance_attribution" / "dist"
                (pkg_d / "ontology.lock.json").write_bytes((dist_d / "ontology.lock.json").read_bytes())
                (pkg_d / "contracts.py").write_bytes((dist_d / "contracts.py").read_bytes())

            parity_msg = mod._verify_cross_repo_wiring_or_lock_parity(fake_hub, clean_env)
            self.assertIn("tri-repo lockfile SHA-256 parity", parity_msg)

            bad_lock = fake_hub / "AD-Growth" / "ad_growth/ontokit_ad_attribution/ontology.lock.json"
            bad_lock.write_text(bad_lock.read_text(encoding="utf-8") + "\n", encoding="utf-8")
            with self.assertRaises(mod.GateFailure):
                mod._verify_cross_repo_wiring_or_lock_parity(fake_hub, clean_env)


if __name__ == "__main__":
    unittest.main()
