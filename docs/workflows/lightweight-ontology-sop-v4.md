---
title: 跨境电商企业轻量本体跨场景落地标准 SOP v4
doc_type: workflow
module: ontology
topic: lightweight-ontology-cross-scenario-sop-v4
status: stable
created: 2026-12-19
updated: 2026-12-19
owner: self
source: human+ai
---

# 跨境电商企业轻量本体跨场景落地标准 SOP v4

> **与 v3 / stable 基线的演进关系**：本文件为 [`lightweight-ontology-sop-stable.md`](lightweight-ontology-sop-stable.md) 的可执行工程演进版（v4）。原 `stable` 文档保持只读基线不动；v4 彻底解耦广告场景专属字段假设，采用「领域无关五元组微内核 + 四大可插拔业务限定词 Profile」两层架构，面向跨境电商品牌出海全业务场景（广告投放、合规风控、联盟防劫持、全渠道毛利库存）落地 `ontokit` 零信任编译与门禁体系。
>
> **证据标注纪律**：`[事实]`、`[推断]`、`[待核实]`、`[架构裁决]` 严格区分；严禁将 L1 静态检查或 L2 离线 dry-run 冒充 L4 生产业务收益。

---

## 1. 核心理念定义

`[架构裁决]` **「轻量级 = 零冗余基础设施 + 代码与 Git 原生 + 决策/真钱/合规边界收敛；门禁 = 零信任重装级」**。

1. **轻量级底座（Zero Bloat）**：不引入 OWL2 推理机、RDF/Turtle 三元组库、SPARQL、pySHACL、R2RML/OBDA 或分布式图数据库基础设施；全部契约以 `domain.yaml` + Draft 2020-12 JSON Schema + 确定性 `ontology.lock.json` 驻留 Git，由纯 Python 标准库（及编译期可选 PyYAML/Pydantic）原生消费。
2. **真钱/合规边界收敛**：不追求全域大而全概念建模；只收敛到直接影响真金白银预算、P0 合规否决、跨面数据权限与口径对账的 10–30 个高杠杆核心概念与规则。
3. **零信任重装门禁（Zero-Trust Heavy Gate）**：
   - **编译与校验物理隔离**：`compiler.py` 与 `independent_checker.py` 零代码共享，防「既当运动员又当裁判」；
   - **Cheapest-Path-First**：门禁 100% 走确定性 AST/Schema/Hash/枚举校验，零 LLM 依赖；
   - **Proof-Before-Output & Fail-Closed**：违例对象阻断生效并入 `held` 队列附结构化 `reason`；未知枚举、悬空指针、越级 `TODO-confirm` 一律硬失败，禁止静默回落；
   - **变异自证（Mutation Self-Proof）**：每道门禁必须通过内置变异测试证明「故意破坏必红」，禁止空转假绿。

---

## 2. 完整 7 步执行总表（S0–S6）

### 退出码与状态契约（全步骤通用）
- **`exit 0`（PASS）**：全部门禁与前置检查通过。
- **`exit 1`（VIOLATION / FAIL）**：发生契约违例、哈希篡改、非法晋升、主题错配或旁路超标，CI 强制阻断。
- **`exit 2`（NOT_RUN / PRECONDITION_MISSING）**：前置环境变量（如 `SAGE_HUB`）、外部语料或只读凭据未就绪，明确记为**「未运行（Not Run）」**，**严禁**等同于 `exit 1` 失败，亦**严禁**误触发 Kill Criteria。

| 步骤 | 前置输入 (Inputs) | 核心动作 (Actions) | 标准编译/交付物 (Artifacts) | 自动化布尔门禁 (Boolean Gates) | 失败回滚与退出判据 (Rollback & Kill Criteria) |
|---|---|---|---|---|---|
| **S0 盘点取证** | 目标业务仓代码、配置表、台账文档、现有消费面列表（Web/MCP/Bot/CLI） | 只读遍历源码与台账，清点词表、阈值、规则、硬编码旁路与消费面；区分「有声明」与「消费端生效」 | 资产盘点矩阵、`[事实]`/`[推断]`/`[待核实]` 证据清单、存量硬编码债务基线表 | 100% `[事实]` 条目附带真实相对路径 + AST 符号或行号；0 消费者层显式标注「无生效点」 | 若目标仓路径不可达或只读凭据缺失 → `exit 2`（未运行，不立项不回滚）；若发现已存在完整生效层且破损面为 0 → 直接终止立项，零代码侵入 |
| **S1 切片与 Profile 选型** | S0 资产矩阵与高风险/烧钱破损清单 | 圈定 10–30 个高杠杆业务概念/规则，选定对应 `DomainQualifierProfile`，起草不做清单与能力问题集 | `domains/<id>/domain.yaml` `manifest` 段、场景边界与不做清单、ADR 选型记录 | `manifest.qualifier_profile` ∈ 受控 Profile 集；每条目映射到真实决策、合规闸或跨面查询；标准栈零引入 | 若切片膨胀为全域百科或无明确真钱/合规消费点 → 裁回 S1 缩表；不触碰目标业务仓 |
| **S2 五元组建模与权威锚定** | S1 切片清单、目标仓权威代码符号、冲突裁决台账（如 `CONFLICTS.md`） | 编写五元组 `domain.yaml`：实体映射（附 SSSOM 精度）、口径限定词、`fact`/`supplied_policy` 规则、三态 `ActionGate`、AST `code_binding` 与 `forbidden_bypasses` 棘轮 | `domains/<id>/domain.yaml`（通过 Draft 2020-12 Schema 校验） | Draft 2020-12 Schema 校验 `exit 0`；非 `exact` 映射 100% 带非空 `difference_note`；`supplied_policy` 100% 带 `owner` + `review_cycle_days`；不复制第二份业务数值权威 | Schema 违例或 `TODO-confirm` 试图标为 `enforced` → `exit 1` 阻断提交；仅修正 `domain.yaml`，不影响目标仓 |
| **S3 零信任编译与锁文件生成** | 通过 S2 的 `domain.yaml` 与 Schema 文件 | 执行 `ontokit compile` 产出确定性排序的 `ontology.lock.json`（含 `bundle_sha256`、`item_sha256`、`todo_confirm_blockers`）、派生 Markdown 字典与只读 MCP 资源 JSON | `artifacts/<id>/ontology.lock.json`、派生字典/资源文件、`loss_report` 投影报告 | 重生成后 `git diff --exit-code` 为空（`hand_written_values == 0`）；`bundle_sha256` 确定性可复现；含未决 `TODO-confirm` 或 `pending` 冲突的条目自动锁定不可晋升 `enforced` | 发现人手直改锁文件或 `hand_written_values > 0` → `exit 1` 触发 **K4**，立即下线生成物并回滚至上一合法锁提交 |
| **S4 消费端接线与三态门禁落地** | `ontology.lock.json`、目标仓运行时入口（决策引擎、MCP、Bot、巡检 CLI） | 在目标仓用纯标准库加载锁文件，替换硬编码旁路与静默回落，输出 `_provenance` 运行时回执（`bundle_sha256` + `epistemic_verdict` + `gate_verdict`） | 消费端接线 PR/补丁（零新增第三方依赖）、影子对照 `dry_run` 差集报告 | 未知枚举 fail-closed（`VIOLATION` + 确定性 `error_code`）；跨消费面可见性一致（`FILTERED` 附 `loss_report`）；同一输入切换改读点影子差集可解释（G5） | 接线回归失败或影子差集异常 → 仅 revert 对应消费端接线 commit（保留单仓确定性 bug 修复与静态门禁）；语料不足 → `exit 2`（G5 未跑，不触发 K2） |
| **S5 独立校验与变异门禁入 CI** | `domain.yaml`、`ontology.lock.json`、目标仓源码树（`SAGE_HUB`） | 在 CI 挂载 `ontokit check --strict` 与 `ontokit mutate-test`；执行 `blast-radius` 变更影响评估与 AST 零代码共享测试 | CI 门禁流水线、6 类内置变异算子自证报告、跨仓只读断言结果 | `independent_checker.py` 与 `compiler.py` 零 import 耦合；`ontokit check` `exit 0`；6 类变异算子 6/6 触发 `exit 1` 且点名原因（G3/K7）；禁止替身脚本 | 变异测试不红或检测到 `sys.exit` 替身 → `exit 1` 触发 **K1 / K7**，回滚跨仓联动层，单仓 lint 独立保留；目标仓未挂载 → `exit 2`（未运行） |
| **S6 运营遥测、复审与退出** | 生产消费端 `_provenance` 日志、检索与引用遥测、`review_cycle_days` 到期清单 | 按 `≤0.5h/周` 封顶巡检：追踪 **检索-引用健康度（Retrieval-to-Citation Ratio）**、复核到期 `supplied_policy`、逐月清零 `tracked_debt` 旁路棘轮 | 周度治理清单、季度 `supplied_policy` 复审记录、检索-引用健康度报表 | 90 天窗口内存在真实消费端 `_provenance` 痕迹（拒绝以 CI 红灯数、静态命中率或 git 提交占比冒充）；单 owner 投入 `≤0.5h/周`（G6） | 90 天零真实消费痕迹 → 触发 **K5**，自动下线 L5 投影生成物，保留已验证的单仓代码修复与核心 lint |

---

## 3. 两层解耦架构（领域无关微内核 + 四大跨境电商 Profile）

为彻底消除原 `lightweight-ontology-sop-stable.md` §6 将 `currency`/`tax_included`/`attribution_window` 硬编码进通用规范的问题，SOP v4 强制实行**内核与限定词 Profile 分离**。

### 3.1 底层：领域无关五元组微内核（全业务场景共享）
1. **`EntityCrosswalk`（实体与跨系统映射）**：定义 canonical 实体主键，以及外部系统原词到内部统一词的映射；强制标注 SSSOM 精度（`exact | narrow | broad | derived | unmapped`），非 `exact` 必写 `difference_note`。
2. **`CaliberSpec`（口径规格）**：定义计算公式、分子/分母、数据类型、单位、Profile 限定词字典、双口径消歧组（`disambiguation_group` + `qualifier_badge`）与治理状态。
3. **`PolicyRule`（策略与事实规则）**：统一承载阈值、禁令词、白名单、可见性过滤等规则；强制区分 `epistemic_kind`（`fact` vs `supplied_policy`），绑定冲突裁决台账与主题关键词防错配。
4. **`ActionGate`（消费面三态动作门禁）**：绑定具体 MCP 工具、Bot 检索器、HTTP 端点或巡检 CLI，定义最低 RBAC 角色与 `ALLOWED / FILTERED / VIOLATION` 三态契约及 `fail_closed: true` 硬约束。
5. **`CodeBinding & ProvenanceReceipt`（源码符号锚点与审计凭条）**：通过 AST 符号定位目标仓实现，通过 `forbidden_bypasses` 棘轮扫描封堵旁路，并在运行时输出含 `bundle_sha256` 的 `_provenance` 回执。

### 3.2 上层：跨境电商四大可插拔限定词 Profile（`DomainQualifierProfile`）

| Profile ID | 适用业务场景 | 必填限定词枚举 (`qualifiers`) | 典型实体映射 (`EntityCrosswalk`) | 核心红线与事实/策略锚点 (`PolicyRule`) | 三态门禁动作 (`ActionGate`) |
|---|---|---|---|---|---|
| **`ad_performance_attribution`** *(MVP)* | 广告投放、预算宪法与双口径归因 | `currency` (`USD\|RMB\|EUR\|GBP\|N/A`)<br>`cost_scope` (`media_only\|media_plus_gtm\|all_marketing\|N/A`)<br>`tax_included` (`pre_tax\|vat_included\|N/A`)<br>`attribution_window` (`7d1d\|1dClick\|7d\|14d\|180d_ltv\|N/A`) | Meta `adset_name` / Amazon `ad_group_name` (`broad`); Amazon `7daytotalsales\|14daytotalsales` → `sales` (`narrow`); 渠道/市场/SKU canonical 归一 | TCPL 双公式分流；止血线 0.70 vs C15 派生一致断言；`trigger_hub` ROAS 4.0 单点化；`1500.0` 日预算收口；L0 追踪 P0 熔断（EQ `<4.0`、延迟 `>6h`） | `ALLOWED`：输出带双口径 badge 诊断工单；<br>`FILTERED`：Bot/MCP 隐藏 `hold_pending_signoff` 卡并输出 `loss_report`；<br>`VIOLATION`：未知 SKU/市场或 EQ<4.0 硬熔断（`P0_HALT_FROZEN`） |
| **`compliance_sku_qualification`** | 全球营销合规、医疗禁令词与 SKU 硬件参数锁 | `market_regime` (`NA_FDA_FTC\|EU_CE_MDR\|UK_ASA\|GLOBAL`)<br>`claim_class` (`medical\|hardware_spec\|insurance\|environmental\|comparative`)<br>`disclosure_required` (`na_ftc\|eu_local_lang\|none`) | SKU 硬件事实（`max_suction_mmhg`/`noise_db_max`/`cup_capacity_ml`/`weight_g`）；多语种医疗禁词（英/德/法/中）与视觉否定短语剥离 | **客观事实（`fact`）**：`"prevent sids"`/`"cure mastitis"` 等医疗禁令词、`SKU_TRUST_FACTS` 硬件数值精确锁、EU 禁 US 医保话术；**策略（`supplied_policy`）**：3s Hook `≤12` 词、单句利益点 `≤2` 个 | `ALLOWED`：`PASS_PRELIMINARY_SCREEN`；<br>`FILTERED`：`REVISE_REQUIRED` / `HUMAN_FINAL_REVIEW_REQUIRED`（如婴儿出镜提示）；<br>`VIOLATION`：`BLOCKED_VETO` 硬否决，禁止放行发布或入库 |
| **`affiliate_brand_guard`** | 多国多联盟防劫持、白名单排己与拒付证据包门禁 | `country_market` (`US\|CA\|GB\|DE\|FR\|EU`)<br>`keyword_tier` (`TM_CORE\|TM_SKU\|TM_PLUS_COUPON`)<br>`evidence_grade` (`verified_redirect_chain\|serp_snapshot\|heuristic_prior`) | 竞价着陆域名 → `SELF_OFFICIAL \| AUTHORIZED_PARTNER \| AMAZON_OFFICIAL_STORE \| COMPETITOR \| COUPON`；联盟跳转链指纹归一；广告付款主体（`official_ad_payers` 规划态） | **事实（`fact`）**：官方与授权伙伴域名白名单（`momcozy.com` 等）、竞品/优惠券域名清单、SSRF/IPv6 解包安全锁；**策略（`supplied_policy`）**：佣金流失启发式先验（CVR 3.5% / 佣金 12%） | `ALLOWED`：`PASS_OFFICIAL_OR_AUTHORIZED`（须有已核实跳转证据）；<br>`FILTERED`：`P1_UNATTRIBUTED_REVIEW`（仅展示声称、缺证据降级人审）；<br>`VIOLATION`：`P0_BRAND_HIJACK_DISPUTE` 触发拒付证据包与冻结返佣 |
| **`omnichannel_margin_inventory`** | 全渠道税费剥离净贡献底线与库存水位联动切款 | `sales_channel` (`shopify_dtc\|tiktok_shop\|amazon_halo\|amazon_ppc`)<br>`tax_regime` (`NA_PRE_TAX\|EU_VAT_OSS\|UK_VAT`)<br>`margin_basis` (`base_gross\|net_after_commission_discount\|contribution`) | 全渠道 SKU 主键（`M9/M5/S12_PRO/AIR_1/V2/JELLY_BRA`）、Amazon ASIN ↔ SKU、地区税率与汇率画像（`MARKET_PROFILES`） | **事实（`fact`）**：EU VAT-OSS 税率剥离公式、退款率校正、平台佣金结构；**策略（`supplied_policy`）**：库存安全底线 `≥90%`、渠道净毛利红线（Shopify `40%` / Amazon `35%` / TikTok `20%`）、Data Hub 预算熔断 cap | `ALLOWED`：`GREEN_CLEAR` 放行常规放量与折扣测款；<br>`FILTERED`：`MARGIN_REDLINE_LOCK`（禁单品降价，改派组合装/医保卖点）；<br>`VIOLATION`：`INVENTORY_FREEZE_LOCK` 或 `BudgetBlocked` 硬冻结站外扩量与付费采集 |

---

## 4. 生命周期与运营治理规范

### 4.1 `TODO-confirm` 晋升硬锁（Anti-Guessing Promotion Lock）
`[架构裁决]` 为防止未核实口径或悬而未决的冲突被悄悄编译为生产铁律，实施两道不可绕过的硬锁：
1. **限定词/阈值未决锁**：当任意 `CaliberSpec` 的必填 `qualifiers` 或 `PolicyRule` 的 `value` 命中正则 `^TODO-confirm:\s+.+` 时，其 `governance_state` 最高只能设为 `shadow_audit` 或 `hold_pending_signoff`；若设为 `enforced`，`ontokit compile` 与 `ontokit check` 必须同时以 `exit 1` 阻断，并将其列入 `ontology.lock.json` 的 `todo_confirm_blockers` 数组。
2. **冲突未裁决锁**：当 `PolicyRule.conflict_binding.resolution_state == "pending"`（对应台账 `⏳ 待裁决`，如 `CONFLICTS#C24–C30`）时，同样禁止晋升为 `enforced`；仅当业务完成裁决并回填台账为 `resolved` 或 `clarified` 后，方可经 PR 变更为 `enforced`。

### 4.2 `fact` vs `supplied_policy` 变更审批与运行时回执差异
| 维度 | `fact`（客观事实） | `supplied_policy`（业务管理假设） |
|---|---|---|
| **覆盖范围** | 法律法规禁令（如 FDA/CE/防止 SIDS）、硬件实测参数（吸力/噪音/容量）、平台税率公式、官方域名归属、数学恒等式 | 目标 ROAS、CAC 天花板、止血线系数、渠道净毛利底线、库存安全水位、采集费用上限、放量节奏 |
| **Schema 必填约束** | 须附权威来源绑定（`bindings` 或 `upstream_raw_source_ref`）；`review_cycle_days` 可选 | **强制必填 `owner` 与正整数 `review_cycle_days`**（由 Draft 2020-12 `if/then` 强约束） |
| **变更审批路径** | 以客观证据核验为准（法务/硬件规格书/平台公告），变更立即生效且无需周期性重申 | 须经 `owner` 显式签核；超过 `review_cycle_days` 未复审自动进入 S6 过期提醒清单，连续两周期未复审降级为 `shadow_audit` |
| **运行时回执标识** | `_provenance.epistemic_verdict = "entailed_from_facts"` | `_provenance.epistemic_verdict = "entailed_under_supplied_policy"`（提醒调用方该结论依赖管理假设） |

### 4.3 S6 运营期检索-引用健康度监控与通用 Kill Criteria（K1–K7）
- **检索-引用健康度（Retrieval-to-Citation Ratio）**：
  - 定义：`RCR = cited_count / retrieved_count`（统计窗口：滚动 30 天消费端日志）。其中 `retrieved_count` 为问答/Agent 检索到本体条目或锁文件上下文的次数，`cited_count` 为最终输出答案、工单或 `_provenance` 回执实际引用该条目 `id` / `registry_ref` 的次数。
  - 诊断阈值：`RCR` 持续偏低（高检索、低引用）说明上下文注入存在噪声稀释或字段格式不可读（如 `AD-Agent/src/graph_query/__init__.py` 冲突边被 `sourced_from` 挤出），须优先优化投影与排序，而非继续堆砌新节点。
- **通用化 K1–K7 退出机制**（继承广告案例内核，去除具体数字硬编码）：
  - **K1（门禁接线失效）**：`ontokit mutate-test` 任一核心变异算子未触发 `exit 1` → 回滚跨仓联动层与锁文件投影，保留已验证的单仓确定性修复与单仓 lint。
  - **K2（改读点影子不敏感）**：同一输入下切换硬编码与注册表单点产生的离线影子差集为空 → 停用公网投影与「提升决策质量」表述，保留本体 Schema 与单仓门禁；前置语料不足记 `exit 2`（未运行），不触发 K2。
  - **K3（指针悬空或主题错配）**：CI 首次出现悬空引用或 `expected_topic_keywords` 失配 → 立即锁定目标投影为 off，须修复并通过 `mutate-test` 复验后解锁。
  - **K4（手改派生锁文件）**：`ontology.lock.json` 与重编译结果哈希不一致或出现 `hand_written_values > 0` → 立即下线该域派生投影，禁止手工编辑锁文件。
  - **K5（CI 漏跑或 90 天零消费）**：CI 跳过 `check`/`mutate-test` 按假绿处置；连续 90 天消费侧日志零 `_provenance` 消费痕迹 → 自动下线投影生成物，保留核心校验与代码修复。
  - **K6（上游基线漂移）**：目标仓未合并提交落地后改变验收基线 → 暂停后续扩建并先重跑 S0/S5 复测对齐。
  - **K7（门禁假绿防伪）**：校验与编译存在代码共享（违反零共享铁律），或测试使用 `sys.exit` 替身绕过真实脚本 → 立即判假绿并回滚对应联动层。
