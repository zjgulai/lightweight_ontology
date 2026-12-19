"""AST import-graph proof of the Zero-Shared-Logic Invariant (K7 defense)."""
from __future__ import annotations

import ast
import sys
import unittest
from pathlib import Path

SRC_ROOT = Path(__file__).resolve().parents[1] / "src" / "ontokit"


def _direct_imports(py_file: Path) -> tuple[set[str], set[str]]:
    """Return (internal ontokit.* modules, top-level external/stdlib modules)."""
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    internal: set[str] = set()
    top_levels: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                top_levels.add(alias.name.split(".")[0])
                if alias.name == "ontokit" or alias.name.startswith("ontokit."):
                    internal.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level > 0:
                # Relative import inside ontokit package
                mod = f"ontokit.{node.module}" if node.module else "ontokit"
                internal.add(mod)
                top_levels.add("ontokit")
            elif node.module:
                top_levels.add(node.module.split(".")[0])
                if node.module == "ontokit" or node.module.startswith("ontokit."):
                    internal.add(node.module)
    return internal, top_levels


def _build_internal_graph() -> dict[str, set[str]]:
    graph: dict[str, set[str]] = {}
    for py_file in sorted(SRC_ROOT.glob("*.py")):
        mod_name = "ontokit" if py_file.stem == "__init__" else f"ontokit.{py_file.stem}"
        internal, _ = _direct_imports(py_file)
        # Normalize to module level (e.g. ontokit.schema)
        normalized = set()
        for target in internal:
            parts = target.split(".")
            normalized.add(".".join(parts[:2]) if len(parts) >= 2 else parts[0])
        graph[mod_name] = normalized
    return graph


def _transitive_closure(graph: dict[str, set[str]], start: str) -> set[str]:
    visited: set[str] = set()
    stack = [start]
    while stack:
        cur = stack.pop()
        if cur in visited:
            continue
        visited.add(cur)
        for nxt in graph.get(cur, set()):
            if nxt not in visited:
                stack.append(nxt)
    return visited


class TestZeroSharedLogicInvariant(unittest.TestCase):
    def test_compiler_and_independent_checker_share_zero_internal_modules(self) -> None:
        graph = _build_internal_graph()
        compiler_closure = _transitive_closure(graph, "ontokit.compiler")
        checker_closure = _transitive_closure(graph, "ontokit.independent_checker")
        intersection = compiler_closure & checker_closure
        self.assertEqual(
            intersection,
            set(),
            f"Zero-Shared-Logic violation: compiler={compiler_closure} & checker={checker_closure} share {intersection}",
        )
        self.assertEqual(compiler_closure, {"ontokit.compiler", "ontokit.schema"})
        self.assertEqual(checker_closure, {"ontokit.independent_checker", "ontokit.ast_probes"})

    def test_ast_probes_uses_only_python_stdlib(self) -> None:
        internal, top_levels = _direct_imports(SRC_ROOT / "ast_probes.py")
        self.assertEqual(internal, set(), f"ast_probes.py must have zero internal imports, got {internal}")
        non_stdlib = top_levels - set(sys.stdlib_module_names)
        self.assertEqual(non_stdlib, set(), f"ast_probes.py must use only stdlib, got {non_stdlib}")


if __name__ == "__main__":
    unittest.main()
