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
│   ├── ontokit-domain-v1.schema.json        # Draft 2020-12 五元组契约 Schema（编译器与独立校验器的唯一公共契约）
│   └── sage-l2-semantic-pack-v1.schema.json # Draft 2020-12 灵魂仓 L2 语义包、D04-05 卖家卡片与 Pin 片段契约 Schema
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
│       ├── soul_bridge.py                   # 【上层编排】灵魂仓 D-68 机器契约桥接导出器（4 款 Store 风控包 + D04-05 零黑话卖家卡片 + Pin 片段）
│       ├── workbench_exporter.py            # 【上层编排】确定性 OntoKit Studio 单文件 JSON 快照编译器（零时间戳、零本机路径）
│       ├── server.py                        # 【上层编排】纯标准库 ThreadingHTTPServer 守护服务（7 个 REST API + SPA 单端口托管）
│       └── cli.py                           # argparse/subcommand CLI 路由（10 大子命令含 export-soul-bridge，统一 0/1/2 退出码）
├── artifacts/
│   ├── soul_bridge/                         # 受 Git 追踪的灵魂仓 L2 确定性桥接工件（Gate 2 零漂移校验）
│   │   ├── sage-store-semantic-packs.json   # Sage Store 4 款商业风控语义包（对齐 D-12/D-73/D-74 & Gate 4）
│   │   ├── sage-app-seller-cards.json       # Sage.app 4 类卖家零黑话原生卡片 DTO（D04-05 + A3 零泄露门禁）
│   │   └── soul-contracts-pin.fragment.json # 对齐 D-68 contracts-pin.json 的 SHA-256 钉扎片段
│   └── workbench/
│       └── workbench-bundle.json            # 受 Git 追踪的确定性工作台快照工件（ontokit.workbench/v1，含 soul_bridge 与 workbench_sha256 验签）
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
    ├── test_cli_commands.py                 # CLI 子命令与 `python3 -I ./bin/ontokit` 端到端测试
    ├── test_soul_bridge.py                  # export-soul-bridge 幂等、Schema 校验、D04-05+A3 禁词 0 泄露与十进制精度单测
    └── test_workbench_backend.py            # export-workbench 幂等验签与 `ontokit serve` 7 个 REST API 全链路单测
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

## 4. 9 大 CLI 子命令精确契约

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
| **`ontokit export-workbench`**<br>可选 `--domains-dir domains` `--sage-hub PATH` `--out artifacts/workbench/workbench-bundle.json` | 4 大业务域源与编译锁、可选只读 `--sage-hub` | 上层编排导出 `ontokit.workbench/v1` 单文件确定性快照 JSON（严禁写入墙钟时间戳与本机绝对路径），含 `workbench_sha256`、`kernel_proof`、`portfolio_summary`（含 `tri_repo_lock_parity` 与 `gates_catalog`）、4 域完整对象（含 4 层 `blast_radius_index`、3 档 `projections`、`mutation_catalog`）、`shadow_replay_presets`、`qualifier_profiles` 与 `search_index` | `0` 确定性快照导出成功且无路径泄漏<br>`1` 联邦校验失败、零共享退化或检出本机路径泄漏<br>`2` `domains_dir` 或显式 `--sage-hub` 缺失 |
| **`ontokit serve`**<br>可选 `--host 127.0.0.1` `--port 8765` `--domains-dir domains` `--bundle-path artifacts/workbench/workbench-bundle.json` `--static-dir PATH` `--sage-hub PATH` `--mode sandbox\|local-dev` | 受控 `domains/`、`workbench-bundle.json`、可选 SPA `--static-dir` 与只读 `--sage-hub` | 100% 基于 Python 标准库 `http.server.ThreadingHTTPServer` 托管 7 个 `/api/v1/*` 端点；默认 `--mode sandbox` 开启写保护（`visitor_write_protected=true`），所有变异/篡改/脚手架编译一律在 `tempfile.TemporaryDirectory` 沙箱执行；传 `--static-dir` 时支持单端口前后端一体化 SPA 托管与路径穿越拦截 | 持续监听直至 `SIGINT`/`SIGTERM`；前置目录或显式 `--sage-hub` 缺失时立即 `exit 2` |

### 4.1 `ontokit serve` REST API 与安全契约

- **安全基线**：请求体硬上限 `MAX_BODY_BYTES = 1_048_576`（超限返回 `413 Payload Too Large`）；所有错误统一返回 `{"ok": false, "error_code": "...", "message": "..."}`；CORS 仅放行 `localhost`/`127.0.0.1` 与同源请求并处理 `OPTIONS` 预检；静态托管严格校验 `resolved_path.is_relative_to(static_root)` 防目录穿越，无扩展名缺失路径回退至 `index.html`。
- **核心端点（全部接入真实 Python 内核）**：

| 方法与路径 | 参数 / 请求体 | 行为与返回契约 |
|---|---|---|
| `GET /api/v1/healthz` | 无 | 实时复核主域锁 `bundle_sha256`、`workbench_sha256`、域与条目计数及可选三仓锁一致性；返回 `runtime_mode`（`tencent_cloud_sandbox` / `local_sage_hub_dev`）、`visitor_write_protected`、`sage_hub_connected` 与 `tri_repo_lock_parity` |
| `GET /api/v1/workbench-bundle` | 无 | 返回最新导出的 `workbench-bundle.json` 快照载荷 |
| `GET /api/v1/blast-radius` | `?domain=<id>&item=<id>` | 实时调用 `blast_radius` 构建 4 层拓扑节点/边、风险评级与 Markdown 报告（不存在返回 `404`） |
| `GET /api/v1/loss-report` | `?domain=<id>&projection=<bot_prompt\|guest_public\|mcp_compact>` | 实时调用 `loss_report` 返回投影保留率、`held_items`、`entailment_preserved`（主域 `bot_prompt` 附加 `feishu_cards_summary`；非法参数返回 `400`） |
| `POST /api/v1/mutate-verify` | `{domain_id, operator}` 或 `{domain_id, tamper_target, content}` | 在临时沙箱调用真实 `mutate_runner` / `independent_checker` 实测 `M1`–`M6`/`ALL` 或在线篡改 `lock_json`/`domain_yaml`，返回 `caught`、`exit_code`、`error_codes`、`original/recomputed bundle_sha256` 与 `duration_ms`，磁盘零写入 |
| `POST /api/v1/shadow-replay` | `{case, sku_code?, surface?}` | 动态加载主域 `dist/contracts.py` 验签执行：`case_c_unknown_sku`（已知/别名放行 `ALLOWED`，未知返回 `VIOLATION_UNKNOWN_SKU` + `entailed_from_facts`）、`case_a_feishu_hold_isolation`（`88` 放行 / `27` `FILTERED` 隔离 + `entailed_under_supplied_policy`）、`case_b_tcpl_dual_formula`（M9 `$67.50` vs `$103.50`、`+53.33%`、`CONFLICTS#C24` 阻塞） |
| `POST /api/v1/scaffold-preview` | `{domain_id, title?, qualifier_profile, crosswalk?, caliber?, policy?, requested_governance_state?}` | 在临时沙箱运行真实 `scaffolder` → `compiler` → `independent_checker`，返回 `validation`（含 `todo_confirm_blockers`、`enforced_promotion_locked` 与错误诊断）以及 `domain_yaml`、`contracts_py`、`lock_json` 预览 |

---

## 5. Wave 3 实施就绪检查清单
1. 先建 `pyproject.toml` 与 `src/ontokit/independent_checker.py` + `tests/test_zero_shared_logic.py`，在写 `compiler.py` 之前先把零共享红线钉入测试；
2. 第一批域实例落盘 `domains/ad_performance_attribution/domain.yaml`，将 Wave 1 实测的 22 条起步口径、4 处真钱破损与 `1500.0`（`max_allowed_occurrences: 19`, `debt_status: tracked_debt`）完整纳管；
3. 跑通 `ontokit compile` → `ontokit check --strict` → `ontokit mutate-test`（6/6 变异必红）→ `ontokit loss-report` → `ontokit blast-radius`，并确保旧版 `docs/workflows/templates/check_registry.py` 在过渡期继续 100% 通过。
