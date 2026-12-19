---
title: 外部本体工程参照系淘金与 Wave 1 实盘盲区交叉审计档案
doc_type: research
module: ontology
topic: external-benchmark-and-wave1-blindspots
status: stable
created: 2026-12-19
updated: 2026-12-19
owner: self
source: human+ai
---

# 外部本体工程参照系淘金与 Wave 1 实盘盲区交叉审计档案

> **证据标注纪律**：`[事实]` = 本机只读代码/命令实测并附路径与行号；`[推断]` = 由一手事实推导出的工程结论；`[待核实]` = 外部系统特性或尚未在本地检出的远端分支信息，未作实跑背书；`[架构裁决]` = 本仓面向 `ontokit` 微内核的正式取舍决定。

---

## 1. 五大外部参照系批判性淘金矩阵

`[架构裁决]` 指导原则：**轻量级在底座，重装级在门禁**。所有外部参照系只抽取可直接落入 Git + Python + JSON/YAML CI 链路的确定性机制，凡引入重型基础设施、供应商锁定控制面或无消费者标准栈者一律拒斥。

| 外部参照系 | 核心机制 `[待核实]` | 吸纳进 `ontokit` 的真金 `[架构裁决]` | 明确拒斥的重型沙砾与理由 `[架构裁决]` |
|---|---|---|---|
| **1. Databricks Unity Ontology & Ontology Manager** | 依托 Unity Catalog 元数据治理平面定义实体/关系/指标语义层，区分自动学习（Learned/Staging）与受控发布（Governed）双态，并以 AI 检索与引用遥测衡量语义资产真实消费率 | 1. **防 AI 供应商锁定**：契约以开放 JSON/YAML 锁文件驻留 Git，不绑定任何单一模型或云厂商 API；<br>2. **Learned/Staging → Governed 双轨晋升**：对应 `ontokit` 的 `draft` / `shadow_audit` / `hold_pending_signoff` → `enforced` 单向晋升门禁，未决条目不得越级进入执行态；<br>3. **`retrieved vs cited` 检索-引用健康度比值**：引入 S6 运营监控，用「被检索且被答案/决策实际引用」的比值替代 CI 红灯数或 git 提交 churn | **拒斥 Unity Catalog 数仓重绑定控制面**：本场景数据体量位于单个 DuckDB（`AD-Growth/data/ad_growth.duckdb`）与 Git Markdown/JSON（`AD-Agent`），引入云端统一数仓治理控制面属于典型过度架构，且破坏离线与零外部依赖约束 |
| **2. Ontology Anything Trilogy** | 面向异构文本与多源知识自动抽取本体，强调低成本确定性路径优先、输出前规则证明（Proof-Before-Output）、违规对象入暂存队列并量化降维投影损耗 | 1. **Cheapest-Path-First 零模型确定性解析优先**：优先使用 AST、正则、JSON Pointer 与受控枚举校验，不把 LLM 放进核心门禁判定链路；<br>2. **Proof-Before-Output 与 `held` 队列**：编译或门禁校验违例时阻止生效并进入 `held` / `hold_pending_signoff` 队列，强制附带结构化 `reason` 与证据路径；<br>3. **`--loss-report` 降维投影损耗统计**：向精简面（如 Guest 公网、Bot 1400 字符上下文、Compact MCP）投影时显式统计被裁剪的限定词、冲突注记与约束字段 | **拒斥将其作为运行时决策注册表**：非结构化自动抽取天然存在漂移与幻觉风险，不能替代代码级唯一权威（`PARAMETER_SCHEMA` / `runtime_config`）；仅定位为外围非结构化文档 ETL 的可选输入上游，产出必须过人工签核与独立校验门禁 |
| **3. Open Ontologies** | 强调形式化可验证语义工程：编译与校验分离、内容寻址审计凭条、区分客观事实与业务假设、跨映射精度降级标注、面向 RAG 的蕴含保持（entailment preservation）与变更爆炸半径分析 | 1. **编译器与 `Independent Checker` 零代码共享**：`compiler.py` 与 `independent_checker.py` 禁止互相 import，仅通过磁盘工件与源码树解耦交互；<br>2. **离线可复核 `bundle_sha256` 审计凭条**：canonical JSON 确定性哈希锁定语义快照，供跨容器只读握手验签；<br>3. **`fact` vs `supplied_policy` 双态裁决**：客观事实（法规/硬件/税率）与管理假设（目标 ROAS/预算 cap）在 Schema、审批与运行时回执中强制区分；<br>4. **SSSOM 跨平台映射强制降级与差集声明**：非 `exact` 映射必填 `difference_note`；<br>5. **RAG 蕴含保持优于覆盖率**：注入上下文须保全口径限定词与冲突裁决前提，而非堆叠噪声边；<br>6. **变更前 `Blast Radius` 爆炸半径报告**：改动口径或规则前静态枚举受影响的 `calibers` / `policies` / `action_gates` / 源码绑定点 | **拒斥 Lean 4 / Isabelle 定理证明编译链与 RDF 三元组库**：团队为单 owner 双仓工程节奏（`[事实]` `AD-Agent` 127 提交 / `AD-Growth` 94 提交，同一作者），引入交互式定理证明器与三元组库会直接击穿 `≤0.5h/周` 维护封顶（G6），且确定性 Python 校验 + 变异测试已覆盖全部已核实破损面 |
| **4. TrustGraph** | 构建面向企业级知识图谱与策略执行的流式治理框架，以确定性三态裁决（`ALLOWED` / `FILTERED` / `VIOLATION`）约束 Agent 读写与上下文可见性 | **吸纳 `ALLOWED` / `FILTERED` / `VIOLATION` 三态策略门禁语义**：直接映射 `ActionGate.verdict_contract`——`ALLOWED` 正常放行、`FILTERED` 脱敏/过滤裁剪并附 `loss_report`（如拦截 `hold_pending_signoff` 卡）、`VIOLATION` 硬阻断（fail-closed）并返回稳定 `error_code`，严禁静默回落 | **拒斥 Pulsar + Cassandra + Qdrant + OWL/RDF-star/SHACL-AF/SPARQL 全栈重基础设施**：`[事实]` 两仓源码（`.py/.toml/.yml`）对 `rdflib\|pyshacl\|shacl\|ontop\|sparql\|jena` 命中 0，且 `AI组织变革/docs/08-data/SEMANTIC-LAYER-STRATEGY.md` 已明文否决 RDF/OWL 与语义数据库部署 |
| **5. 开放标准栈裁决（LinkML / SSSOM / Apache Ossie）** | LinkML 提供强类型 YAML/JSON Schema 元建模；SSSOM 定义跨词表映射精度与出处列规范；Apache Ossie 提供指标语义 spec 与 loader/validator | 1. **吸纳 LinkML 强类型 YAML 建模思想**：用 Draft 2020-12 JSON Schema 约束 `domain.yaml` 条件必填（`if/then`）与枚举域；<br>2. **吸纳 SSSOM 映射精度枚举**：落地为 `match_precision ∈ {exact, narrow, broad, derived, unmapped}`；<br>3. **Apache Ossie 留单向导出观察位**：未来若对接 dbt MetricFlow，可从 `ontology.lock.json` 单向投影导出 | **维持 OWL2 / RDF / SPARQL / SHACL / R2RML 零引入宪法**：无跨源联邦 SQL 重写需求（`AD-Growth` 27 处 `CREATE TABLE` 均在单 DuckDB 文件内）、无外部 SPARQL 客户端、无逻辑推理机需求（决策逻辑由确定性 Python 引擎覆盖） |

---

## 2. Wave 1 实盘取证新发现的 4 类治理盲区登记

以下 4 类盲区均由 Wave 1 只读取证直接暴露，直接驱动 `SOP v4`、`ontokit-domain-v1.schema.json` 与 `ontokit` 微内核的架构设计。

### 盲区 1：跨仓异步版本演进与纯行号锚点脆弱性
- `[事实]` 本地检出的 `AD-Growth` 停留在 `HEAD 4029f0f`（分支 `main`）：`AD-Growth/pyproject.toml:7` 版本为 `"5.0.1"`，`AD-Growth/ad_growth/__init__.py:2` 为 `"5.0.1-live-collection"`，`AD-Growth/ad_growth/mcp_catalog_meta.py:54-115` 注册 **60 个 MCP 工具**；`AD-Growth/ad_growth/data_hub_store.py:22` `DEFAULT_POLICY` 仅含 `per_run_cap_usd: 0.50` 与 `daily_workspace_cap_usd: 5.00`；`monthly_workspace_cap_usd = 220.0`、`category_projects`、`official_ad_payers` 在本地全仓及 `remotes/origin/develop` 中均为 `[未找到]`（现行等效能力分散在 `ad_growth/category_registry.py:28-271` `COMPETITOR_REGISTRY`、`ad_growth/compliance_gate.py:110` `"prevent sids"`、`ad_growth/compliance_gate.py:155-195` + `ad_growth/content_factory.py:7` `SKU_TRUST_FACTS`、以及 `ad_growth/brand_bidding_guard.py:28-31` `OFFICIAL_WHITELIST_DOMAINS`）。
- `[待核实]` 远端/规划中的 `v6.0.0-beta1`（66 工具，含 `monthly_workspace_cap_usd = 220.0`、`category_projects`、`official_ad_payers`）与本地 `v5.0.1` 存在 6 工具与 3 组新契约的异步演进差集。
- `[架构裁决]` **必须用 AST 符号锚点替代纯行号锚点**：纯行号（如 `parameter_schema.py:39`）在目标仓任意一次增删注释或版本切换时即发生漂移。`ontokit` 统一采用 `locator_kind ∈ {ast_dict_key, ast_assign, ast_func, json_pointer, markdown_table_row, regex_anchor}` 定位逻辑符号，`pinned_line` 仅作可选提示；同时通过 `binding_state: verified_present | planned_target` 显式区分「当前代码已存在」与「规划落地目标」，支持跨仓异步演进而不造成假红或盲区。

### 盲区 2：现行 `check_registry.py` 的四类静态假绿漏洞
- `[事实]` 实跑 `SAGE_HUB="$SAGE_HUB" python3 -I docs/workflows/templates/check_registry.py` 返回 `CHECK: PASS`（`exit 0`），但同时漏放以下已核实缺陷：
  1. **5 处 `source_ref` 冲突主题错配假绿**：`check_registry.py:143-145` 仅校验 `C\d+` 编号存在于 `CONFLICTS.md`，不校验主题关键词与指标是否一致，致使 `AD-Growth/ad_growth/parameter_schema.py:9,19`（`usd_to_rmb_fx` 指 `C2/C18`，实为 `C22`）、`:24,34`（`gtm_overhead_ratio` 指 `C18`，实为 `C20`）、`:69,79`（`ceo_cac_ceiling_rmb` 指 `C2`，实为 `C20`）、`:132,142`（`shopify_stop_loss_roas_2d` 指 `C1`，实为 `C15`）、`:513,523`（`g5_link_ctr_min_pct` 指 `C3`，实为 `C4`）全部静默通过；
  2. **`isinstance(True, int)` 类型漏洞**：`check_registry.py:169` 以 `isinstance(i.get("threshold"), (int, float))` 判数值，Python 中 `bool` 为 `int` 子类（`float(True) == 1.0`），会误放行布尔值冒充浮点阈值（例如 `amazon_stop_loss_roas_2d = 1.0`）；
  3. **多行 `rules.json` 解析脆弱性**：`check_registry.py:94-100` 逐行剥逗号调用 `json.loads(line.strip().rstrip(","))`，一旦 `AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/rules.json` 被格式化为多行对象，该函数会吞掉 `ValueError` 并静默返回空规则集；
  4. **限定词无受控枚举与扫描缺口**：`currency`/`tax_included`/`attribution_window`/`owner` 仅查非空（`:133-135`），45 处 `TODO-confirm` 与任意自由文本均静默通过；`extra_definition_refs` 未查；`platform-objects.md` 的 `ref` 只查文件存在、不查行号越界（`:181-187`）；常量扫描正则（`:173`）遗漏 `l0_*`/`usd_*`/`gtm_*` 前缀。
- `[架构裁决]` `ontokit` 的 `independent_checker.py` 必须使用完整 `json.loads` 解析 `rules.json`、强制 `not isinstance(v, bool)`、新增 `conflict_binding.expected_topic_keywords` 主题命中校验、引入受控限定词枚举与 `TODO-confirm` 晋升硬锁，并纳入 6 类 `mutate-test` 变异算子自证门禁会响。

### 盲区 3：`AD-Agent@b1a8a3a` 跨消费面 `hold` 卡泄漏与无牙门禁
- `[事实]` 在 `AD-Agent` 当前 `HEAD b1a8a3a`（分支 `feat/wave4b-ad-platform`）上：
  - `AD-Agent/docs/knowledge/ad-agent-qa/cards/` 共 **115 张**卡片，其中 **27 张**为 `status: hold_pending_signoff`（含 `cards/fundamentals/momcozy-internal-metrics.md:6,13`，标注 `sensitivity: internal-real-data`）；
  - **Web 与 MCP 面已拦截**：`AD-Agent/src/kb_bot/domain.py:31-47` 配合 `domains.json:9-15` 将 `hold_pending_signoff` 归为 `"unknown"`，`visible_in` 在 `formal`/`internal` 下均返回 `False`；`AD-Agent/src/kb_ops/web/service.py:84,206` 与 `AD-Agent/src/kb_ops/mcp_server.py:136,153`（经 `service.search`/`service.get_card`）均已执行过滤；
  - **飞书 Bot 面仍泄漏**：`AD-Agent/src/kb_bot/kb.py:101-117` (`_load_card_sections`) 仍无条件 `cards_dir.rglob("*.md")` 入索引，经 `AD-Agent/src/kb_bot/pipeline.py:52` `kb.retrieve()` 直送 `AD-Agent/src/kb_bot/bot.py` LLM 上下文，全文件 `visible_in` 命中 0；
  - **审计门禁无牙**：`AD-Agent/src/kb_audit.py:23` `VALID_STATUS = {"draft", "review", "stable", "deprecated"}`，`:55-56` 对非法 status 仅报 `WARN`，`:248` `return 1 if (strict and n_fail) else 0`，导致 27 条 `hold_pending_signoff` 在 `--strict` 下仍返回 `exit 0`。
- `[架构裁决]` 将消费面可见性正式建模为 `ActionGate`（`surface_type: bot_retriever | mcp_tool | http_endpoint`）+ `rule_kind: visibility_filter`，确保同一条可见性策略跨 Bot/Web/MCP 全消费面绑定校验，杜绝单面补丁造成的不对称泄漏。

### 盲区 4：`AD-Agent` 计数多头腐坏、双 `graph_query` 分裂与 `rules.json` 零消费
- `[事实]` Wave 1 实盘核查暴露四重语义断裂：
  1. **原子 QA 三处互斥（新发现）**：`AD-Agent/README.md:8` 写 `313 条原子 QA`，`AD-Agent/docs/knowledge/ad-agent-qa/INDEX.md:195` 写 `367 条`，磁盘 `docs/knowledge/ad-agent-qa/qa/`（7 个业务 QA 文件）实测 `### Q\d+` 为 **437 条**；
  2. **图谱节点多口径互斥**：`README.md:8` 写 `996 节点·2039 边`，`INDEX.md:197` 写 `1231 节点·2316 边`，`graph/instances/*.nodes.json` 实测 **1394 节点**（加 `s23-wb-growth.edges.json` 内嵌 24 节点为 **1418**）/ **2540 边**，`graph/dist/graph.json` 实测 **1393 节点 / 2540 边**；
  3. **双 `graph_query` 分裂与死代码**：`AD-Agent/src/graph_query/__init__.py:22-38`（Bot 消费）的关系优先级与中文标签表缺 `ad:` 前缀、与带前缀实例边交集为 0（恒落第 99 档），且全文 `props` 读取为 0；另一套 `AD-Agent/src/kb_ops/graph_query.py:22-60`（MCP 消费）读 `dist/graph.json` 的 `id`/`type` 而非 `@id`/`@type`；
  4. **模式层与规则层悬空**：`AD-Agent/docs/knowledge/ad-agent-qa/graph/tools/validate.py:23-24` 不读 `classes.json` 的 `properties` 也不读 `rules.json`；`rules.json`（17 规则，`updated: 2026-11-26`，`:13-15` C1/C4/C5 仍标 `pending_business` 而 `CONFLICTS.md:60,63,64` 已于 `2026-11-27` 裁决）在两仓代码里**零消费者**。
- `[架构裁决]` 所有规模计数一律收口为派生锁文件（`ontology.lock.json`），禁止人手抄写；`ontokit` 通过 `forbidden_bypasses` 棘轮扫描与 `independent_checker` 静态核验，把“声明存在但消费端不执行”的假绿状态永久消除。
