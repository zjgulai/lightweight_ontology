---
title: ontokit 微内核与零信任编译/校验架构施工规范
doc_type: architecture
module: ontology
topic: ontokit-microkernel-spec
status: stable
created: 2026-12-19
updated: 2026-12-19
owner: self
source: human+ai
---

# `ontokit` 微内核与零信任编译/校验架构施工规范

> **定位**：本文是 Wave 3 编写 `ontokit` Python 包的精确施工蓝图。严格遵循 KISS、SOLID 与「零代码共享（Zero-Shared-Logic）」铁律；配套输入契约见 [`schemas/ontokit-domain-v1.schema.json`](../../schemas/ontokit-domain-v1.schema.json)，落地流程见 [`docs/workflows/lightweight-ontology-sop-v4.md`](../workflows/lightweight-ontology-sop-v4.md)。

---

## 1. 仓库目标目录拓扑（Wave 3 落地形态）

`[架构裁决]` 既有基线目录（`docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md`、`docs/workflows/lightweight-ontology-sop-stable.md`、`docs/workflows/templates/`）保持原位不动；`ontokit` 工程源码与受控编译产物以增量目录叠加：

```text
lightweight_ontology/
├── pyproject.toml                           # 包元数据、ontokit CLI 入口、最小依赖（PyYAML, pydantic, jsonschema）
├── bin/
│   └── ontokit                              # 免安装薄入口（兼容 python3 -I ./bin/ontokit，注入仓库 src/）
├── schemas/
│   └── ontokit-domain-v1.schema.json        # Draft 2020-12 五元组契约 Schema（编译器与独立校验器的唯一公共契约）
├── src/
│   └── ontokit/
│       ├── __init__.py                      # __version__
│       ├── __main__.py                      # `python3 -m ontokit` 模块入口
│       ├── schema.py                        # 【编译核】Pydantic v2 强类型领域模型与四大 Profile 枚举表
│       ├── compiler.py                      # 【编译核】确定性编译器：domain.yaml → <domain_dir>/dist/{ontology.lock.json, contracts.py, mcp_resources.json, DICTIONARY.md}
│       ├── ast_probes.py                    # 【校验核】100% 标准库只读 AST/JSON Pointer/Markdown/旁路探针（零 ontokit.* import）
│       ├── independent_checker.py           # 【校验核】零共享独立校验器：仅用 stdlib + yaml + jsonschema + ast_probes，与编译核传递 import 交集 = ∅
│       ├── blast_radius.py                  # 变更影响爆炸半径分析器（实体→口径→策略→门禁→源码绑定依赖图）
│       ├── loss_report.py                   # 降维投影损耗统计器（guest_public / bot_prompt / mcp_compact）
│       ├── mutate_runner.py                 # 6 类内置变异算子自证引擎（调用真实 independent_checker，零 sys.exit 替身）
│       ├── portfolio.py                     # 联邦式多域组合校验与企业全域本体资产总表生成器（零编译核共享依赖）
│       ├── scaffolder.py                    # 新业务域脚手架生成器（按四大 Profile 生成即编即验 domain.yaml 骨架）
│       └── cli.py                           # argparse/subcommand CLI 路由（7 大子命令与 0/1/2 退出码统一映射）
├── domains/
│   └── <domain_id>/
│       ├── domain.yaml                      # 五元组领域契约源文件
│       └── dist/                            # 受 Git 追踪的确定性编译产物（.gitignore 仅锚定根 /dist/，不忽略 domains/*/dist/）
│           ├── ontology.lock.json           # Canonical JSON 锁文件（含 bundle_sha256 & 逐条 item_sha256）
│           ├── contracts.py                 # 100% 纯标准库消费端运行时绑定与 _provenance 回执模块
│           ├── mcp_resources.json           # 派生只读 MCP 资源载荷（ontology://<domain_id>/{calibers,policies,crosswalks,action-gates}）
│           └── DICTIONARY.md                # 派生人读语义字典（带「勿手改」头注）
└── tests/
    ├── test_zero_shared_logic.py            # AST import 图硬断言：守卫编译核 ∩ 校验核 == ∅
    ├── test_compile_and_contracts.py        # scaffold→compile、纯标准库 contracts.py 验签 Fail-Closed 与 _provenance 单测
    ├── test_independent_checker_and_probes.py # 沙箱双仓探针、bool 陷阱、多行 JSON、主题错配、TODO 锁与 exit 2 单测
    └── test_cli_commands.py                 # 6 大 CLI 子命令与 `python3 -I ./bin/ontokit` 端到端测试
```

---

## 2. 零代码共享铁律（Zero-Shared-Logic Invariant）

`[架构裁决]` 为根除「编译器有 bug、校验器复用了同一段 bug 代码导致双向假绿」的结构性风险（对应 K7 防伪），强制执行物理模块隔离：

1. **禁止导入红线**：编译侧模块（`schema.py`、`compiler.py`）与独立校验侧模块（`independent_checker.py`、`ast_probes.py`）在 `ontokit.*` 内部的**传递 import 交集必须严格为空集（`∅`）**，严禁提取共享 `utils.py` 让两侧同时导入。
2. **允许依赖白名单**：`ast_probes.py` 仅允许导入 Python 标准库（零 `ontokit.*` import）；`independent_checker.py` 仅允许导入 Python 标准库、`yaml`、`jsonschema` 与 `ontokit.ast_probes`。Canonical JSON SHA-256 算法、Profile 限定词枚举、布尔值防御（`not isinstance(v, bool)`）与 `TODO-confirm` 晋升锁在编译核与校验核各自独立实现。
3. **唯一共享界面**：编译器与独立校验器仅通过磁盘上的四类静态工件交互——`<domain_dir>/domain.yaml`、`schemas/ontokit-domain-v1.schema.json`、`<domain_dir>/dist/ontology.lock.json` 与只读挂载的目标仓源码树（`SAGE_HUB`）。
4. **CI 自动化强制断言（`tests/test_zero_shared_logic.py`）**：
   - 使用 `ast.parse` 扫描 `src/ontokit/*.py` 全量 import 图，计算 `compiler` 与 `independent_checker` 的传递 `ontokit.*` 依赖集合；
   - 断言两集合交集严格等于 `set()`；违例即 `unittest`/`pytest` 失败（`exit 1`）。

---

## 3. `ontology.lock.json` 与运行时 `_provenance` 握手协议

### 3.1 Canonical JSON 确定性 SHA-256 规范
- **序列化算法**：对任意 JSON 对象 `payload` 统一执行 `json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")`，随后计算 `hashlib.sha256(...).hexdigest()`。
- **哈希作用域**：
  - `item_sha256[<item_id>]`：对该条目规范化对象计算 SHA-256；
  - `bundle_sha256`：对去除 `bundle_sha256` 字段本身后的完整锁文件主体（含 `manifest`、`entities_and_crosswalks`、`calibers`、`policies`、`action_gates`、`forbidden_bypasses`、`epistemic_summary`、`todo_confirm_blockers`、`item_sha256`、`mcp_resources`）计算 SHA-256。

### 3.2 `ontology.lock.json` 精确结构示例
```json
{
  "lock_schema_version": "ontokit.lock/v1",
  "domain_id": "ad_performance_attribution",
  "qualifier_profile": "ad_performance_attribution",
  "compiled_asof": "2026-12-19",
  "source_domain_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "bundle_sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
  "epistemic_summary": {
    "fact_count": 3,
    "supplied_policy_count": 9,
    "enforced_count": 7,
    "shadow_audit_count": 3,
    "hold_pending_signoff_count": 2
  },
  "todo_confirm_blockers": [
    {
      "item_id": "caliber:ceo_roas_green_min",
      "field": "qualifiers.tax_included",
      "reason": "TODO-confirm: 请 CEO 口径 owner 确认 SUM(sales_amount) 是否为含税销售额",
      "max_allowed_state": "shadow_audit"
    }
  ],
  "item_sha256": {
    "caliber:ceo_roas_green_min": "4a1f9c...",
    "policy:ceo_roas_green_threshold": "7b2e0d...",
    "gate:trigger_hub_roas_arbitration": "9c3a11..."
  },
  "mcp_resources": {
    "adgrowth://config/active": {
      "projection": "mcp_compact",
      "exported_caliber_ids": ["caliber:ceo_roas_green_min"],
      "excluded_hold_ids": ["policy:c24_tcpl_formula_unification"]
    }
  },
  "items": {
    "calibers": {},
    "policies": {},
    "action_gates": {}
  }
}
```

### 3.3 跨独立容器零依赖 `_provenance` 运行时握手参考片段（纯标准库）
独立部署容器（如 `AD-Growth` 的 `aigc.sagegogo.com/mcp` 或 `AD-Agent` 的 `ad.sagegogo.com/mcp`）无需安装 `ontokit`，只需挂载只读 `ontology.lock.json` 并用 20 行标准库 Python 完成离线验签与回执装配：

```python
import hashlib, json
from pathlib import Path

def load_verified_lock(lock_path: Path) -> dict:
    raw = json.loads(lock_path.read_text(encoding="utf-8"))
    expected = raw["bundle_sha256"]
    body = {k: v for k, v in raw.items() if k != "bundle_sha256"}
    digest = hashlib.sha256(
        json.dumps(body, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    if digest != expected:
        raise RuntimeError(f"ONTOLOGY_LOCK_TAMPERED: expected={expected} actual={digest}")
    return raw

def build_provenance(lock: dict, policy_ids: list[str], gate_verdict: str, error_code: str | None = None) -> dict:
    policies = lock["items"]["policies"]
    kinds = {policies[pid]["epistemic_kind"] for pid in policy_ids}
    epistemic = "entailed_under_supplied_policy" if "supplied_policy" in kinds else "entailed_from_facts"
    return {
        "domain_id": lock["domain_id"],
        "bundle_sha256": lock["bundle_sha256"],
        "item_sha256": {pid: lock["item_sha256"][pid] for pid in policy_ids},
        "epistemic_verdict": epistemic,      # "entailed_from_facts" | "entailed_under_supplied_policy"
        "gate_verdict": gate_verdict,        # "ALLOWED" | "FILTERED" | "VIOLATION"
        "error_code": error_code,
    }
```

---

## 4. 7 大 CLI 子命令精确契约

统一三态退出码规范：**`0`** = 全部通过；**`1`** = 契约/校验/门禁违例（CI 阻断）；**`2`** = 前置环境、目录或 `SAGE_HUB` 目标仓缺失（记为「未运行」，不触发 Kill Criteria）。

| 子命令与完整签名 | 输入 | 标准输出与落盘产物 | 退出码语义 (`0 / 1 / 2`) |
|---|---|---|---|
| **`ontokit compile <domain_dir>`**<br>可选 `--out-dir <path>` `--check-diff` | `<domain_dir>/domain.yaml` + `schemas/ontokit-domain-v1.schema.json` | 校验 Pydantic 模型与晋升硬锁，在 `<domain_dir>/dist/`（或 `--out-dir`）生成 `ontology.lock.json`、`contracts.py`、`mcp_resources.json`、`DICTIONARY.md`；stdout 打印 `bundle_sha256`、`epistemic_summary` 与 `todo_confirm_blockers` 计数；加 `--check-diff` 时仅在内存比对磁盘现有产物是否逐字节一致 | `0` 编译成功（或 `--check-diff` 无漂移）<br>`1` 模型/Schema 违例、`TODO-confirm`/`pending` 非法晋升 `enforced` 或 `--check-diff` 检测到手改漂移<br>`2` `<domain_dir>/domain.yaml` 缺失 |
| **`ontokit check <domain_dir> [--sage-hub PATH] [--strict]`** | `<domain_dir>/domain.yaml`、`<domain_dir>/dist/`、可选目标仓源码（`--sage-hub`） | 由**独立校验器** `independent_checker.py` 执行全量验证：① Draft 2020-12 Schema；② 锁文件 `bundle_sha256`/`item_sha256` 与 `contracts.py`/`mcp_resources.json`/`DICTIONARY.md` 一致性验签；③ `TODO-confirm`/`pending` 晋升锁与 `not isinstance(v, bool)`；④ 跨实体/口径/策略引用闭合与 Profile 受控枚举；⑤ 传 `--sage-hub` 时执行 AST 符号/字典列表、`CONFLICTS` 主题关键词、多行 JSON 与 `forbidden_bypasses` 棘轮扫描；`--strict` 将 `LINE_DRIFT_WARN` 升级为错误 | `0` 零违例（`CHECK: PASS`）<br>`1` 任一契约、哈希、主题错配、AST 绑定缺失或旁路超标（逐条输出 `[ERROR:CODE] item_id: detail`）<br>`2` `domain.yaml`/Schema 缺失，或显式传入 `--sage-hub` 时目标仓路径不可达（`PRECONDITION_UNMET`） |
| **`ontokit blast-radius <domain_dir> --item <id>`**<br>可选 `--format markdown\|json` | `<domain_dir>/domain.yaml` + 目标条目 `<id>`（支持实体/口径/策略/门禁/旁路 ID） | 构建静态反向依赖图，输出直接/传递影响集合、`affected_action_gates`、`affected_surfaces`、`affected_code_bindings`、`affected_conflict_bindings` 及风险等级（`LOW\|MEDIUM\|HIGH\|CRITICAL`） | `0` 成功输出爆炸半径报告<br>`1` `domain.yaml` 非法或 `--item <id>` 不存在<br>`2` `<domain_dir>/domain.yaml` 缺失 |
| **`ontokit loss-report <domain_dir> --projection <guest_public\|bot_prompt\|mcp_compact>`**<br>可选 `--format markdown\|json` `--strict` | `<domain_dir>/domain.yaml` + 目标投影档位 | 计算投影保留/剥离条目数、`held_items` 队列、`field_retention_ratio` 及蕴含保持判定 `entailment_preserved` | `0` 成功输出投影损耗报告<br>`1` `domain.yaml` 非法、未知投影名或 `--strict` 下 `entailment_preserved=false`<br>`2` `<domain_dir>/domain.yaml` 缺失 |
| **`ontokit mutate-test <domain_dir> [--sage-hub PATH]`** | `<domain_dir>/domain.yaml`、`<domain_dir>/dist/`、可选 `--sage-hub` | 在临时目录副本上逐一注入 **6 类内置变异算子**（`M1_DANGLING_CONFLICT_ID`、`M2_CONFLICT_TOPIC_MISMATCH`、`M3_ILLEGAL_TODO_PROMOTION`、`M4_CROSSWALK_DIFF_NOTE_DROP`、`M5_LOCKFILE_TAMPER`、`M6_BYPASS_RATCHET_BREACH`）并调用真实 `independent_checker`，验证 6/6 命中预期错误码 | `0` 6/6 变异算子全部捕获<br>`1` 任一算子逃逸或缺少编译锁文件<br>`2` `domain.yaml` 或显式传入的 `--sage-hub` 目标仓不可达 |
| **`ontokit scaffold <new_domain_id> --profile <profile_name>`**<br>可选 `--out-dir domains` | 新域 slug ID + 四大内置 Profile（或 `custom`） | 生成 `<out_dir>/<new_domain_id>/domain.yaml` 骨架（必填限定词齐全、未确认处规范填 `TODO-confirm: ...`、默认 `shadow_audit` 零杜撰阈值），生成后可直接跑通 `compile` / `check` / `mutate-test` | `0` 脚手架生成成功<br>`1` 目标文件已存在（拒绝覆盖）、`domain_id` 不合法或 `profile` 不在枚举内 |
| **`ontokit portfolio <domains_root>`**<br>可选 `--sage-hub PATH` `--strict` `--out PATH` | `<domains_root>`（自动按目录名排序发现所有含 `domain.yaml` 的子域）、可选 `--sage-hub` | 逐域调用 `independent_checker` 复核并执行 **3 项跨域联邦一致性检查**：① 全局 `domain_id` 唯一与各域 `dist/mcp_resources.json` 的 `ontology://...` URI 零冲突（`FEDERATION_MCP_URI_CONFLICT`）；② 共享核心实体（如 `SKU`）跨域 `kind` 与 `key_fields[0]` 主键对齐（`FEDERATION_ENTITY_KEY_MISMATCH`）；③ 全域治理成熟度汇总（`fact` vs `supplied_policy`、`enforced`/`shadow_audit`/`hold_pending_signoff`、`todo_confirm_blockers`、硬编码旁路债务水位与共享实体联邦映射表），传 `--out` 时生成 `PORTFOLIO_MATRIX.md` | `0` 全域校验与联邦不变量 100% 通过<br>`1` 任一子域违例、URI 冲突、重复 `domain_id` 或共享实体主键不一致<br>`2` `<domains_root>` 缺失/无子域，或显式传入 `--sage-hub` 时目标仓不可达 |

---

## 5. Wave 3 实施就绪检查清单
1. 先建 `pyproject.toml` 与 `src/ontokit/independent_checker.py` + `tests/test_zero_shared_logic.py`，在写 `compiler.py` 之前先把零共享红线钉入测试；
2. 第一批域实例落盘 `domains/ad_performance_attribution/domain.yaml`，将 Wave 1 实测的 22 条起步口径、4 处真钱破损与 `1500.0`（`max_allowed_occurrences: 19`, `debt_status: tracked_debt`）完整纳管；
3. 跑通 `ontokit compile` → `ontokit check --strict` → `ontokit mutate-test`（6/6 变异必红）→ `ontokit loss-report` → `ontokit blast-radius`，并确保旧版 `docs/workflows/templates/check_registry.py` 在过渡期继续 100% 通过。
