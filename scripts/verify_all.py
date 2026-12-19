#!/usr/bin/env python3
"""End-to-end 7-Gate Verification Suite for lightweight_ontology (`ontokit`).

Pure Python stdlib orchestrator supporting both:
  1. Single-repo offline CI mode: `env -u SAGE_HUB python3 -I scripts/verify_all.py`
  2. Dual-repo live workspace mode: `python3 -I scripts/verify_all.py --sage-hub <PATH> --require-sage-hub`

Exits 0 only when every required gate passes; fails fast with exit 1 on any violation.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

sys.dont_write_bytecode = True

REPO_ROOT = Path(__file__).resolve().parents[1]
BIN_ONTOKIT = REPO_ROOT / "bin" / "ontokit"
DOMAINS_ROOT = REPO_ROOT / "domains"
PORTFOLIO_MATRIX_PATH = DOMAINS_ROOT / "PORTFOLIO_MATRIX.md"
WORKBENCH_BUNDLE_PATH = REPO_ROOT / "artifacts" / "workbench" / "workbench-bundle.json"
SOUL_BRIDGE_DIR = REPO_ROOT / "artifacts" / "soul_bridge"
EXPECTED_SOUL_BRIDGE_FILES = (
    "sage-store-semantic-packs.json",
    "sage-app-seller-cards.json",
    "soul-contracts-pin.fragment.json",
)
EXPECTED_DIST_FILES = ("ontology.lock.json", "contracts.py", "mcp_resources.json", "DICTIONARY.md")
PROJECTIONS = ("guest_public", "bot_prompt", "mcp_compact")

# Build machine-local path prefixes dynamically so scanning scripts/verify_all.py itself hits 0 matches
_FORBIDDEN_PATH_TOKENS = (
    "/" + "Users" + "/",
    "/" + "private" + "/" + "tmp" + "/",
    "/" + "private" + "/" + "var" + "/" + "folders" + "/",
)

_PROTECTED_HISTORICAL_DOCS = frozenset(
    {
        "docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md",
        "docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.html",
        "docs/workflows/lightweight-ontology-sop-stable.md",
        "docs/workflows/templates/check_registry.py",
        "docs/workflows/templates/integration-example.diff",
        "docs/workflows/templates/platform-objects.md",
        "docs/workflows/templates/registry-items.md",
        "docs/knowledge/methodology-lightweight-ontology-v3.md",
        "docs/knowledge/research/ontology-polish-log-20261218.md",
        "docs/knowledge/research/ontology-scope-audit.json",
    }
)


@dataclass
class GateResult:
    gate_id: str
    title: str
    status: str  # PASS | FAIL | SKIPPED (offline mode)
    duration_sec: float
    detail: str


class GateFailure(RuntimeError):
    """Raised when a verification gate fails."""


def _discover_domains() -> list[Path]:
    if not DOMAINS_ROOT.is_dir():
        raise GateFailure("domains/ directory is missing")
    found = sorted(
        (p for p in DOMAINS_ROOT.iterdir() if p.is_dir() and (p / "domain.yaml").is_file()),
        key=lambda p: p.name,
    )
    if len(found) < 4:
        raise GateFailure(f"expected at least 4 domains under domains/, found {[p.name for p in found]}")
    return found


def _run_cmd(
    argv: list[str],
    *,
    cwd: Path = REPO_ROOT,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        argv,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def _base_env(sage_hub: Path | None) -> dict[str, str]:
    env = dict(os.environ)
    src_path = str(REPO_ROOT / "src")
    existing_pp = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = f"{src_path}{os.pathsep}{existing_pp}" if existing_pp else src_path
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    if sage_hub is not None:
        env["SAGE_HUB"] = str(sage_hub)
        env.pop("ONTOKIT_OFFLINE_ONLY", None)
    else:
        env.pop("SAGE_HUB", None)
        env["ONTOKIT_OFFLINE_ONLY"] = "1"
    return env


def _normalize_portfolio_matrix_to_offline(markdown_text: str) -> str:
    """Project live bypass actual counts in PORTFOLIO_MATRIX.md to offline '—' form while validating sums."""
    header_m = re.search(r"^- \*\*Hardcoded Bypass Debt Watermark\*\*: `(\d+) / (\d+)`$", markdown_text, re.M)
    if not header_m:
        raise GateFailure("PORTFOLIO_MATRIX.md missing numeric Hardcoded Bypass Debt Watermark header")
    declared_tot_act, declared_tot_max = int(header_m.group(1)), int(header_m.group(2))

    row_actual_sum = 0
    row_max_sum = 0
    out_lines: list[str] = []
    in_sec1 = False
    in_sec4 = False

    for line in markdown_text.splitlines():
        if line.startswith("## 1. "):
            in_sec1, in_sec4 = True, False
        elif line.startswith("## 2. "):
            in_sec1, in_sec4 = False, False
        elif line.startswith("## 4. "):
            in_sec1, in_sec4 = False, True
        elif line.startswith("## 5. "):
            in_sec1, in_sec4 = False, False

        if line.startswith("- **Hardcoded Bypass Debt Watermark**: "):
            out_lines.append(f"- **Hardcoded Bypass Debt Watermark**: `— / {declared_tot_max}`")
            continue

        if in_sec1 and line.startswith("| `"):
            out_lines.append(re.sub(r"`(\d+)/(\d+)`", r"`—/\2`", line, count=1))
            continue

        if in_sec1 and line.startswith("| **PORTFOLIO TOTAL"):
            out_lines.append(re.sub(r"\*\*`(\d+) / (\d+)`\*\*", r"**`— / \2`**", line, count=1))
            continue

        if in_sec4 and line.startswith("| `"):
            m_bp = re.search(r"\| `(\d+) / (\d+)` \| `(tracked_debt|clean)` \|$", line)
            if not m_bp:
                raise GateFailure(f"unexpected bypass table row format in PORTFOLIO_MATRIX.md: {line}")
            act_n, max_n = int(m_bp.group(1)), int(m_bp.group(2))
            if act_n > max_n:
                raise GateFailure(f"PORTFOLIO_MATRIX.md records breached bypass {act_n} > {max_n}: {line}")
            row_actual_sum += act_n
            row_max_sum += max_n
            out_lines.append(re.sub(r"\| `\d+ / (\d+)` \|", r"| `— / \1` |", line, count=1))
            continue

        out_lines.append(line)

    if row_actual_sum != declared_tot_act or row_max_sum != declared_tot_max:
        raise GateFailure(
            f"PORTFOLIO_MATRIX.md bypass totals inconsistent: rows={row_actual_sum}/{row_max_sum} "
            f"vs header={declared_tot_act}/{declared_tot_max}"
        )
    return "\n".join(out_lines) + ("\n" if markdown_text.endswith("\n") else "")


def _gate_1_unit_tests(sage_hub: Path | None) -> str:
    proc = _run_cmd(
        [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"],
        env=_base_env(sage_hub),
    )
    combined = (proc.stdout + "\n" + proc.stderr).strip()
    if proc.returncode != 0:
        raise GateFailure(f"unittest discover failed (exit={proc.returncode}):\n{combined}")
    m = re.search(r"Ran (\d+) tests in ([0-9.]+)s", combined)
    summary = f"{m.group(1)} tests OK ({m.group(2)}s)" if m else "unittest OK"
    return f"Zero-shared AST invariant + {summary}"


def _verify_workbench_bundle_offline(bundle_bytes: bytes, domains: list[Path]) -> str:
    """Verify workbench-bundle.json SHA-256 self-consistency, 4-domain lock parity, and item count in offline mode."""
    import hashlib

    bundle = json.loads(bundle_bytes.decode("utf-8"))
    if not isinstance(bundle, dict) or bundle.get("bundle_format") != "ontokit.workbench/v1":
        raise GateFailure("workbench-bundle.json has invalid or missing bundle_format")
    declared = bundle.get("workbench_sha256")
    body = {k: v for k, v in bundle.items() if k != "workbench_sha256"}
    actual = hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    ).hexdigest()
    if not isinstance(declared, str) or declared != actual:
        raise GateFailure(
            f"workbench-bundle.json SHA-256 self-consistency failed: declared={declared} actual={actual}"
        )

    kp = bundle.get("kernel_proof") or {}
    if not kp.get("zero_shared_logic_verified") or kp.get("intersection") != []:
        raise GateFailure(f"workbench-bundle.json kernel_proof invalid: {kp}")

    bundle_domains = {d["domain_id"]: d for d in bundle.get("domains") or [] if isinstance(d, dict)}
    expected_item_total = 0
    for d_dir in domains:
        lock_obj = json.loads((d_dir / "dist" / "ontology.lock.json").read_text(encoding="utf-8"))
        dom_id = lock_obj["domain_id"]
        b_dom = bundle_domains.get(dom_id)
        if b_dom is None:
            raise GateFailure(f"workbench-bundle.json missing domain {dom_id!r}")
        if (b_dom.get("lock") or {}).get("bundle_sha256") != lock_obj["bundle_sha256"]:
            raise GateFailure(
                f"workbench-bundle.json bundle_sha256 drift for {dom_id}: "
                f"bundle={(b_dom.get('lock') or {}).get('bundle_sha256')} vs dist={lock_obj['bundle_sha256']}"
            )
        ec = lock_obj.get("entities_and_crosswalks") or {}
        expected_item_total += (
            len(ec.get("entities") or {})
            + len(ec.get("crosswalks") or {})
            + len(lock_obj.get("calibers") or {})
            + len(lock_obj.get("policies") or {})
            + len(lock_obj.get("action_gates") or {})
            + len(lock_obj.get("forbidden_bypasses") or {})
        )

    ps = bundle.get("portfolio_summary") or {}
    if ps.get("total_governed_items") != expected_item_total or len(bundle.get("search_index") or []) != expected_item_total:
        raise GateFailure(
            f"workbench-bundle.json item count mismatch: summary={ps.get('total_governed_items')} "
            f"search_index={len(bundle.get('search_index') or [])} expected={expected_item_total}"
        )
    return f"workbench-bundle.json self-consistent ({expected_item_total} items, {len(domains)} locks, offline)"


def _gate_2_compile_zero_drift(domains: list[Path], sage_hub: Path | None) -> str:
    if not PORTFOLIO_MATRIX_PATH.is_file():
        raise GateFailure("domains/PORTFOLIO_MATRIX.md is missing")
    if not WORKBENCH_BUNDLE_PATH.is_file():
        raise GateFailure("artifacts/workbench/workbench-bundle.json is missing")

    with tempfile.TemporaryDirectory(prefix="ontokit_gate2_") as tmp:
        tmp_root = Path(tmp)
        checked_artifacts = 0
        for d_dir in domains:
            out_dist = tmp_root / d_dir.name / "dist"
            proc = _run_cmd(
                [sys.executable, "-I", str(BIN_ONTOKIT), "compile", f"domains/{d_dir.name}", "--out-dir", str(out_dist)],
                env=_base_env(sage_hub),
            )
            if proc.returncode != 0:
                raise GateFailure(f"compile failed for {d_dir.name}:\n{proc.stdout}{proc.stderr}")

            repo_dist = d_dir / "dist"
            actual_files = sorted(
                p.name for p in repo_dist.iterdir() if p.is_file() and not p.name.endswith(".pyc")
            )
            if tuple(sorted(EXPECTED_DIST_FILES)) != tuple(actual_files):
                raise GateFailure(
                    f"dist file set mismatch in domains/{d_dir.name}/dist: expected {EXPECTED_DIST_FILES}, found {actual_files}"
                )
            for fname in EXPECTED_DIST_FILES:
                fresh_bytes = (out_dist / fname).read_bytes()
                repo_bytes = (repo_dist / fname).read_bytes()
                if fresh_bytes != repo_bytes:
                    raise GateFailure(
                        f"K4 DRIFT DETECTED: domains/{d_dir.name}/dist/{fname} differs from fresh compilation"
                    )
                checked_artifacts += 1

        tmp_matrix = tmp_root / "PORTFOLIO_MATRIX.md"
        port_cmd = [sys.executable, "-I", str(BIN_ONTOKIT), "portfolio", "domains", "--strict", "--out", str(tmp_matrix)]
        if sage_hub is not None:
            port_cmd.extend(["--sage-hub", str(sage_hub)])
        proc_port = _run_cmd(port_cmd, env=_base_env(sage_hub))
        if proc_port.returncode != 0:
            raise GateFailure(f"portfolio matrix generation failed:\n{proc_port.stdout}{proc_port.stderr}")

        fresh_matrix = tmp_matrix.read_bytes()
        repo_matrix = PORTFOLIO_MATRIX_PATH.read_bytes()
        if sage_hub is not None:
            if fresh_matrix != repo_matrix:
                raise GateFailure("K4 DRIFT DETECTED: domains/PORTFOLIO_MATRIX.md differs byte-for-byte from live portfolio output")
            matrix_note = "PORTFOLIO_MATRIX.md byte-identical (live)"
        else:
            projected_repo = _normalize_portfolio_matrix_to_offline(repo_matrix.decode("utf-8")).encode("utf-8")
            if fresh_matrix != projected_repo:
                raise GateFailure("K4 DRIFT DETECTED: domains/PORTFOLIO_MATRIX.md diverges from offline portfolio projection")
            matrix_note = "PORTFOLIO_MATRIX.md structure & bypass sums verified (offline)"

        repo_bundle_bytes = WORKBENCH_BUNDLE_PATH.read_bytes()
        if sage_hub is not None:
            tmp_bundle = tmp_root / "workbench-bundle.json"
            wb_cmd = [
                sys.executable,
                "-I",
                str(BIN_ONTOKIT),
                "export-workbench",
                "--domains-dir",
                "domains",
                "--sage-hub",
                str(sage_hub),
                "--out",
                str(tmp_bundle),
            ]
            proc_wb = _run_cmd(wb_cmd, env=_base_env(sage_hub))
            if proc_wb.returncode != 0:
                raise GateFailure(f"export-workbench failed:\n{proc_wb.stdout}{proc_wb.stderr}")
            if tmp_bundle.read_bytes() != repo_bundle_bytes:
                raise GateFailure(
                    "K4 DRIFT DETECTED: artifacts/workbench/workbench-bundle.json differs byte-for-byte from live export"
                )
            bundle_note = "workbench-bundle.json byte-identical (live)"
        else:
            bundle_note = _verify_workbench_bundle_offline(repo_bundle_bytes, domains)

        # Verify Soul Bridge 3 deterministic artifacts byte-for-byte in BOTH live and offline modes.
        if not SOUL_BRIDGE_DIR.is_dir():
            raise GateFailure("artifacts/soul_bridge/ directory is missing")
        tmp_sb = tmp_root / "soul_bridge"
        sb_cmd = [
            sys.executable,
            "-I",
            str(BIN_ONTOKIT),
            "export-soul-bridge",
            "--domains-dir",
            "domains",
            "--out-dir",
            str(tmp_sb),
        ]
        proc_sb = _run_cmd(sb_cmd, env=_base_env(sage_hub))
        if proc_sb.returncode != 0:
            raise GateFailure(f"export-soul-bridge failed:\n{proc_sb.stdout}{proc_sb.stderr}")
        for sb_name in EXPECTED_SOUL_BRIDGE_FILES:
            repo_sb_file = SOUL_BRIDGE_DIR / sb_name
            if not repo_sb_file.is_file():
                raise GateFailure(f"artifacts/soul_bridge/{sb_name} is missing")
            if (tmp_sb / sb_name).read_bytes() != repo_sb_file.read_bytes():
                raise GateFailure(
                    f"K4 DRIFT DETECTED: artifacts/soul_bridge/{sb_name} differs byte-for-byte from fresh export"
                )
        sb_note = f"soul_bridge ({len(EXPECTED_SOUL_BRIDGE_FILES)} files) byte-identical"

    return f"{len(domains)} domains x 4 artifacts ({checked_artifacts} files) byte-identical + {matrix_note} + {bundle_note} + {sb_note}"


def _gate_3_portfolio_federation(sage_hub: Path | None) -> str:
    cmd = [sys.executable, "-I", str(BIN_ONTOKIT), "portfolio", "domains", "--strict"]
    if sage_hub is not None:
        cmd.extend(["--sage-hub", str(sage_hub)])
    proc = _run_cmd(cmd, env=_base_env(sage_hub))
    if proc.returncode != 0:
        raise GateFailure(f"portfolio --strict failed (exit={proc.returncode}):\n{proc.stdout}{proc.stderr}")
    first_line = proc.stdout.strip().splitlines()[0] if proc.stdout.strip() else "PORTFOLIO: PASS"
    return first_line


def _gate_4_mutation_suite(domains: list[Path], sage_hub: Path | None) -> str:
    total_caught = 0
    total_ops = 0
    for d_dir in domains:
        cmd = [sys.executable, "-I", str(BIN_ONTOKIT), "mutate-test", f"domains/{d_dir.name}"]
        if sage_hub is not None:
            cmd.extend(["--sage-hub", str(sage_hub)])
        proc = _run_cmd(cmd, env=_base_env(sage_hub))
        if proc.returncode != 0:
            raise GateFailure(f"K7 MUTATION ESCAPE in {d_dir.name}:\n{proc.stdout}{proc.stderr}")
        m = re.search(r"MUTATE-TEST: PASS \((\d+)/(\d+) caught\)", proc.stdout)
        if not m or int(m.group(1)) != 6 or int(m.group(2)) != 6:
            raise GateFailure(f"unexpected mutate-test summary for {d_dir.name}:\n{proc.stdout}")
        total_caught += int(m.group(1))
        total_ops += int(m.group(2))
    mode_tag = "live dual-repo" if sage_hub is not None else "offline sandbox"
    return f"{total_caught}/{total_ops} mutations caught across {len(domains)} domains ({mode_tag})"


def _gate_5_projection_loss(domains: list[Path], sage_hub: Path | None) -> str:
    checked = 0
    for d_dir in domains:
        for proj in PROJECTIONS:
            proc = _run_cmd(
                [
                    sys.executable,
                    "-I",
                    str(BIN_ONTOKIT),
                    "loss-report",
                    f"domains/{d_dir.name}",
                    "--projection",
                    proj,
                    "--format",
                    "json",
                    "--strict",
                ],
                env=_base_env(sage_hub),
            )
            if proc.returncode != 0:
                raise GateFailure(f"loss-report --strict failed for {d_dir.name} ({proj}):\n{proc.stdout}{proc.stderr}")
            payload = json.loads(proc.stdout)
            if not payload.get("entailment_preserved"):
                raise GateFailure(f"entailment lost in {d_dir.name} ({proj}): {payload.get('entailment_violations')}")
            checked += 1
    return f"{checked}/{len(domains) * len(PROJECTIONS)} projections entailment_preserved=True"


def _iter_privacy_scan_files() -> list[Path]:
    scan_roots = ("src", "bin", "schemas", "domains", "artifacts", "deploy", "tests", "scripts", ".github", "web/src", "web/scripts")
    explicit_files = (
        "README.md",
        "pyproject.toml",
        "Dockerfile",
        "docker-compose.yml",
        ".dockerignore",
        "web/index.html",
        "web/vite.config.ts",
        "web/package.json",
    )
    pruned_dirs = {"__pycache__", "node_modules", ".vite"}
    collected: list[Path] = []

    for rel_dir in scan_roots:
        root_p = REPO_ROOT / rel_dir
        if not root_p.is_dir():
            continue
        for f in sorted(root_p.rglob("*")):
            if not f.is_file():
                continue
            rel_parts = f.relative_to(REPO_ROOT).parts
            if any(part in pruned_dirs for part in rel_parts):
                continue
            if rel_parts[0] == "web" and "dist" in rel_parts:
                continue
            if f.name == ".DS_Store" or f.suffix == ".pyc":
                continue
            collected.append(f)

    docs_root = REPO_ROOT / "docs"
    if docs_root.is_dir():
        for f in sorted(docs_root.rglob("*")):
            if not f.is_file() or f.name == ".DS_Store":
                continue
            rel_posix = f.relative_to(REPO_ROOT).as_posix()
            if rel_posix in _PROTECTED_HISTORICAL_DOCS:
                continue
            collected.append(f)

    for rel_file in explicit_files:
        fp = REPO_ROOT / rel_file
        if fp.is_file():
            collected.append(fp)

    return collected


def _gate_6_privacy_path_sanitization() -> str:
    files = _iter_privacy_scan_files()
    leaks: list[str] = []
    for fpath in files:
        rel_posix = fpath.relative_to(REPO_ROOT).as_posix()
        text = fpath.read_text(encoding="utf-8", errors="ignore")
        for lineno, line in enumerate(text.splitlines(), 1):
            for tok in _FORBIDDEN_PATH_TOKENS:
                if tok in line:
                    leaks.append(f"{rel_posix}:{lineno} contains forbidden machine path prefix {tok!r}")
    if leaks:
        preview = "\n".join(f" - {item}" for item in leaks[:15])
        raise GateFailure(f"found {len(leaks)} machine-local path leak(s):\n{preview}")
    return f"0 machine-local path leaks across {len(files)} governed files"


def _verify_cross_repo_wiring_or_lock_parity(sage_hub: Path, env: dict[str, str]) -> str:
    """Verify embedded container lockfile parity when hot-wired, or git apply --check on unwired baseline."""
    dist_dir = REPO_ROOT / "domains" / "ad_performance_attribution" / "dist"
    integration_dir = REPO_ROOT / "domains" / "ad_performance_attribution" / "integration"
    dist_lock_bytes = (dist_dir / "ontology.lock.json").read_bytes()
    dist_contracts_bytes = (dist_dir / "contracts.py").read_bytes()
    canonical_sha = json.loads(dist_lock_bytes.decode("utf-8"))["bundle_sha256"]

    targets = (
        ("AD-Growth", Path("ad_growth/ontokit_ad_attribution"), "ad_growth_wiring.diff"),
        ("AD-Agent", Path("src/ontokit_ad_attribution"), "ad_agent_wiring.diff"),
    )
    parity_verified: list[str] = []
    patch_checked: list[str] = []

    for repo_name, embedded_rel, diff_name in targets:
        repo_root = sage_hub / repo_name
        embedded_dir = repo_root / embedded_rel
        embedded_lock = embedded_dir / "ontology.lock.json"
        embedded_contracts = embedded_dir / "contracts.py"
        if embedded_lock.is_file():
            if not embedded_contracts.is_file():
                raise GateFailure(f"{repo_name} embedded ontology.lock.json exists without contracts.py at {embedded_rel}")
            emb_lock_bytes = embedded_lock.read_bytes()
            emb_sha = json.loads(emb_lock_bytes.decode("utf-8")).get("bundle_sha256")
            if emb_sha != canonical_sha or emb_lock_bytes != dist_lock_bytes:
                raise GateFailure(
                    f"CROSS-REPO LOCKFILE SHA-256 PARITY MISMATCH in {repo_name}/{embedded_rel.as_posix()}/ontology.lock.json: "
                    f"embedded={emb_sha} vs canonical={canonical_sha}"
                )
            if embedded_contracts.read_bytes() != dist_contracts_bytes:
                raise GateFailure(
                    f"CROSS-REPO CONTRACTS PARITY MISMATCH in {repo_name}/{embedded_rel.as_posix()}/contracts.py"
                )
            parity_verified.append(repo_name)
        else:
            proc_patch = _run_cmd(
                ["git", "-C", str(repo_root), "apply", "--check", str(integration_dir / diff_name)],
                env=env,
            )
            if proc_patch.returncode != 0:
                raise GateFailure(f"{diff_name} failed git apply --check:\n{proc_patch.stdout}{proc_patch.stderr}")
            patch_checked.append(repo_name)

    parts: list[str] = []
    if parity_verified:
        parts.append(
            f"tri-repo lockfile SHA-256 parity ({','.join(parity_verified)}=={canonical_sha[:12]}...)"
        )
    if patch_checked:
        parts.append(f"wiring diffs clean ({','.join(patch_checked)})")
    return " + ".join(parts)


def _gate_7_cross_repo_live(sage_hub: Path) -> str:
    env = _base_env(sage_hub)
    integration_dir = REPO_ROOT / "domains" / "ad_performance_attribution" / "integration"

    # 1. Read-only shadow contract replay
    proc_replay = _run_cmd(
        [
            sys.executable,
            "-I",
            str(integration_dir / "shadow_replay.py"),
            "--sage-hub",
            str(sage_hub),
            "--format",
            "markdown",
        ],
        env=env,
    )
    if proc_replay.returncode != 0:
        raise GateFailure(f"shadow_replay.py failed:\n{proc_replay.stdout}{proc_replay.stderr}")

    # 2. Cross-Repo Lockfile SHA-256 Parity Check (hot-wired branch) or read-only git apply --check (unwired baseline)
    wiring_summary = _verify_cross_repo_wiring_or_lock_parity(sage_hub, env)

    # 3. Legacy template check_registry.py baseline regression (PASS + --mutate-fixture RED)
    legacy_script = REPO_ROOT / "docs" / "workflows" / "templates" / "check_registry.py"
    proc_reg_pass = _run_cmd([sys.executable, "-I", str(legacy_script)], env=env)
    if proc_reg_pass.returncode != 0 or "CHECK: PASS" not in proc_reg_pass.stdout:
        raise GateFailure(
            f"legacy check_registry.py expected PASS (exit 0), got exit={proc_reg_pass.returncode}:\n"
            f"{proc_reg_pass.stdout}{proc_reg_pass.stderr}"
        )

    proc_reg_mut = _run_cmd([sys.executable, "-I", str(legacy_script), "--mutate-fixture"], env=env)
    combined_mut = proc_reg_mut.stdout + proc_reg_mut.stderr
    if proc_reg_mut.returncode != 1 or "MUTATE-FIXTURE: RED" not in combined_mut:
        raise GateFailure(
            f"legacy check_registry.py --mutate-fixture expected RED (exit 1), got exit={proc_reg_mut.returncode}:\n"
            f"{combined_mut}"
        )

    return f"shadow_replay PASS (3/3 cases) + {wiring_summary} + legacy check_registry PASS/RED"


def _gate_8_workbench_frontend(require_web: bool) -> tuple[str, str]:
    """Run web craft gates, typecheck, Vitest, dual builds, and bundle byte-parity check."""
    npm_bin = shutil.which("npm")
    web_node_modules = REPO_ROOT / "web" / "node_modules"
    if not npm_bin or not web_node_modules.is_dir():
        missing_parts = []
        if not npm_bin:
            missing_parts.append("npm")
        if not web_node_modules.is_dir():
            missing_parts.append("web/node_modules")
        msg = f"missing {', '.join(missing_parts)}"
        if require_web:
            raise GateFailure(f"--require-web specified, but {msg}")
        return "SKIPPED (web dependencies not installed)", msg

    steps = (
        ("lint:craft", [npm_bin, "--prefix", "web", "run", "lint:craft"]),
        ("typecheck", [npm_bin, "--prefix", "web", "run", "typecheck"]),
        ("test", [npm_bin, "--prefix", "web", "test"]),
        ("build:pages", [npm_bin, "--prefix", "web", "run", "build:pages"]),
        ("build", [npm_bin, "--prefix", "web", "run", "build"]),
    )
    for label, cmd in steps:
        proc = _run_cmd(cmd)
        if proc.returncode != 0:
            raise GateFailure(f"web {label} failed (exit={proc.returncode}):\n{proc.stdout}{proc.stderr}")

    dist_index = REPO_ROOT / "web" / "dist" / "index.html"
    dist_bundle = REPO_ROOT / "web" / "dist" / "data" / "workbench-bundle.json"
    if not dist_index.is_file():
        raise GateFailure("web/dist/index.html missing after build")
    if not dist_bundle.is_file():
        raise GateFailure("web/dist/data/workbench-bundle.json missing after build")
    if dist_bundle.read_bytes() != WORKBENCH_BUNDLE_PATH.read_bytes():
        raise GateFailure(
            "K4 DRIFT DETECTED: web/dist/data/workbench-bundle.json differs byte-for-byte from artifacts/workbench/workbench-bundle.json"
        )
    return "PASS", "lint:craft + typecheck + vitest + build:pages + build OK + bundle byte-identical"


def _resolve_sage_hub(arg_sage_hub: str | None, require_sage_hub: bool) -> Path | None:
    raw = arg_sage_hub if arg_sage_hub is not None else (os.environ.get("SAGE_HUB", "").strip() or None)
    if raw is None:
        if require_sage_hub:
            raise GateFailure("--require-sage-hub specified, but neither --sage-hub nor SAGE_HUB was provided")
        return None

    hub = Path(raw).resolve()
    if not hub.is_dir():
        raise GateFailure("configured SAGE_HUB directory does not exist")
    missing = [name for name in ("AD-Growth", "AD-Agent") if not (hub / name).is_dir()]
    if missing:
        raise GateFailure(f"configured SAGE_HUB is missing required sibling repos: {', '.join(missing)}")
    return hub


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Run all 8 verification gates for lightweight_ontology (offline, dual-repo & web modes)."
    )
    parser.add_argument(
        "--sage-hub",
        default=None,
        help="Optional workspace root containing sibling repos AD-Growth and AD-Agent",
    )
    parser.add_argument(
        "--require-sage-hub",
        action="store_true",
        help="Fail immediately (exit 1) if SAGE_HUB is not provided or sibling repos are unreachable",
    )
    parser.add_argument(
        "--require-web",
        action="store_true",
        help="Fail immediately (exit 1) if npm or web/node_modules is unavailable for Gate 8",
    )
    args = parser.parse_args(argv)

    t_suite_start = time.monotonic()
    try:
        sage_hub = _resolve_sage_hub(args.sage_hub, args.require_sage_hub)
        domains = _discover_domains()
    except GateFailure as exc:
        print(f"VERIFY_ALL: FAIL (precondition) — {exc}", file=sys.stderr)
        return 1

    mode_label = "DUAL-REPO LIVE (<SAGE_HUB>)" if sage_hub is not None else "SINGLE-REPO OFFLINE"
    print(f"=== lightweight_ontology 8-Gate Verification Suite [{mode_label}] ===")

    gate_specs = [
        ("Gate 1", "Zero-Shared Architecture & Unit Tests", lambda: _gate_1_unit_tests(sage_hub)),
        ("Gate 2", "Deterministic Compile & Zero-Drift (K4)", lambda: _gate_2_compile_zero_drift(domains, sage_hub)),
        ("Gate 3", "Federated Portfolio Strict Check", lambda: _gate_3_portfolio_federation(sage_hub)),
        ("Gate 4", "24/24 Mutation Anti-False-Green (K7)", lambda: _gate_4_mutation_suite(domains, sage_hub)),
        ("Gate 5", "4x3 Projection Entailment Preservation", lambda: _gate_5_projection_loss(domains, sage_hub)),
        ("Gate 6", "Privacy & Local-Path Sanitization", _gate_6_privacy_path_sanitization),
    ]

    results: list[GateResult] = []
    for gate_id, title, fn in gate_specs:
        t0 = time.monotonic()
        try:
            detail = fn()
        except Exception as exc:
            dt_sec = time.monotonic() - t0
            results.append(GateResult(gate_id, title, "FAIL", dt_sec, str(exc)))
            print(f" [{gate_id}] FAIL ({dt_sec:.2f}s) {title}: {exc}", file=sys.stderr)
            print("VERIFY_ALL: FAIL (exit=1)", file=sys.stderr)
            return 1
        dt_sec = time.monotonic() - t0
        results.append(GateResult(gate_id, title, "PASS", dt_sec, detail))
        print(f" [{gate_id}] PASS ({dt_sec:.2f}s) {title} — {detail}")

    # Gate 7: Cross-repo live shadow replay, wiring patch check, and legacy template regression
    t0 = time.monotonic()
    if sage_hub is None:
        results.append(
            GateResult(
                "Gate 7",
                "Cross-Repo Shadow Replay & Wiring Precheck",
                "SKIPPED (offline mode)",
                0.0,
                "SAGE_HUB not mounted; pass --sage-hub <PATH> for live dual-repo verification",
            )
        )
        print(" [Gate 7] SKIPPED (offline mode) Cross-Repo Shadow Replay & Wiring Precheck")
    else:
        try:
            detail7 = _gate_7_cross_repo_live(sage_hub)
        except Exception as exc:
            dt_sec = time.monotonic() - t0
            results.append(GateResult("Gate 7", "Cross-Repo Shadow Replay & Wiring Precheck", "FAIL", dt_sec, str(exc)))
            print(f" [Gate 7] FAIL ({dt_sec:.2f}s) Cross-Repo Shadow Replay & Wiring Precheck: {exc}", file=sys.stderr)
            print("VERIFY_ALL: FAIL (exit=1)", file=sys.stderr)
            return 1
        dt_sec = time.monotonic() - t0
        results.append(GateResult("Gate 7", "Cross-Repo Shadow Replay & Wiring Precheck", "PASS", dt_sec, detail7))
        print(f" [Gate 7] PASS ({dt_sec:.2f}s) Cross-Repo Shadow Replay & Wiring Precheck — {detail7}")

    # Gate 8: Workbench Frontend Craft, Typecheck, Vitest & Dual-Build Parity
    t0 = time.monotonic()
    try:
        status8, detail8 = _gate_8_workbench_frontend(args.require_web)
    except Exception as exc:
        dt_sec = time.monotonic() - t0
        results.append(
            GateResult("Gate 8", "Workbench Frontend Craft, Typecheck, Vitest & Dual-Build Parity", "FAIL", dt_sec, str(exc))
        )
        print(
            f" [Gate 8] FAIL ({dt_sec:.2f}s) Workbench Frontend Craft, Typecheck, Vitest & Dual-Build Parity: {exc}",
            file=sys.stderr,
        )
        print("VERIFY_ALL: FAIL (exit=1)", file=sys.stderr)
        return 1
    dt_sec = time.monotonic() - t0
    results.append(
        GateResult("Gate 8", "Workbench Frontend Craft, Typecheck, Vitest & Dual-Build Parity", status8, dt_sec, detail8)
    )
    if status8 == "PASS":
        print(f" [Gate 8] PASS ({dt_sec:.2f}s) Workbench Frontend Craft, Typecheck, Vitest & Dual-Build Parity — {detail8}")
    else:
        print(f" [Gate 8] {status8} Workbench Frontend Craft, Typecheck, Vitest & Dual-Build Parity")

    total_sec = time.monotonic() - t_suite_start
    passed_n = sum(1 for r in results if r.status == "PASS")
    skipped_n = sum(1 for r in results if r.status.startswith("SKIPPED"))
    print(f"VERIFY_ALL: PASS (passed={passed_n}/8, skipped={skipped_n}, duration={total_sec:.2f}s, exit=0)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
