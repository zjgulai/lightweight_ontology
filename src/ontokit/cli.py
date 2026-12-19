"""Unified CLI entrypoint for ontokit (7 subcommands, deterministic 0/1/2 exit codes)."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from ontokit import __version__
from ontokit.blast_radius import BlastRadiusError, analyze_blast_radius, format_blast_radius
from ontokit.compiler import CompileError, compile_domain
from ontokit.independent_checker import check_domain
from ontokit.loss_report import VALID_PROJECTIONS, LossReportError, compute_loss_report, format_loss_report
from ontokit.mutate_runner import run_mutation_suite
from ontokit.portfolio import check_portfolio
from ontokit.scaffolder import ScaffoldError, scaffold_domain


_REPO_ROOT = Path(__file__).resolve().parents[2]


def _display_rel_path(target: Path | str) -> str:
    resolved = Path(target).resolve()
    for base in (_REPO_ROOT, Path.cwd().resolve()):
        try:
            return resolved.relative_to(base).as_posix() or "."
        except ValueError:
            continue
    return Path(target).as_posix()


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="ontokit",
        description="Zero-trust lightweight ontology microkernel CLI (exit codes: 0=pass, 1=violation, 2=precondition unmet).",
    )
    parser.add_argument("--version", action="version", version=f"ontokit {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    p_compile = sub.add_parser("compile", help="Compile domain.yaml into <domain_dir>/dist/ artifacts")
    p_compile.add_argument("domain_dir", help="Path to domain directory containing domain.yaml")
    p_compile.add_argument("--out-dir", default=None, help="Optional custom output directory (default: <domain_dir>/dist)")
    p_compile.add_argument("--check-diff", action="store_true", help="Verify existing dist/ matches fresh compilation without writing")

    p_check = sub.add_parser("check", help="Run zero-shared-logic independent verification")
    p_check.add_argument("domain_dir", help="Path to domain directory containing domain.yaml")
    p_check.add_argument("--sage-hub", default=None, help="Path to SAGE_HUB workspace root for cross-repo AST/conflict probes")
    p_check.add_argument("--strict", action="store_true", help="Promote warnings (e.g. pinned_line drift) to errors")

    p_blast = sub.add_parser("blast-radius", help="Analyze static downstream blast radius of an ontology item")
    p_blast.add_argument("domain_dir", help="Path to domain directory containing domain.yaml")
    p_blast.add_argument("--item", required=True, help="Item ID to analyze")
    p_blast.add_argument("--format", choices=("markdown", "json"), default="markdown", help="Output format")

    p_loss = sub.add_parser("loss-report", help="Compute projection loss & entailment preservation report")
    p_loss.add_argument("domain_dir", help="Path to domain directory containing domain.yaml")
    p_loss.add_argument("--projection", required=True, choices=VALID_PROJECTIONS, help="Target projection surface")
    p_loss.add_argument("--format", choices=("markdown", "json"), default="markdown", help="Output format")
    p_loss.add_argument("--strict", action="store_true", help="Exit 1 if entailment_preserved is false")

    p_mut = sub.add_parser("mutate-test", help="Run 6 built-in mutation operators against independent_checker")
    p_mut.add_argument("domain_dir", help="Path to domain directory containing domain.yaml and dist/")
    p_mut.add_argument("--sage-hub", default=None, help="Optional path to SAGE_HUB workspace root")

    p_scaf = sub.add_parser("scaffold", help="Generate a new domain.yaml skeleton for a DomainQualifierProfile")
    p_scaf.add_argument("new_domain_id", help="Lowercase slug for the new domain")
    p_scaf.add_argument(
        "--profile",
        required=True,
        choices=(
            "ad_performance_attribution",
            "compliance_sku_qualification",
            "affiliate_brand_guard",
            "omnichannel_margin_inventory",
            "custom",
        ),
        help="Built-in DomainQualifierProfile or custom",
    )
    p_scaf.add_argument("--out-dir", default="domains", help="Parent directory for the generated domain (default: domains)")

    p_port = sub.add_parser("portfolio", help="Verify federated multi-domain portfolio invariants and emit maturity matrix")
    p_port.add_argument("domains_root", help="Root directory containing <domain_id>/domain.yaml subdirectories")
    p_port.add_argument("--sage-hub", default=None, help="Optional path to SAGE_HUB workspace root")
    p_port.add_argument("--strict", action="store_true", help="Promote warnings (e.g. pinned_line drift) to errors")
    p_port.add_argument("--out", default=None, help="Optional path to write federated PORTFOLIO_MATRIX.md")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "compile":
        try:
            res = compile_domain(args.domain_dir, out_dir=args.out_dir, check_diff=args.check_diff)
        except FileNotFoundError as exc:
            print(f"PRECONDITION_UNMET: {exc}", file=sys.stderr)
            return 2
        except CompileError as exc:
            print(f"COMPILE_ERROR: {exc}", file=sys.stderr)
            return 1
        print(f"COMPILE: PASS domain={res.domain_id} bundle_sha256={res.bundle_sha256}")
        print(
            f" dist_dir={_display_rel_path(res.dist_dir)} "
            f"blockers={len(res.todo_confirm_blockers)} summary={res.epistemic_summary}"
        )
        return 0

    if args.command == "check":
        report = check_domain(args.domain_dir, sage_hub=args.sage_hub, strict=args.strict)
        for line in report.format_lines():
            print(line)
        return report.exit_code

    if args.command == "blast-radius":
        try:
            report = analyze_blast_radius(args.domain_dir, args.item)
        except FileNotFoundError as exc:
            print(f"PRECONDITION_UNMET: {exc}", file=sys.stderr)
            return 2
        except BlastRadiusError as exc:
            print(f"BLAST_RADIUS_ERROR: {exc}", file=sys.stderr)
            return 1
        print(format_blast_radius(report, fmt=args.format))
        return 0

    if args.command == "loss-report":
        try:
            report = compute_loss_report(args.domain_dir, args.projection)
        except FileNotFoundError as exc:
            print(f"PRECONDITION_UNMET: {exc}", file=sys.stderr)
            return 2
        except LossReportError as exc:
            print(f"LOSS_REPORT_ERROR: {exc}", file=sys.stderr)
            return 1
        print(format_loss_report(report, fmt=args.format))
        if args.strict and not report["entailment_preserved"]:
            return 1
        return 0

    if args.command == "mutate-test":
        report = run_mutation_suite(args.domain_dir, sage_hub=args.sage_hub)
        for line in report.format_lines():
            print(line)
        return report.exit_code

    if args.command == "scaffold":
        try:
            yaml_path = scaffold_domain(args.new_domain_id, args.profile, out_dir=args.out_dir)
        except ScaffoldError as exc:
            print(f"SCAFFOLD_ERROR: {exc}", file=sys.stderr)
            return 1
        print(f"SCAFFOLD: PASS created={_display_rel_path(yaml_path)}")
        return 0

    if args.command == "portfolio":
        report = check_portfolio(
            args.domains_root,
            sage_hub=args.sage_hub,
            strict=args.strict,
            out_path=args.out,
        )
        for line in report.format_lines():
            print(line)
        return report.exit_code

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
