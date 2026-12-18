"""口径注册表起步校验：条目完整性 + 常量引用一致性。

纯标准库 + 项目已有 PyYAML（AD-Growth/uv.lock:1014）、pytest（requirements.txt:13）。
用法（先设 SAGE_HUB=包含 AD-Agent 与 AD-Growth 的工作区根目录）：
  SAGE_HUB=/path/to/workspace python -I check_registry.py                     # 检查
  SAGE_HUB=/path/to/workspace python -I check_registry.py --mutate-fixture    # 门禁自证：把错配注入内存副本，必须 exit 1
  SAGE_HUB=/path/to/workspace pytest check_registry.py                       # 接 CI（test_check / test_gate_audible）
只读：不写两仓任何文件，不 import 两仓代码（AST 常量解析只读源码文本）。
"""
from __future__ import annotations

import argparse
import ast
import copy
import json
import os
import re
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
# 设 SAGE_HUB 指向包含 AD-Agent / AD-Growth 两个仓库的工作区根目录
_SAGE_HUB = os.environ.get("SAGE_HUB")
if not _SAGE_HUB:
    raise SystemExit("请设置环境变量 SAGE_HUB 指向包含 AD-Agent 与 AD-Growth 的工作区根目录后重跑")
SAGE_HUB = Path(_SAGE_HUB)
AGENT = SAGE_HUB / "AD-Agent"
GROWTH = SAGE_HUB / "AD-Growth"
PS = GROWTH / "ad_growth/parameter_schema.py"
CONFLICTS = AGENT / "docs/knowledge/ad-agent-qa/CONFLICTS.md"
TERMS = AGENT / "docs/knowledge/ad-agent-qa/graph/schema/terms.json"
RULES = AGENT / "docs/knowledge/ad-agent-qa/graph/schema/rules.json"

REQUIRED = (
    "id", "definition", "numerator", "denominator", "unit", "currency",
    "tax_included", "attribution_window", "owner", "definition_ref",
    "source_ref", "registry_ref", "conflict_flags",
)
REF_RE = re.compile(r"^(ad:term:[a-z0-9-]+|ad:rule:[a-z0-9-]+|CONFLICTS#C\d+)$")
# economics.py 里真实出现的派生量名，不是 cfg 键，但允许出现在 definition 文本中
KNOWN_DERIVED = {
    "effective_aov_usd", "effective_margin_pct", "max_cac_rmb_ceo",
    "amazon_halo_multiplier", "full_caliber_cac_rmb", "expected_180d_ltv_rmb",
    "proposed_discount_pct", "tcpl_anchor_usd", "ad_stop_loss_roas_2d",
    "caliber_exec_usd",
}
# economics.py / causal_incrementality.py 的真实 channel 枚举值，非 cfg 键
KNOWN_CHANNELS = {"shopify_dtc", "tiktok_shop", "amazon_halo", "amazon_ppc", "meta_scaling"}


def _const(node: ast.AST):
    """只读地把 AST 字面量节点还原成 Python 值（不执行源码）。"""
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, (ast.List, ast.Tuple)):
        return [_const(x) for x in node.elts]
    if isinstance(node, ast.Dict):
        return {_const(k): _const(v) for k, v in zip(node.keys, node.values)}
    raise ValueError(f"unexpected AST node: {type(node).__name__}")


def load_embedded_yaml(name: str) -> dict:
    """起步工件是带元信息头的 Markdown，YAML 在 ```yaml 代码块内。"""
    text = (HERE / name).read_text(encoding="utf-8")
    blocks = re.findall(r"```yaml\n(.*?)\n```", text, re.S)
    if len(blocks) != 1:
        raise ValueError(f"{name}: expected 1 yaml block, got {len(blocks)}")
    return yaml.safe_load(blocks[0])


def schema_entries() -> dict[str, dict]:
    tree = ast.parse(PS.read_text(encoding="utf-8"))
    node = next(
        n for n in tree.body
        if isinstance(n, ast.AnnAssign) and getattr(n.target, "id", "") == "PARAMETER_SCHEMA"
    )
    return {d["key"]: d for d in _const(node.value)}


def key_lines() -> dict[str, int]:
    return {
        m.group(1): i + 1
        for i, line in enumerate(PS.read_text(encoding="utf-8").splitlines())
        if (m := re.search(r'"key": "([^"]+)"', line))
    }


def ad_agent_vocabulary() -> tuple[set[str], set[str], set[str]]:
    cids = set(re.findall(r"^\| (C\d+) \|", CONFLICTS.read_text(encoding="utf-8"), re.M))
    terms = {t["id"] for t in json.loads(TERMS.read_text(encoding="utf-8"))["terms"]}
    rules = set()
    for line in RULES.read_text(encoding="utf-8").splitlines():
        try:
            obj = json.loads(line.strip().rstrip(","))
        except ValueError:
            continue
        if isinstance(obj, dict) and isinstance(obj.get("id"), str):
            rules.add(obj["id"])
    return cids, terms, rules


def check(snapshot: dict | None = None) -> list[str]:
    """返回违规列表；空 = 通过。snapshot 仅供 --mutate-fixture 注入内存破损。"""
    reg = copy.deepcopy(load_embedded_yaml("registry-items.md"))
    obj = load_embedded_yaml("platform-objects.md")
    if snapshot:
        reg["items"][0]["registry_ref"] = snapshot["bad_ref"]
        reg["items"][1]["definition_ref"] = snapshot["bad_definition_ref"]
    errors: list[str] = []

    items = reg["items"]
    if reg["asof"] != obj["asof"]:
        errors.append("asof 不一致")
    if reg["real_items_count"] != len(items):
        errors.append(f"registry real_items_count={reg['real_items_count']} != len(items)={len(items)}")
    if obj["real_items_count"] != len(obj["mapping"]):
        errors.append(f"platform real_items_count={obj['real_items_count']} != len(mapping)={len(obj['mapping'])}")

    ids = [i.get("id") for i in items]
    for dup in sorted({x for x in ids if ids.count(x) > 1}):
        errors.append(f"重复 id: {dup}")

    schema = schema_entries()
    kl = key_lines()
    cids, terms, rules = ad_agent_vocabulary()
    vocab = terms | rules | {f"CONFLICTS#{c}" for c in cids}
    line_counts: dict[str, int] = {}

    for i in items:
        item_id = i.get("id", "<no-id>")
        for field in REQUIRED:
            if field not in i or i[field] is None or i[field] == "":
                errors.append(f"{item_id}: 缺字段 {field}")
        if not isinstance(i.get("conflict_flags"), list):
            errors.append(f"{item_id}: conflict_flags 非数组")
        ref = str(i.get("registry_ref", ""))
        if not REF_RE.match(ref):
            errors.append(f"{item_id}: registry_ref 语法不符三类: {ref}")
        elif ref not in vocab:
            errors.append(f"{item_id}: registry_ref 悬空: {ref}")
        for r in re.findall(r"C\d+", str(i.get("source_ref", ""))):
            if r not in cids:
                errors.append(f"{item_id}: source_ref 的 {r} 在 CONFLICTS.md 不存在")
        dref = str(i.get("definition_ref", ""))
        m = re.match(r"^(.+):(\d+)$", dref)
        if not m:
            errors.append(f"{item_id}: definition_ref 格式不是 路径:行号: {dref}")
        else:
            path, lineno = m.group(1), int(m.group(2))
            p = Path(path)
            if not p.is_absolute():
                p = SAGE_HUB / p
            if not p.is_file():
                errors.append(f"{item_id}: definition_ref 文件不存在: {path}")
            else:
                if path not in line_counts:
                    line_counts[path] = len(p.read_text(encoding="utf-8").splitlines())
                if lineno > line_counts[path]:
                    errors.append(f"{item_id}: definition_ref 行号越界: {dref}")
        if item_id in schema:
            if kl.get(item_id) != (int(m.group(2)) if m else 0):
                errors.append(f"{item_id}: definition_ref 行号与 parameter_schema.py:{kl.get(item_id)} 不符")
            if i.get("source_ref") != schema[item_id]["source"]:
                errors.append(f"{item_id}: source_ref 与 parameter_schema.py 的 source 不符")
            if str(i.get("unit")) != str(schema[item_id]["unit"]):
                errors.append(f"{item_id}: unit 与 parameter_schema.py 不符")
            if isinstance(i.get("threshold"), (int, float)) and float(i["threshold"]) != float(schema[item_id]["default"]):
                errors.append(f"{item_id}: threshold 与 parameter_schema.py 的 default 不符")
        # 常量引用一致性：definition 文本里出现的 cfg 风格键名必须真实存在
        for key in set(re.findall(r"\b[a-z][a-z0-9_]{3,}\b", str(i.get("definition", "")))):
            if re.fullmatch(r"(ceo|shopify|tiktok|amazon|g\d|evergreen|dedup|stream|tcpl|min_inventory|scaling|graduation|learning|cooldown|stoploss)_[a-z0-9_]+", key):
                if key not in schema and key not in KNOWN_DERIVED and key not in KNOWN_CHANNELS:
                    errors.append(f"{item_id}: definition 引用了未知常量名 {key}")

    for row in obj["mapping"]:
        for field in ("platform", "granularity", "platform_term", "internal_term", "ref"):
            if not row.get(field):
                errors.append(f"platform-objects 缺字段 {field}: {row}")
        m = re.match(r"^(.+):(\d+)$", str(row.get("ref", "")))
        if m:
            rp = Path(m.group(1))
            if not rp.is_absolute():
                rp = SAGE_HUB / rp
            if not rp.is_file():
                errors.append(f"platform-objects ref 文件不存在: {m.group(1)}")
    return errors


def test_check() -> None:
    assert check() == []


def test_gate_audible() -> None:
    """门禁自证会响：注入悬空 ref 与错行号后必须报错（方案 §6 信号 4）。"""
    errs = check({"bad_ref": "CONFLICTS#C999", "bad_definition_ref": f"{PS}:99999"})
    assert any("悬空" in e for e in errs)
    assert any("行号" in e for e in errs)


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--mutate-fixture", action="store_true", help="注入内存错配，验证门禁必红")
    a = p.parse_args()
    if a.mutate_fixture:
        errs = check({"bad_ref": "CONFLICTS#C999", "bad_definition_ref": f"{PS}:99999"})
        print("MUTATE-FIXTURE:", "RED (expected)" if errs else "GREEN (BUG: 门禁空转)")
        for e in errs:
            print(" -", e)
        return 1 if errs else 0
    errs = check()
    print("CHECK:", "PASS" if not errs else f"FAIL ({len(errs)})")
    for e in errs:
        print(" -", e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
