# lightweight_ontology

面向跨境电商品牌出海 Native Agentic System 的**可执行轻量级本体微内核（`ontokit`）+ 跨场景 7 步标准 SOP（v4）+ 四大核心业务域联邦实践工程**。

## 0. 30 秒业务人话导读（给经营负责人 / 产品经理 / 首次访客）

> **一句话定位**：不让 AI 数字员工“拿错账本乱花钱”——把散落在飞书文档、提示词和代码里的算账公式、毛利底线与合规禁词，锁成全公司唯一认准的**经营宪法与真钱风控闸机**。

- **已经跑通的 3 场真钱止血实绩 `[已在 AD-Growth × AD-Agent 实装验证]`**：
  1. **防乱指挥**：飞书机器人检索 `115` 张投放经验卡时，自动隔离 **`27` 张老板未签字草稿**，仅放行 `88` 张正式规矩；
  2. **防算错账**：锁住爆款 M9 吸奶器相差 **`53.33%`** 的两套成本公式（`$67.50` vs `$103.50`），财务签字（`CONFLICTS#C24`）前物理禁止冒充自动扣费标准；
  3. **防烧冤枉钱**：输错未登记新品 SKU 时当场拉闸熔断（`VIOLATION_UNKNOWN_SKU`），拒绝静默套用爆款 `"M5"` 预算；跨三仓已热接线清零 **`5` 处高危真钱/泄密漏洞**。
- **在灵魂仓 `Sage-Native-soul` 生态中的战略卡位 `[面向 Sage.app / Sage Store 标准集成卡位]`**：
  - 精确落位 **L2 企业经营语义底座** 并横切 **D07 独立复核红线门**，直接填补 `D-22/D-54`（`D06-01~03` 运行时语义校验 `GAP`）、`W-6.1-01` 口径确认卡与 `D-46/D-47` 红线门禁缺口，并与 `D-68 contracts-pin.json` 保持 JSON Schema 2020-12 + SHA-256 锁同构；
  - 向上退居幕后赋能 **`Sage.app`**（严守 `D04-05` 零工程黑话，驱动收件审批卡与知识隔离），向供给侧对接 **`Sage Store`** 三权分离 **Gate 4** 准入验真与四大跨境确定性核算器。
- **立刻体验与拿去汇报**：
  - **在线可视化工作台（默认「业务与管理视角」+ 3 场事故试玩 + 4 步新手导览 + `Sage.app` / `Sage Store` 终态预览舱）**：<https://zjgulai.github.io/lightweight_ontology/>
  - **管理层 5 页 PPT 汇报蓝图与 5 分钟路演作战卡**：[`docs/workflows/leadership-5-slide-deck-and-demo-script.md`](docs/workflows/leadership-5-slide-deck-and-demo-script.md)
  - **高管汇报话术与零基础白话操作手册**：[`docs/workflows/executive-pitch-and-beginner-guide.md`](docs/workflows/executive-pitch-and-beginner-guide.md)
  - **灵魂仓 `Sage-Native-soul` L2 正式集成 ADR**：[`docs/architecture/sage-native-soul-integration-adr.md`](docs/architecture/sage-native-soul-integration-adr.md)

> 从单一广告投放调研案例演进为可直接运行的零信任语义契约工程：把企业既有的「知识大脑」（`AD-Agent`：词表 / 图谱 / 冲突裁决台账）与「决策引擎」（`AD-Growth`：口径注册表 / 60 个 MCP 工具）收敛为一层**可单向编译、可零依赖消费、可独立校验、可变异自证、可无损回退**的可执行轻量级本体。全仓严格保留 `[事实]` / `[推断]` / `[待核实]` 证据分级与 `SAGE_HUB` 跨仓脱敏纪律。

---

## 1. 核心架构主张：为什么是「底座极轻、门禁极重」的轻量级本体

```text
domains/<domain>/domain.yaml  ──(ontokit compile)──►  dist/ontology.lock.json  (Canonical SHA-256 锁文件)
        │                                             dist/contracts.py        (100% Python 标准库运行时契约)
        │  零代码共享物理隔离 (AST 传递闭包 ∩ == ∅)       dist/mcp_resources.json  (ontology:// 标准只读资源)
        ▼                                             dist/DICTIONARY.md       (派生语义字典，严禁手改)
ontokit check / portfolio / mutate-test ◄──(只读 AST/JSON/台账探针)── [SAGE_HUB: AD-Growth × AD-Agent]
```

- **底座极轻（Zero Infrastructure Bloat）**：
  - **零重型标准栈**：不引入 OWL2 推理机、RDF/Turtle 三元组库、SPARQL、SHACL、R2RML 或独立图数据库；构建期仅依赖 `PyYAML`、`pydantic`、`jsonschema` 三项轻量包。
  - **Git YAML 唯一事实源单向编译**：每个业务域以五元组 `domain.yaml` 为唯一人类编辑源，确定性编译产出 Canonical SHA-256 锁文件 `ontology.lock.json`、**100% 纯 Python 标准库**消费端契约模块 `contracts.py`、标准 MCP 资源载荷 `mcp_resources.json`（`ontology://<domain>/*`）与人类可读字典 `DICTIONARY.md`。
- **门禁极重（Zero-Trust Heavy Gates）**：
  - **编译核与独立校验核零代码共享**：`{ontokit.compiler, ontokit.schema} ∩ {ontokit.independent_checker, ontokit.ast_probes} == ∅`，由 AST 导入图单元测试硬性守卫（防 K7 双向假绿）。
  - **认知与映射精度强约束**：强制区分客观事实 `fact` 与管理假设 `supplied_policy`（后者必填 `owner` 与 `review_cycle_days`）；跨平台映射遵循 SSSOM 精度枚举，凡非 `exact` 映射必填非空 `difference_note`。
  - **`TODO-confirm` 防越权晋升硬锁**：未获业务签核的限定词或阈值必须标注 `TODO-confirm:` 并自动锁定在 `shadow_audit` / `hold_pending_signoff`，严禁冒充 `enforced` 进入生产。
  - **6 算子变异反假绿自证 + 三态动作门禁 + K1–K7 退出条款**：内置 `M1–M6` 变异算子实跑真实 `independent_checker`；消费端执行 `ALLOWED / FILTERED / VIOLATION` 三态裁决并输出 `_provenance` 回执，配套 K1–K7 自动熔断与无损退出判据。

---

## 2. OntoKit Studio 可视化控制面（腾讯云主站 + GitHub Pages 在线演示）

本项目提供零重型依赖的双擎可视化治理工作台 **OntoKit Studio**（涵盖全域联邦总控台、五元组契约库 + `400px` 详情抽屉、4 列 SVG 分层爆炸半径拓扑、6 算子防伪变异与三仓影子回放实验室、新域脚手架向导、`⌘K` 全局检索与四态运行引擎真值对照）：

- **GitHub Pages 在线演示（零后端 · Web Crypto SHA-256 同构微内核）**：<https://zjgulai.github.io/lightweight_ontology/>
- **本地一键启动（前后端单端口 `:8765`）**：
  ```bash
  npm --prefix web ci && npm --prefix web run build
  python3 -I ./bin/ontokit serve --static-dir web/dist --port 8765 --mode sandbox
  ```
- **腾讯云服务器容器部署（Docker Compose，详见 [`deployment-tencent-and-pages.md`](docs/workflows/deployment-tencent-and-pages.md)）**：
  ```bash
  ONTOKIT_PORT=8765 docker compose up -d --build
  curl -fsS http://127.0.0.1:8765/api/v1/healthz
  ```

---

## 3. 60 秒快速上手（单仓离线 / 双仓实盘双轨可复现）

### 轨道 A：单仓离线开箱即跑（无需相邻私有仓，GitHub Actions 同款门禁）

```bash
# 1) 一键运行全仓 8 道总控门禁（离线模式下 Gate 1–6 + Gate 8 执行，Gate 7 自动标 SKIPPED）
env -u SAGE_HUB python3 -I scripts/verify_all.py

# 2) 用 4 条命令在 /tmp 生成、编译、独立校验并变异验证第 5 个新业务域
python3 -I ./bin/ontokit scaffold warranty_claims_guard --profile custom --out-dir /tmp/ontokit_quickstart
python3 -I ./bin/ontokit compile /tmp/ontokit_quickstart/warranty_claims_guard
python3 -I ./bin/ontokit check /tmp/ontokit_quickstart/warranty_claims_guard --strict
python3 -I ./bin/ontokit mutate-test /tmp/ontokit_quickstart/warranty_claims_guard
```

### 轨道 B：`SAGE_HUB` 双仓实盘联验与只读影子契约回放

当相邻工作区挂载了 `AD-Growth` 与 `AD-Agent` 时，通过 `SAGE_HUB` 启用跨仓只读 AST 探针、硬编码债务棘轮扫描与实盘影子回放（**全程 100% 只读，不改动相邻仓任何文件**）：

```bash
export SAGE_HUB=/path/to/workspace_containing_AD_Growth_and_AD_Agent

# 1) 执行含跨仓实盘回放与前端构建一致性的完整 8 道硬门禁
python3 -I scripts/verify_all.py --sage-hub "$SAGE_HUB" --require-sage-hub --require-web

# 2) 单独查看全域联邦治理矩阵或运行 AD-Growth × AD-Agent 三大实盘案例影子回放
python3 -I ./bin/ontokit portfolio domains --sage-hub "$SAGE_HUB" --strict
python3 -I domains/ad_performance_attribution/integration/shadow_replay.py --sage-hub "$SAGE_HUB" --format markdown
```

---

## 4. 跨境电商品牌出海四大业务域联邦矩阵与 MVP 实证结果

### 4.1 四大业务域联邦治理总表（与 [`domains/PORTFOLIO_MATRIX.md`](domains/PORTFOLIO_MATRIX.md) 严格同步）

- **全域汇总 `[事实]`**：**`4` 大联邦域** · **`173` 项受控语义资产**（`entities=22`, `crosswalks=45`, `calibers=43`, `policies=35`, `action_gates=13`, `forbidden_bypasses=15`）· **`16` 个 `ontology://` MCP URI 零冲突** · **跨域核心实体 `SKU`（主键 `sku_code`）4 域 100% 对齐** · **`37 / 37` 存量硬编码棘轮封顶（Wave A1 已清零 3 类共 5 处高危旁路）** · **`24 / 24`（4 域 × 6 算子）变异 100% 捕获**。

| Domain ID | 业务场景定位 | Entities / Crosswalks | Calibers / Policies / Gates | Epistemic (`fact` / `supplied`) | Governance (`enforced` / `shadow` / `hold`) | `TODO` Blockers | Bypass Debt (`actual/max`) | Mutation Caught | Bundle SHA-256 |
|---|---|---|---|---|---|---|---|---|---|
| [`ad_performance_attribution`](domains/ad_performance_attribution/) | 广告投放、预算宪法与双口径归因 *(MVP)* | 7 / 25 | 27 / 14 / 4 | 2 / 12 | 15 / 24 / 2 | 38 | `20/20` | `6/6` | `09456b344436…` |
| [`affiliate_brand_guard`](domains/affiliate_brand_guard/) | 多国联盟品牌词防劫持与白名单门禁 | 5 / 8 | 5 / 7 / 3 | 3 / 4 | 8 / 3 / 1 | 2 | `5/5` | `6/6` | `83380fa29a66…` |
| [`compliance_sku_qualification`](domains/compliance_sku_qualification/) | 全球营销合规、医疗禁词与 SKU 参数锁 | 5 / 6 | 5 / 7 / 3 | 4 / 3 | 8 / 3 / 1 | 3 | `3/3` | `6/6` | `42bd648affac…` |
| [`omnichannel_margin_inventory`](domains/omnichannel_margin_inventory/) | 全渠道税费剥离净贡献与库存水位切款 | 5 / 6 | 6 / 7 / 3 | 2 / 5 | 10 / 2 / 1 | 4 | `9/9` | `6/6` | `c5260c992c15…` |
| **PORTFOLIO TOTAL (4 Domains)** | **跨境品牌出海全域语义联邦** | **22 / 45** | **43 / 35 / 13** | **11 / 24** | **41 / 32 / 5** | **47** | **`37 / 37`** | **`24 / 24`** | — |

### 4.2 `AD-Growth × AD-Agent` MVP 五处实盘破损收口与三项影子回放实证

1. **五处已核实实盘破损纳管 `[事实]`**：
   - **TCPL 双公式相差 53.33%**：`economics.py`（`$67.50`）与 `budget_constitution.py`（`$103.50`）并存且 `CONFLICTS#C24` 待裁决，通过 `disambiguation_group` 双口径徽章与 `TODO-confirm` 晋升锁阻断未签核公式冒充唯一 `enforced` 真值；
   - **止血线派生差异与 5 处冲突台账错配**：`shopify_stop_loss_roas_2d`（`0.70` vs `C15` 派生 `1.25`）及 `parameter_schema.py` 5 处 `source_ref` 编号错指，由 `conflict_binding.expected_topic_keywords` 精确拦截；
   - **`trigger_hub.py` 硬编码 `4.0`（已清零 `0/0`）与 `1500.0` 日预算散落 19 处**：前者已在 `feat/ontokit-hotwire-v1` 动态收口至 `policy_ceo_roas_green_min` 并将棘轮锁死为 `0`（`clean`）；后者以 `19/19` 封顶防新增；
   - **未知 SKU 静默回落 `"M9"` / `"M5"`（3 处已清零 `0/0`）**：`meta_preflight.py` 与 `kb_bridge.py` 全部 3 处回落已在热接线分支升级为 `VIOLATION_UNKNOWN_SKU` Fail-Closed，棘轮锁死为 `0`（`clean`）；
   - **飞书 Bot 泄漏 27 张 `hold_pending_signoff` 知识卡（已清零 `0/0`）**：`AD-Agent/src/kb_bot/kb.py` 已接入 `StagePolicy.visible_in`（`gate_feishu_bot_kb_retriever` `FILTERED` 契约）与 `kb_audit.py --strict` 零泄漏门禁，棘轮锁死为 `0`（`clean`）。
2. **三项 100% 只读影子回放实证（[`shadow_replay.py`](domains/ad_performance_attribution/integration/shadow_replay.py)）`[事实]`**：
   - **Case A（飞书 Bot 阻塞卡隔离）**：扫描实盘 `115` 张卡片，旧逻辑入索引 `115` 张（泄漏 `27` 张），新门禁保留 `88` 张、隔离 `filtered_items=27` 张，输出 `gate_verdict=FILTERED`、`epistemic_verdict=entailed_under_supplied_policy`；
   - **Case B（M9 TCPL 双公式防越权）**：实盘提取 M9 参数复算 `$67.50` vs `$103.50`（差额 `+$36.00` / `+53.33%`），验证 `in_todo_confirm_blockers=True` 且 `enforced_single_truth_blocked=True`；
   - **Case C（未知 SKU Fail-Closed）**：输入 `UNKNOWN_SKU_X99`，拦截旧逻辑静默回落 `M9`/`M5`，输出 `gate_verdict=VIOLATION`、`epistemic_verdict=entailed_from_facts`、`error_code=VIOLATION_UNKNOWN_SKU_OR_UNSIGNED_TCPL`。
3. **工程落地状态诚实边界**：
   - **已完成 `[事实]`**：`AD-Growth` 与 `AD-Agent` 特性分支 `feat/ontokit-hotwire-v1` 已植入纯标准库自包含只读契约包 `ontokit_ad_attribution/`（满足生产独立 Docker 容器零跨目录依赖），3 项高危旁路（共 5 处）已彻底清零并锁死 `max_allowed_occurrences: 0`，双仓全量原生 `pytest` 零回归通过，且 `scripts/verify_all.py` Gate 7 实跑三仓 `bundle_sha256` 逐字节一致性验签通过；
   - **待人工审阅合入与业务拍板**：`feat/ontokit-hotwire-v1` 特性分支合并上线、`CONFLICTS#C24` 唯一写库公式财务签核及 L4 线上 A/B 业务收益验证，仍须在人工审阅与维护窗口签核后推进。

---

## 5. 分层仓库全景导航

### 5.1 微内核、Schema、工作台与自动化总控门禁
| 路径 | 说明 |
|---|---|
| [`pyproject.toml`](pyproject.toml) · [`bin/ontokit`](bin/ontokit) | Python 包配置与免安装隔离执行入口（支持 `python3 -I ./bin/ontokit`，10 大子命令含 `export-soul-bridge`，统一 `0/1/2` 退出码） |
| [`schemas/ontokit-domain-v1.schema.json`](schemas/ontokit-domain-v1.schema.json) · [`schemas/sage-l2-semantic-pack-v1.schema.json`](schemas/sage-l2-semantic-pack-v1.schema.json) | Draft 2020-12 五元组领域契约 Schema 与面向灵魂仓 `D-68` / `Sage Store` / `Sage.app` 的 L2 语义桥接契约 Schema |
| [`src/ontokit/`](src/ontokit/) | 微内核源码：`schema.py` + `compiler.py`（编译核）、`ast_probes.py` + `independent_checker.py`（零共享校验核）、`mutate_runner.py`、`portfolio.py`、`blast_radius.py`、`loss_report.py`、`scaffolder.py`、`soul_bridge.py`、`workbench_exporter.py`、`server.py`、`cli.py` |
| [`web/`](web/) | **OntoKit Studio 2.0 前端工作台**：双受众语言引擎、3 场真钱救援首屏、`Sage.app` 零黑话预览与 `Sage Store` 4 款货架、4 步新手导览、静态工艺门禁 `lint:craft` 与浏览器 `Web Crypto SHA-256` 同构核 |
| [`artifacts/workbench/workbench-bundle.json`](artifacts/workbench/workbench-bundle.json) · [`artifacts/soul_bridge/`](artifacts/soul_bridge/) | 确定性工作台单文件快照（含 `soul_bridge`）与灵魂仓三份标准桥接工件（`sage-store-semantic-packs.json`、`sage-app-seller-cards.json`、`soul-contracts-pin.fragment.json`） |
| [`Dockerfile`](Dockerfile) · [`docker-compose.yml`](docker-compose.yml) · [`docs/workflows/deployment-tencent-and-pages.md`](docs/workflows/deployment-tencent-and-pages.md) | 腾讯云两阶段生产容器编排、可选宿主机只读 `SAGE_HUB` 挂载方案与双端部署运维 SOP |
| [`tests/`](tests/) | 零代码共享 AST 传递闭包断言、确定性编译、纯标准库契约验签、跨仓探针、四大业务域与工作台后端端到端单测（30 项全绿） |
| [`scripts/verify_all.py`](scripts/verify_all.py) · [`.github/workflows/ontokit-ci.yml`](.github/workflows/ontokit-ci.yml) · [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) | 单仓离线 / 双仓实盘双模 **8 道硬门禁（Gate 1–8）** 总控脚本、Python 3.12 + Node 22 CI 与 GitHub Pages 自动发布流水线 |

### 5.2 四大跨境业务域与无侵入接线包
| 路径 | 说明 |
|---|---|
| [`domains/PORTFOLIO_MATRIX.md`](domains/PORTFOLIO_MATRIX.md) | `ontokit portfolio` 自动生成的企业全域轻量本体联邦资产、共享实体主键对齐与债务棘轮总表 |
| [`domains/ad_performance_attribution/`](domains/ad_performance_attribution/) | 广告投放与双口径归因 MVP 域（含 `domain.yaml`、`dist/` 四件套、`reports/` 爆炸半径与损耗报告） |
| [`domains/ad_performance_attribution/integration/`](domains/ad_performance_attribution/integration/) | `AD-Growth` / `AD-Agent` 无侵入热接线补丁（`*.diff`）、只读影子回放 `shadow_replay.py` 与回滚操作指南 |
| [`domains/compliance_sku_qualification/`](domains/compliance_sku_qualification/) | 全球营销合规、多语种医疗禁令词与 SKU 硬件参数锁业务域（`domain.yaml` + `dist/` + `reports/`） |
| [`domains/affiliate_brand_guard/`](domains/affiliate_brand_guard/) | 多国多联盟品牌词防劫持、白名单排己与 SSRF 安全锁业务域（`domain.yaml` + `dist/` + `reports/`） |
| [`domains/omnichannel_margin_inventory/`](domains/omnichannel_margin_inventory/) | 全渠道 VAT 税费剥离净贡献底线、库存水位切款与挖角反制域（`domain.yaml` + `dist/` + `reports/`） |

### 5.3 跨场景 SOP、30 分钟接入作战手册与历史起步模板
| 路径 | 说明 |
|---|---|
| [`docs/workflows/leadership-5-slide-deck-and-demo-script.md`](docs/workflows/leadership-5-slide-deck-and-demo-script.md) | **《管理层 5 页 PPT 汇报蓝图与 5 分钟路演作战卡》**：5 页逐页标题/金句/真数据/配图与逐字口播 + 3 个尖锐 Q&A + 3 分钟点击清单 |
| [`docs/workflows/executive-pitch-and-beginner-guide.md`](docs/workflows/executive-pitch-and-beginner-guide.md) | **《零基础白话解读、领导汇报话术与灵魂仓生态卡位手册》**：1 分钟大白话破题、三笔商业大账 + 高管 5 问 5 答、三角色操作手册与 `Sage-Native-soul` L2 卡位图 |
| [`docs/workflows/domain-onboarding-playbook.md`](docs/workflows/domain-onboarding-playbook.md) | **《30 分钟新业务场景复制与 Agent 接线作战手册》**：5 分钟快筛 → 15 分钟建域自证 → 10 分钟纯标准库接线 → S6 运营与无损回滚 |
| [`docs/workflows/lightweight-ontology-sop-v4.md`](docs/workflows/lightweight-ontology-sop-v4.md) | **跨场景落地标准 SOP v4**：领域无关五元组 + 四大跨境限定词 Profile、`TODO-confirm` 硬锁、RCR 遥测与 K1–K7 退出机制 |
| [`docs/workflows/lightweight-ontology-sop-stable.md`](docs/workflows/lightweight-ontology-sop-stable.md) | 初版跨场景 7 步落地 SOP（历史稳定基线，只读保留） |
| [`docs/workflows/templates/`](docs/workflows/templates/) | 初版可复用起步模板四件套：`registry-items.md`、`platform-objects.md`、`check_registry.py`（支持 `--mutate-fixture`）、`integration-example.diff` |

### 5.4 架构推演、外部基准与历史审计档案
| 路径 | 说明 |
|---|---|
| [`docs/architecture/sage-native-soul-integration-adr.md`](docs/architecture/sage-native-soul-integration-adr.md) | **灵魂仓 `Sage-Native-soul` 正式集成 ADR**：L2 坐标、25 核心实体映射、`D04-05` 零黑话铁律与 `D-84` 三仓锁步发版列车接入 SOP |
| [`docs/architecture/ontokit-microkernel-spec.md`](docs/architecture/ontokit-microkernel-spec.md) | `ontokit` 微内核施工规范：零代码共享铁律、Canonical JSON SHA-256 握手协议与 10 大 CLI 契约（含 `export-soul-bridge`） |
| [`docs/knowledge/research/external-ontology-benchmark-202612.md`](docs/knowledge/research/external-ontology-benchmark-202612.md) | 五大外部本体参照系（Databricks / Ontology Anything / Open Ontologies / TrustGraph / LinkML·SSSOM）淘金与 Wave 1 盲区交叉审计 |
| [`docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md`](docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md) | 广告投放场景完整正式推演方案（Markdown 版，及自包含内联 SVG 版 [`...stable.html`](docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.html)） |
| [`docs/knowledge/methodology-lightweight-ontology-v3.md`](docs/knowledge/methodology-lightweight-ontology-v3.md) | 输入方法论：《轻量级本体企业落地方法论与 SOP 总纲（v3·标准与学术溯源版）》（专家配总裁，2026-12-17） |
| [`docs/knowledge/research/ontology-polish-log-20261218.md`](docs/knowledge/research/ontology-polish-log-20261218.md) | 10 轮多方法论打磨日志（48 → 54/60）：逐轮 lens、改动、回退与教训 |
| [`docs/knowledge/research/ontology-scope-audit.json`](docs/knowledge/research/ontology-scope-audit.json) | 独立审计原始记录：两仓语义资产 21 条 + 与目标冲突条款 14 条 + 交叉质疑 10 条 |
| [`archive/`](archive/) | 早期草稿、pre-polish 快照、第一轮综合稿与打磨脚本归档（仅作历史追溯，不作现行结论引用） |

---

## 6. 证据分级、脱敏约定与开源许可

- **证据分级**：`[事实]`（代码或只读命令可复核）、`[推断]`、`[推测]`、`[待核实]`、`[组织]`（组织层根因）、`[架构裁决]`、`[待 D1 实测]`。严禁把构建期 lint 当成运行时生效，严禁把离线 dry-run / 影子回放当成 L4 生产业务收益。
- **跨仓路径与脱敏约定**：仓库内统一以 `AD-Agent/...`、`AD-Growth/...`、`AI组织变革/...` 指代相邻业务仓；`SAGE_HUB` 指代包含相邻仓的工作区根目录，受控源码与文档零本机绝对路径硬编码（由 `scripts/verify_all.py` Gate 6 强制守卫）。
- **外部论断与待确认占位符**：Fivetran / unified.to / Apache Ossie / IAB / Morph-KGC / HICSS 等外部标准类论断保留原文 `[待核实]` 标记；`TODO-confirm:` 表示待业务负责人签核项，严禁由研发猜测数值填补。
- **来源与许可证**：案例背景源自跨境电商品牌出海投放知识治理与决策引擎双仓实践；方法论 v3 原文由「专家配总裁」整理（2026-12-17，获授权收录）；全仓采用 **MIT License**，详见 [`LICENSE`](LICENSE)。
