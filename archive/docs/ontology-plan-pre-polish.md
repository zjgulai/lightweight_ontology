---
title: 跨境电商广告投放·轻量本体落地终稿（对齐与引用门禁方案）
doc_type: architecture
module: ontology
topic: ad-lightweight-landing
status: draft
created: 2026-12-18
updated: 2026-12-18
owner: self
source: human+ai
---

# 0 先校对理解，再给结论

你说「不知道理解对不对」。先把最要紧的一条摆正：**你对「从哪里出发」的理解需要修正，而这直接改变方法论文档结论的适用性**。

方法论 v3 的一句话结论是「企业真正要回答的不是『要不要建本体』，而是选对 profile、用对方法论、配好工具链」（`./docs/knowledge/methodology-lightweight-ontology-v3.md`，下文简称「方法论 v3」）。这句话的前提是「手上还没有本体」。你的实际状态不是这样：

- [事实] `AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/` 下已有 classes.json 28 类（4 条 parent 继承 + 1 个 abstract）、relations.json 27 关系（带 domain/range/cardinality）、terms.json 18 条 `type: skos:Concept`、rules.json 17 条；实例层逐分片累加 1394 节点 / 2540 边 / 35 分片（70 个文件），`graph/tools/validate.py` 实跑 PASS 0 error 0 warning，且 `AD-Agent/.github/workflows/ci.yml:20-23` 有独立 graph validate + `kb_audit --strict` 两个 step。
- [事实] `graph/README.md:15-16` 自己写明：「本目录是 ad-agent-qa 的**语义层**」「设计对齐语义底座（SKOS-lite 模式层 + JSON 实例层），不建语义数据库」。
- [事实] 另一仓也有一份口径本体：`AD-Growth/ad_growth/parameter_schema.py` 的 `PARAMETER_SCHEMA` 43 键，43/43 带 `unit/caliber/formula/source/min/max/step`，分 5 组（ceo_caliber 7 / channel_ogsm 10 / g0_g8_gates 15 / tcpl_80_20 8 / right_brain_intel 3），被 28 个 py 文件经 `runtime_config.py` 消费，DuckDB 可热覆盖。
- [事实] 你自述的「996 节点图谱」来自 `AD-Agent/README.md:8`「59 张知识卡 / 313 条原子 QA / 996 节点·2039 边领域本体图谱」。这是**过期的人写数字**：`docs/knowledge/ad-agent-qa/INDEX.md:197` 写 1231 节点 / 2316 边，磁盘实测 1394 / 2540，`graph/dist/graph.json` 的 stats.nodes=1393（跨分片重复 `ad:metric:aov` 两份、first-wins 吞掉一份）。同一事实三处互斥取值。README:57 的「内部考核口径字典 ROAS≥4.0 优、CAC≤¥150」内容属实，但载体是一张 markdown 表（`cards/fundamentals/momcozy-internal-metrics.md`），不是机器可读实体。

**你的理解哪里对**：把方法论 v3 的四件事当判断坐标系是对的；怀疑「轻量方案隐性成本被低估」是对的（本仓有实证，见 §1.3）；怀疑「关键数据缺出处」是对的（43/43 的 source 是不可解引用自由文本）；认为要先做 A/B 再下结论是对的（§2 V6）。

**哪里需要修正**：(1) 「要不要建本体」在本场景不是待决问题，已建了两套半，第三仓 `AI组织变革/docs/08-data/` 还有 21 份 SEMANTIC-CONTRACT 与 4/5 完成的 FLOW-09 本体试点；(2) 「选对 profile」这条结论在你这里不适用——你已在 `AI组织变革/docs/08-data/SEMANTIC-LAYER-STRATEGY.md` §1 与 `FLOW-09-ONTOLOGY-PILOT.md` §3 明文否决「不生成 RDF/OWL 文件、不引入语义数据库、不做自动化本体推理」，两仓 py/toml/yml 对 `rdflib|pyshacl|shacl|ontop|sparql|jena` 命中 0。正确答案是**不选任何 OWL2 profile**；(3) 「996 节点」这一事实不是「已有一个小图谱，可以照方法论再建一层轻量本体」，而是「已有一个进 CI 的模式层 + 一个比自述大 40% 的实例层，且自述数字本身已腐坏」——起点必须从盘点与量破损开始，不是从建模开始。

**结论（一页读完）**

| 四问 | 一页答案 |
|---|---|
| 从哪里出发 | 盘点已有资产、量已核实破损面，不是建模（§1.1、§1.2） |
| 创建的必要性 | 跨仓运行时读取 = 0，且投递 / 门禁 / 溯源指针 / 错值四处破损已实测（§1.2） |
| 价值 | 分层见 §2 开头：确定可得 ≈1 sprint；条件价值仅 G3+G5 双过；不主张决策质量提升 |
| 路线 | W1 坐实与修复 → W2 门禁接线 → W3 别名与错值 → W4 实验门 G5 → W5 条件启用（§5） |

[推断] 必要性等级：**有条件建，但建的不是本体，是「对齐 + 引用门禁」工程**。[事实] 依据：AD-Growth 全仓对 AD-Agent schema 的运行时读取 = 0（`grep kb_search|kb_conflicts|kb_get_card|kb_graph` 命中 0），60 个 MCP 工具中涉 AD-Agent 的仅 2 个且均为单向写/探活；43/43 的 source 是自由文本且已核实 ≥5 处指错；`kb_audit.py:248` 使枚举外 status 仅 WARN 不阻断，27 张 `hold_pending_signoff` 卡在 `--strict` 下静默通过。[推断] 立项理由只剩一条可检验主张：跨仓引用闭合可证伪，由 G3 变异测试判定；文档、注释、prompt、CI 脚本同样可实现「改一处，另一侧的 CI 会红」，故不构成「本体不可替代」的证据。

**判据编号（G1–G6；`CONFLICTS.md` 的 C1–C30 编号保持原样，勿混用）**

| 编号 | 唯一布尔判据 |
|---|---|
| G1 | 删 `graph/instances/` 或写枚举外 status 时，CI 至少一条断言变红 |
| G2 | 本层交付物中人写数值/枚举/计数 == 0，且每个口径数字可 grep 到派生代码位置 + ≥1 条 CI 断言 |
| G3 | 改 `rules.json` 的 `ad:rule:eq-primary` 或重排 CONFLICTS C 编号 → 对侧 CI 变红（引用闭合可证伪） |
| G4 | 类型化口径只覆盖已核实同名不同域案例；实现限定为既有 43 键加引用字段 + 一处断言；偏差须显式申报 |
| G5 | W4 工单差 ≥15% 且方向可被 CONFLICTS 解释；<15% 停止 |
| G6 | ≤0.5h/周 投入封顶且自动下线线可判 |

**建什么（全部加法，零新概念、零新依赖、零新真相源）**
1. 四类 bug：投递（`AD-Agent/Dockerfile:18-25` COPY 白名单无 `graph/`，:27 仍跑 graph-export；`src/kb_ops/graph_export.py:185-187` 三处 `write_text` 无零输入守卫）、门禁（`src/kb_bot/kb.py:106,201` 无 `visible_in`；`src/kb_audit.py` WARN→FAIL）、别名（市场 9 套 / 渠道 3 套 / SKU 3 份，删 3 处静默回落）、已核实错值（TCPL 双公式、`ad_growth/trigger_hub.py:371` 硬编码 4.0、`1500.0` 19 处收口）。
2. 一条断言：起步工件 `check_registry.py` + 一段 CI，先量出「5 条 C 引用 lint + 38 条自由文本名称解析」的 `hit/dangling/mismatch/unresolved` 四清单基线，再让 `--mutate-fixture` 证明门禁自证会响。
3. 派生统计：README / INDEX / `docs/MCP_STANDARD_v1.md` 的互斥数字改由单点派生 + diff 断言。

理由逐条见 §3.1，执行口径见 §3/§4。

**第一周**：D1 两项实测、D2–D3 lint 基线、D4–D5 交付，逐日展开与验收见 §5。动手前重测 delta：[事实] AD-Agent 本地领先 `origin/main` 2 个提交（b1a8a3a、9452b24），`tests/test_kb_t_w4_07_signoff.py:70-75` 已断言 `visible_in(HOLD, formal/internal) is False`，W4-07 可能已做掉门禁侧一半，不能照清单全做。

**对外名称**：「口径注册表 + 引用门禁」，不叫「轻量本体」。**双 kill 条款**：G3（变异测试变红）与 G5（口径 A/B 工单差 ≥15%）任一不过，即降级为「不该建」，只保留第一周修复。

---

# 1 必要性：从哪里出发、创建的必要性在哪

## 1.1 已建两套半，故「建本体」是伪命题

| 已有资产 | 规模（实测） | 状态 |
|---|---|---|
| AD-Agent 模式层 | 28 类 / 27 关系 / 18 SKOS 术语 / 17 规则，4 文件 | `schema_version` 停在 0.1.x，最后修改 2026-12-06；`validate.py` 进 CI |
| AD-Agent 实例层 | 1394 节点 / 2540 边 / 35 分片 | 节点 `@id/@type/label/src` 各 100%，边 `@type/source/target/ref` 各 100% |
| AD-Growth 口径注册表 | 43 键 / 5 组，43/43 带 8 字段 | 被 28 个 py 文件消费，被 `tests/test_step6_runtime_config.py:29` 断言 source 非空 |
| AI组织变革语义底座 | 33 份 md + 3 json，21 份 SEMANTIC-CONTRACT | [待核实] `SEMANTIC-CONTRACT-SCN-011.md` 于 2026-11-24 评审通过、16 条；第三仓不在本次两仓实测范围 |

[事实] 用户自家已否决第三条路：`SEMANTIC-LAYER-STRATEGY.md` §1「不生成 RDF/OWL 文件、不引入语义数据库、不接入真实数据」，§2「明确不做：区块链六证明、语义数据库部署、多模态本体、自动化本体推理」；`FLOW-09-ONTOLOGY-PILOT.md` §3 同口径。

[推断] 结论：真正可辩论的只剩「该不该投入第三层（绑定与门禁）、投入多少、何时停」。方法论 v3 §三「判断要不要建本体，本质是判断这四件事你卡在哪一件」这一坐标系仍然有效，只是答案落在第一件事的后半段——不是「统一语义」，而是「让已有的两套统一语义互相可校验」。

## 1.2 缺的那一层：引用闭合 + 可失败门禁（已核实破损面）

**跨仓零读取。** [事实] AD-Growth 全仓 `grep kb_search|kb_conflicts|kb_get_card|kb_graph` 命中 0；涉 AD-Agent 的 2 个 MCP 工具在 `AD-Growth/ad_growth/mcp_intel_admin_tools.py:145,150`，均为探活/单向写投递。唯一语义缝是 `ad_growth/kb_bridge.py:442-446` 手抄的 5 个 `ad:` IRI（ad:Competitor / ad:Product / ad:Symptom / ad:Action / ad:KnowledgeAsset），当前 5/5 与 classes.json 有效，但无任何代码 import classes.json 做校验，AD-Agent 改名两仓 CI 都不会红。

**溯源指针已指错且不可发现。** [事实] 43/43 的 source 是不可解引用自由文本，`tests/test_step6_runtime_config.py:29` 只 `assert item["source"]`。已复核 5 处错配：

| 位置 | 现写 | 实际 |
|---|---|---|
| `ad_growth/parameter_schema.py:79` | CAC → C2 | CAC 裁决实为 `CONFLICTS.md:42` 的 C20 |
| `ad_growth/parameter_schema.py:523` | CTR → CONFLICTS C3 | 实为 C4 |
| `ad_growth/parameter_schema.py:142` | 止血线 → CONFLICTS C1 | 实为 C15「ROAS 止血线 <0.7x（盈亏平衡×0.7）」 |
| `ad_growth/parameter_schema.py:157` 与 `:232` | `paid-media-strategy` 的 35% | 该文件 `SKILL.md:20` 的 35% 语境是受众渗透率，非毛利率 |

[事实] AD-Growth 的 `tests/ scripts/ .github/workflows/` 对 `CONFLICTS|rules.json|classes.json|momcozy-internal-metrics` grep 命中 0；`ci.yml:29-34` 仅 compileall + pytest。编号漂移没有任何机制能捕获。

**同名不同域错值三处已烧过（这是「普通常量表结构挡不住」的硬证据）。**
- [事实] TCPL 同仓两个值：`ad_growth/economics.py:88-91` 的 `effective_aov/target_roas` 得 $67.50（M9 默认路径 269.99/4.0），`ad_growth/budget_constitution.py:277-279` 的 `effective_aov×allowable_margin` 得 $103.50（实跑 `calibrate_tcpl_three_step(sku_code='M9')`），差 53%；`ad_growth/meta_preflight.py:216` 用后者写进 Meta Campaign 名与自动化规则。一个管诊断工单，一个管真金白银的平台规则。
- [事实] 止血线：CONFLICTS C15 声明为派生量（盈亏平衡×0.7，M9 应 1.25），代码取绝对标量 0.70（`decision_engine.py:286` 经 `caliber_exec_usd.ad_stop_loss_roas_2d` 读取），0.55~1.25 区间每条该关的广告继续烧。`economics.py:93` 已算出 `breakeven_roas=100/margin` 却不用。
- [事实] 有效 AOV：`AD-Agent/docs/knowledge/ad-agent-qa/glossary.md:35` 用退款率，`ad_growth/economics.py:83` 用 `proposed_discount_pct`（折扣率）。

**枚举分裂与静默回落。** [事实] 地域/市场至少 9 套独立定义且 GB 与 UK 并存（`budget_constitution.py:21-45` 仅 NA/EU、`brand_aff_service.py:20` 用 US/CA/GB/DE/FR、`category_live.py:27` 的 Literal 用 UK、`compliance_gate.py:257` 对 `market∉{NA,EU}` 硬 raise）；渠道 3 套（`economics.py:14-42` 的 shopify_dtc/amazon_halo、`causal_incrementality.py:37-39` 的 meta_scaling/amazon_ppc、`meta_preflight.py:29` 的 TEST/SCALE/RETARGET）；SKU 别名 3 份且未知时静默回落不一致：`economics.py:72` → M9、`budget_constitution.py:260` → M5、`kb_bridge.py:302`（return 语句）→ M5。未知 SKU 落到旗舰 M9 会放行本该被毛利闸拦下的方案。唯一做过 GB/UK 互认的是 `provider_clients.py:254,344`，属点状修补，无全局归一函数。

**产线可达性破损。** [事实] `AD-Agent/Dockerfile:18-25` COPY 白名单列 `src/`、`cards/`、`qa/` 与 7 个 md，确无 `graph/`，:27 仍 `RUN python -m kb_ops graph-export`；`src/kb_ops/graph_export.py:185-187` 三处 `write_text` 无零输入守卫（main() :362-372 亦无）；`src/kb_ops/web/service.py:174-178` 见 dist/graph.json 存在即不重建；`.dockerignore:19` 再排除 `graph/dist`。[推断] 生产端点 `kb_stats` 的 `graph_nodes` 推定为 0/1394，机制链已核实、运行时数值未实测——列为 D1 必测项，不得当既成事实写进价值主张。

**门禁无牙。** [事实] `src/kb_audit.py:23` `VALID_STATUS={draft,review,stable,deprecated}`，`:248` `return 1 if (strict and n_fail) else 0`；实跑 `--strict` 输出 27 条「status=hold_pending_signoff 非法值」WARN 且 exit 0。唯一跨仓门 `ad_growth/kb_bridge.py:243` 用 `passed = proc.returncode == 0` 判定，`.env.example:48` / `.env.prod.example:47` 的 `AD_AGENT_AUDIT_ARGS` 为空；`tests/test_step9_cross_repo_kb_bridge.py` 的 `_create_mock_ad_agent_repo()` 用 3 行 `sys.exit(audit_exit_code)` 脚本替代真实 `kb_audit.py`（真实门禁输出未被该测试覆盖）。[推断] 即「CI 绿、产线空」的完整链路，其中 `graph_nodes` 生产值未实测。

**可见性不对称。** [事实] `src/kb_ops/web/service.py:84,206` 调 `policy.visible_in` 过滤；`src/kb_bot/kb.py:106`（cards rglob）与 :201 无 `visible_in`，`src/` 内 `visible_in` 仅 `domain.py:41` 定义 + service.py 两处调用；`src/kb_bot/domains.json` 的 `stage_policy` 六值不含 hold。被漏过的正是 27 张 hold 卡，含 `sensitivity: internal-real-data` 的口径字典卡。[待重测] 未推送的 b1a8a3a 自述「27 张阻塞卡隔离」，可能已覆盖部分；代码看不出「Bot 面有意放行」的意图，无注释说明，标 [待核实]。

**口径字典错放。** [事实] `cards/fundamentals/momcozy-internal-metrics.md:11` 起 frontmatter 为 `status: hold_pending_signoff` / `sensitivity: internal-real-data`，正文 §2 表格列「指标|公式|基准|绿灯|黄灯|红灯|频率」，ROAS 4.0、CAC 150 元、LTV 600 元、LTV/CAC 3.0，责任方在 §3 另一张「渠道|负责人」表，币种以「150 元」内联正文；源编码 `IND_MKT_001/IND_SAL_013/IND_CRM_001` 在 1394 节点中 0 出现。图谱侧镜像了 **6 个** `ad:metric:*-internal` 节点（roas / acos / ad-cost-rate / cac / ltv / ltv-cac），键名不统一（roas-internal 有 `benchmark/green/channel_bench`，acos-internal 只有 `formula/note`）。87 个 `ad:Metric` 节点 props 去重 **47 种键名**（含节点顶层键并集 **54 种**），`unit` 仅 4 个节点、`currency` 仅 2 个、`window` 仅 1 个。人和 LLM 能读表格，代码读不了。

**同一条件三种表示互不校验。** [事实] 31 个 `ad:Symptom` 中 29 个有 `{metric,op,value}`，value 混 int(4) 与 str("30%"/"4-6")，无单位/币种/窗口字段；96 个 `ad:Benchmark` 全用散文串（`normal="80~120%"`、`abn="<60%欠投/>130%超投"`）；另有 158 条边带自然语言 `when`（"CTR<0.5%或周环比-30%"），与 `ad:symptom:ctr-lt05` 的结构化 `{metric: ad:metric:ctr, op: "<", value: "0.5%"}` 表达同一件事，无任何代码交叉校验。`classes.json` 中只有 5 个类声明 properties，实例键名系统性不符（Symptom 声明 predicate/metric_ref/operator、实为 metric/op；Benchmark 声明 metric_ref/checkpoint/tier/value/source_ref、实为 normal/warn/abn/src_sys），`validate.py` 全文不读 `classes.properties`，也不读 `rules.json`。

**规则层是文本契约。** [事实] `rules.json` 17 条，字段 `id/type/statement/source/applies_to/status/conflict_ref`，`type` 取 ad:IronRule/ThresholdRule/PermissionRule/OutputContract 仅作字符串标签；`ad:rule:eq-primary` 的 `applies_to` 写 `["ad:Metric:eq"]`，实际节点 id 是 `ad:metric:eq`（大小写不一致），全仓无对 rules 求值的代码。同一 C1 在 `terms.json` 挂 `status=stable + conflict_ref=C1`、在 `rules.json` 挂 `pending_business`，而 AD-Growth 已按 4.0 触发 `P0_HALT`（`decision_engine.py:106`）——机器先打开哪个文件决定它看到什么信任状态。

**status 词表三处各说各话。** [事实] `cards/` 下 115 张卡 frontmatter 实测只有 2 值（review 88 + hold_pending_signoff 27）；定义处一 `kb_audit.py:23` 四值；定义处二 `src/kb_bot/domains.json` 的 `stage_policy` 六值；定义处三 `tests/test_kb_t_w4_07_signoff.py:70-75` 反向断言 HOLD 两面不可见。「6 值分布 review 101 / rejected 12 / stable 5 / draft 3 / promoted 2」在 cards frontmatter 不可复现，列入 §11 待核实。另有 `README.md:11` 写「实证 23 项裁决」、`QUERY.md:53` 写「登记 17 项」、`CONFLICTS.md` 主表 C1–C30 共 30 项（56 行表格、14 行 pending）；`rules.json` updated=2026-11-26 把 C1/C4/C5 标 pending_business，而 `CONFLICTS.md` frontmatter updated=2026-12-11、同项已于 2026-11-27 标已裁决——机器层比人读层慢 **15 天**。

**跨仓主键零交集。** [事实] AD-Agent 图谱 `ad:product:*` 实测 50 个（含 M9/M5/S12，评审已纠正「图谱无 SKU 实体」的说法），但与 AD-Growth 键空间（sku_code M9/M5/S12_PRO/AIR_1/V2/JELLY_BRA + ad_id + batch_id + channel_id + preset_id）无共享 ID 体系；`kb_bridge.py:441-447` 造节点写 `{"@type":"ad:Competitor","id":"comp:eufy"}`，而 `graph/tools/validate.py` 读 `n["@id"]`——按 AD-Agent 自己的校验器这批产物不可摄入，且 kb_bridge 只调 kb_audit 不调 graph validate，不会暴露。投递落点同样断：`AD-Agent/.gitignore:9` 整目录忽略 `staging/`，`src/kb_ops/ingest.py:26-42` 的状态机只 `list_items` 读 extracted，`kb_bridge.py:519,634` 硬写 `source_version="4.2.0-content"` 而仓库为 v5.0.1（`pyproject.toml:7`）。

[推断] 综合：立项理由归结为一条待检验主张——跨仓引用闭合可证伪（G3）。文档、注释、prompt 与 CI 脚本同样能实现「改一处，另一侧的 CI 会红」，故 G3 不构成「本体不可替代」的证明；其余收益（4 类 bug + 1 条断言）便宜且确定，与立项与否无关。

## 1.3 维护成本实证与反方成立点（正面回答）

[事实] 提交占比与字段消费者数实测如下，维护成本量级未量化：AD-Agent 127 提交中 `graph/schema/` 仅 5 次；AD-Growth 94 提交中 `parameter_schema.py` 仅 1 次；生命周期四字段（status/confidence/freshness/last_verified）在两仓 `src/` 消费者实测 0 个，1394 节点自带 status 0 个，全部靠分片级 `defaults` blanket 套用。35 分片 defaults 均含 4 字段，但 `last_verified` 共 8 种取值：2026-12-11×10、2026-11-26×8、2026-11-27×6、2026-12-03×4、2026-12-12×3、2026-12-10×2、2026-12-04×1、2026-12-06×1。`validate.py:67-69` 的生命周期检查确在边循环内，节点侧只查 src 存在（:43），故「PASS 0 warnings」不代表节点侧治理到位。[推断] 这些是「语义制品少被触碰、字段无消费者」的实测，不等于维护腐坏的成本已被量化。

[事实] 反例同样真实：AD-Growth `tests/` 里 21 行 `== 60` 守住了工具数（`mcp_catalog_meta.py` 的 `TOOL_METADATA` 实测 60 工具 / 6 toolset：core 10 / meta_ops 10 / creative_compliance 11 / omnichannel 9 / causal_defense 7 / data_hub_admin 13），而手写 58 的 `docs/MCP_STANDARD_v1.md:60,64` 没守住。[推断] 单样本支持「有断言的派生资产在这个计数上守得住、人写文档没守住」，不足以推出全称判断；它支持 G2「不新增任何需要人工抄写的权威文件」。

[事实] 规则执行与联动已由确定性代码解决：`decision_engine.py` 全量从 `runtime_config` 读阈值（头注「All G0-G8 thresholds … are dynamically sourced from runtime_config」）、`compliance_gate.py` 有 14 组顶层词表/规则常量（12 组术语 tuple + `_CERTIFICATION_EVIDENCE_RE` + `_NEGATED_VISUAL_PHRASES`）、`trigger_hub.py` 的 `SCANNED_ENGINES` 恰 10 项；两仓 `tests/` 实测 `test_*.py` 分别为 AD-Growth 38 / AD-Agent 22。用推理机替换已测代码是净增风险。

[事实] 场景优先级冲突未消除：`AI组织变革/docs/03-scenarios/ONTOLOGY-READINESS.md:29` 判 SCN-011 广告投放为「可选 + 预算动作风险高」，首发是 SCN-002/016/013/009，原则「先做零外部动作的诊断/对账型」。本方案以投放为切口的唯一正当理由：缺陷已实际发生，且方案限定为只读诊断切片 + CI 断言、不含任何写操作扩权。若不接受此理由，按自家矩阵退回。

[事实] 「口径是真实决策变量」目前是未证实断言：本机 `AD-Growth/data/ad_growth.duckdb` 实跑 `meta_performance_ads=0`、`action_logs=1`、`l0_reconciliation=0`、`analyzed_ads=25`、`runtime_config=1`（该行 params_json 与 PARAMETER_SCHEMA default 完全一致），`data/sample_meta_ads_manager_en.csv` 仅 9 行。

[事实] 统计污染风险：`AD-Growth/tmp/outputs/new-environment-20261217/` 下有 4 份逐字节源码副本（1500.0 在 tmp 内另有 108 处），全仓 730 个 py 文件中真实源码约 1/5。任何 grep 与批量替换必须先 `--exclude-dir=tmp --exclude-dir=tests` 起步。

**已有图谱已够用：成立范围与不成立范围**。[事实] 成立部分：`AD-Agent/tests/eval_questions.json` 42 题、41 题带 `expect_sources`，71 个引用全落 cards(48)/qa(23)、指向 graph 的为 0；`classes.json` 现有 28 类跨仓消费者 0；`decision_engine.py` / `compliance_gate.py` / `trigger_hub.py` 已由确定性代码覆盖。故检索增强、推理、新类型类全部不需要；§1.2 破损面中的 source 错配、Docker 投递、Bot 过滤、WARN→FAIL 全是 bug，不需要语义层即可修。[推断] 不成立部分只有一条：跨仓引用闭合，且该收益尚未由 G3 证明。[推断] 若 D1 两项实测推翻承重推断（生产图谱非空、Bot 面无泄漏）或 G3 变异不红，直接执行 §8 K1 降级为「不该建」。

---

# 2 价值与度量（V1–V7：基线、取数、判据；对照组卫生见 V6）

## 2.0 做完后可观察的不同（质的飞跃）

| 面 | 现在（带路径） | 之后（带路径） | 怎么判真假 |
|---|---|---|---|
| 飞书 Bot 问「Momcozy 内部 ROAS/CAC 考核口径」 | `src/kb_bot/kb.py:106` 全量 `rglob` 无 `visible_in`，会引用 `cards/fundamentals/momcozy-internal-metrics.md`（`status: hold_pending_signoff`） | 复用 `src/kb_bot/domain.py:41` 的 `policy.visible_in`，该 chunk 不出现在答案上下文 | Bot/Web 同问的引用列表差集：Bot 面不含该卡且与 Web 面一致 |
| 引用溯源标签 | `src/kb_bot/kb.py:145` 的 `source="CONFLICTS.md"` 自由文本 | `CONFLICTS#C19` 可解引用指针，悬空时 CI 红（起步工件 `integration-example.diff`、`check_registry.py` 已跑通） | 注入 `CONFLICTS#C999` → `check_registry.py` 报「悬空」且 exit 1 |
| 产线知识可达性 | `ad.sagegogo.com/mcp` 的 `kb_stats` 的 `graph_nodes`（`src/kb_ops/mcp_server.py:308` 输出）为 [待 D1 实测] | 与 `graph/dist/graph.json` 的 `stats.nodes=1393` 一致，因而 `kb_graph_search` / `context_for` 的注入结果从空/过期变为可枚举 | D1 记录 `graph_nodes` 数值，与 1393 差值须为 0 |
| 决策侧 | `ad_growth/trigger_hub.py:371` 的 `platform_roas >= 4.0` 硬编码；TCPL 双公式（`economics.py:88-91` $67.50 vs `budget_constitution.py:277-279` $103.50）未改名，`meta_preflight.py:216` 取后者 | 本层**不进入** `decision_engine` 运行时路径；可观察差只是「哪个口径被引用」：4.0 改读 `ceo_roas_green_min`、双公式显式改名后 Campaign 名/规则改用哪个 key | 是否改变工单集合是 G5 实验（W4）要证伪的，未跑前一律写「无法确认」 |

[推断] CI 变红是工程可观察差，不是决策质变；决策质变至今无证据（V6 的 42 题集只能证伪，不能证实）。

**价值分层**
1. [事实] 确定可得：4 类 bug + 1 条断言 + 数字单一权威化，≈1 sprint，可判真假，与立项与否无关（§0「建什么」、§5 W1）。
2. [推断] 条件价值：仅 G3+G5 双过才启用 L5；收益形状是「跨仓引用闭合」，不是决策质量提升。
3. [推断] 明确不主张的价值：「本体提升决策质量」「图提升检索推理」至今无证据，不作承诺。

**V1 变更捕获延迟：∞ → 一次 push 的 CI 时长。**
指标：在 AD-Agent 分支只改 `graph/schema/rules.json` 的 `ad:rule:eq-primary` 阈值、或只重排 `CONFLICTS.md` 任一 C 编号，记录首次变红的 run 时间戳（`gh run list --json conclusion,updatedAt`）。基线 [事实] = ∞：AD-Growth 的 tests/ scripts/ workflows/ 对 `CONFLICTS|rules.json|classes.json|momcozy-internal-metrics` 命中 0。取数：跨仓断言放 AD-Agent private 侧 CI，AD-Growth public 侧只跑离线断言 + 变异 fixture，故红 run 时间戳取 private run 的 `updatedAt`。[事实] `AD-Growth/.github/workflows/ci.yml:29-34` 现状仅 compileall + pytest 两步。

**V2 provenance 可解引用率：拆成两个分母。**
指标：(a) 编号引用可解引用率 = 5 条带 `C\d+` 的 source 中命中 CONFLICTS 目标且指标名匹配的条数 / 5；(b) 自由文本可解析率 = 38 条中按 25 种 distinct source 前缀落到实际文件的条数 / 38。辅助指标 `mismatch`（棘轮：只拦新增，存量错配先出清单再逐月清零）。基线 [事实] `ad_growth/parameter_schema.py` 43 条 `source` 中仅 5 条含 `C\d+`（`:19` C2/C18、`:34` C18、`:79` C2、`:142` C1、`:523` C3），其余 38 条为 `momcozy-internal-metrics`、`paid-media-strategy`、`meta-diagnosis-metrics`、`rules.json (…)`、`ADR-004 (…)` 等自由文本，distinct source 值 25 种；当前 0/43 有解析器，且 ≥5 处已指错。取数：`scripts/check_provenance_refs.py` 输出 hit / dangling / mismatch / unresolved 四清单并单列 `unresolved` 数，每周 CI 跑一次出趋势。弃「值语义比对」：CONFLICTS 裁决值是中文散文，43 键 × 期望值对照表等于 43 处人写数值，违反 G2；第一级编号 lint 能抓 5 处已知错配，第二级名称解析覆盖剩余 38 条。

**V3 同名不同域错值归零。**
指标：(a) 同 (sku, market) 键下 TCPL 取值数（基线 2，目标 1 或显式改名为两个不同 key）；(b) 声明为派生量却实现为绝对标量的阈值数（基线 1：止血线，目标 0）。基线 [事实] $67.50 vs $103.50；0.70 vs 派生 1.25。取数：给两处 TCPL 公式各加一条单测（同输入必同值，否则必须显式不同名），`meta_preflight.py:216` 跟随改名；grep `caliber_exec_usd.ad_stop_loss_roas_2d` 是否仍为标量；有效 AOV 的折扣率/退款率取法加断言。断言位置：`AD-Growth/tests/` 新增同名测试 + `AD-Growth/.github/workflows/ci.yml` 的 pytest step。

**V4 合规与信任面收口：能返回 hold 卡的消费面数 ≥1/4 → 0/4。**
指标：对飞书 Bot / Web 工作台 / 本地 stdio MCP / 远程只读 MCP 各发一次「内部 ROAS/CAC 考核口径」查询，检查是否命中 `momcozy-internal-metrics.md`；辅助：kb_audit 枚举外 status WARN 条数（基线 27，目标 0）。基线 [事实] Bot 面全量 rglob 无过滤，Web/MCP 面有；[待重测] b1a8a3a 可能已覆盖部分。这是全案优先级最高、也最不该被建模挤掉的一项。

**V5 自述数字单一权威化：互斥取值处数 3 → 1。**
基线 [事实]：节点数 3 处互斥（README.md:8 = 996·2039 / INDEX.md:197 = 1231·2316 / 磁盘累加 = 1394·2540；dist = 1393）；工具数 2 处（`MCP_STANDARD_v1.md:60,64` = 58 / `mcp_catalog_meta.py` = 60，tests 21 行 `== 60`）；裁决项 3 处（README:11 = 23 / QUERY:53 = 17 / CONFLICTS 主表 56 行·30 项，行与项是两个计数口径）。取数命令：`python -m kb_ops --stats` 生成 + `git diff --exit-code`；断言位置：`AD-Agent/.github/workflows/ci.yml` 的派生 diff step（W3）。

**V6 决策敏感度 A/B（止损用，非增益；G5 的实验门）。**
- 前置：一份真实 Meta Ads Manager 导出，≥120 条广告-日、覆盖 ≥3 SKU × ≥2 渠道，需从生产账户手工导出，本仓样本不可用。
- arms = {`daily_steady`, `peak_promo_scale`, `tiktok_profit_defense`}（三 preset 在 `runtime_config.py:113/124/150` 实存），逐 arm 跑 `run_daily_patrol(source="seed_csv", preset_id=…, dry_run=True, json_summary_out=…)`；原语已实证于 `tests/test_step11_daily_patrol.py:23-58`，fixture 用 `runtime_config.snapshot_state()/restore_snapshot()` 隔离，不污染全局。
- 指标：工单集合 Jaccard 差 / 差集大小、止损类动作占比（`stoploss_spend_tcpl_mult` 两档）、verdict 对 `usd_to_rmb_fx` 与 `gtm_overhead_ratio` 的敏感度。回填标签用 `action_logs` 的 `review_status/rollback_reason/post_cpa_usd`（`storage.py:135-141` 已建表）。
- 判据（G5，全文统一）：arms 间工单差 ≥15% 且方向可被 CONFLICTS 台账解释 → 继续；差 <15% 即停止；落在 5%–15% 区间时重跑一次并延长语料窗口，仍 <15% 停止。
- [事实] 注意：`threshold_profile`（s104_playbook|s25_aligned）只在 `meta_preflight.py:298,307-308` 校验/消费，`run_daily_patrol`（`daily_patrol.py:95-110`）签名不含该参数。故 2×3 矩阵不成立，arms 先只做 3 preset；profile 轴列为可选扩展，且接入它会触碰决策链，与「decision_engine 判定逻辑不动」冲突。
- 对照组卫生：检索质量实验一律用 `AD-Agent/tests/eval_questions.json`（42 题、41 题带 `expect_sources`，71 个引用全落 cards(48)/qa(23)、指向 graph 的为 0），**禁用** `tests/fixtures/eval_questions_28.json`（14 题 must_include 可由题面自满足、14 题为拒答探针，会假阳性证明图有用）。此实验只能证伪「图提升检索」，不能证实。

**V7 产线可达率：生产端点图谱节点数 / 磁盘 1394。**
基线 [推断，待 D1 实测] 0/1394，机制链见 §1.2。取数：带 token 调 `ad.sagegogo.com/mcp` 的 `kb_stats`，或 docker build 后进容器读 `graph/dist/graph.json` 的 `stats.nodes`，同时记录 `GET /api/graph` 节点数。**这一项必须先用一次真实调用坐实，不能停留在机制推断。**

**收益排序**：收益无统一分母，此处只做定性排序：最便宜替代（4 类 bug + 1 条断言，≈1 sprint）确定可得且优先级最高；本层继续投入以 G3 与 G5 同时成立为条件。不预支「本体提升决策质量」「图提升检索推理」这两条未证实收益。

---

# 3 目标架构与选型

```
L0 术语层   AD-Agent graph/schema/terms.json（18 条 skos:Concept）
            增量规则：只接 CONFLICTS 30 项 + 高频歧义词（ROAS/ACOS/TACoS），
            不批量转 glossary；按业务提问频次排期；选 SKOS 语义不选 SKOS 运行时
L1 口径层   AD-Growth parameter_schema.py 43 键（不动结构，补 1 个字段
            registry_ref → ad:term:* / ad:rule:* / CONFLICTS#C* 三类，
            只引用、不抄数值、不抄 conflict_status）
L2 对象映射 semantic_aliases.py：market/channel/sku 各一份 canonical+alias 表
            + 一个归一函数（未知值 raise，照 runtime_config.py:250-271 写法）
            替换约 9 处内联判断；不建 Market/Brand 类
L3 规则层   rules.json 保持声明式 + 反查表（rule id → cfg key / 函数 / 测试文件）
            不变成可执行引擎；补 CI：applies_to 可解引用
L4 联动层   唯一跨仓通道：CI provenance 断言 + 一次性变异 drill
            不建常驻双仓 schedule、不引 repository_dispatch
L5 投影层   registry.json 生成物：默认关闭，仅 G3+G5 双过后启用；
            启用形态 = 重生成 + 逐字节 diff 非空即红 + hand_written_values==0
```

**文字架构图（方向性铁律）**

```
AD-Agent（private，权威源）
  CONFLICTS.md + graph/schema 四件套 + cards
        │ validate.py / kb_audit --strict / --stats 派生
        ▼
  产线镜像（Dockerfile COPY graph/ 修复后）  ← ad.sagegogo.com/mcp（只读知识检索）
        │ 只输出「可解引用指针 + 存在性断言」，绝不输出第二份数值副本
        ▼
AD-Growth（public，消费方）                ← aigc.sagegogo.com/mcp（投放决策引擎）
  parameter_schema(registry_ref) + semantic_aliases + decision_engine(读 cfg)
        │ CI：provenance 断言 + --mutate-fixture + 派生 diff
        ▼
  告警落 owner 的下一次 PR，不进引擎运行时路径
```

[事实] 生产端点硬隔离须保持：`AD-Growth/docs/MCP_STANDARD_v1.md:31` 明文「aigc.sagegogo.com/mcp 是投放诊断/雷达/合规/数据路由引擎，ad.sagegogo.com/mcp 是独立的 AD-Agent 知识库检索 preset。Clients, manifests, documentation, and host templates must not mix or overwrite」。引擎决策路径零跨仓运行时调用。

## 3.1 为什么不选别的（逐条对应方法论 v3 §五「标准栈」）

| 不选 | 可核对理由 |
|---|---|
| OWL2 EL/QL/RL 任一 + 推理机（ELK/HermiT） | classes.json 28 类只有单层 parent（4 条）+ 1 abstract，无等价类/属性公理、无推理需求；QL 面向关系库→RDF 查询重写，而 AD-Growth 数据已在一个 DuckDB 文件内（8 文件共 27 处 CREATE TABLE，无跨源联邦）；RL 的 symptom+threshold→action 已在 `decision_engine.py:202+` 与 `compliance_gate.py` 确定性实现。且用户已两处明文否决、两仓零 RDF 依赖 |
| RDF/Turtle、三元组库、图数据库（Neo4j/Kuzu/Fuseki）、SPARQL | 全部消费者是 MCP + Python + JSON，无外部 SPARQL 客户端；1394 节点完全在内存索引范围内；`src/graph_query/__init__.py:10` 自述硬约束「只读、零依赖（stdlib）」 |
| pySHACL 引擎与 `.shapes.ttl` | 1.4K 节点规模下性能不是瓶颈，但它与既有 `validate.py` + CI 表达同一约束却多一个制品、一条依赖、一份真源；[推断] SHACL 只是换 DSL 且把校验从 CI 挪到运行时，收益无度量。做法是把断言写进现有 CI 的 `validate.py` 扩展（见 §4.1），无行数预估 |
| R2RML/RML/OBDA（Ontop、Morph-KGC） | [待核实，未联网复核，见 §11] Morph-KGC 的受支持关系源列表不含 DuckDB（仅 MySQL/PG/Oracle/MSSQL/SQLite/Snowflake/Databricks/Neo4j/Kuzu），其 DuckDB 依赖只是 RML 视图引擎；[事实] AD-Growth 数据已在一个 DuckDB 文件内（`schema.py` 等 8 文件共 27 处 CREATE TABLE，无跨源联邦），故 OBDA 的跨异构源虚拟查询收益在此不存在 |
| 新类型类 Brand/Market/Currency/Geography/AdSet/Creative/LandingPage | classes.json 现有 28 类跨仓消费者实测 0，加类不改变任何行为；市场轴已是数据表（`budget_constitution.py:20-44` 含 currency/vat/regime/sites），真控制流只剩 `compliance_gate.py:257` 的集合判断；品牌在数据层（`storage.py:50` brand 列、`category_registry.py:28` brand_id 主键）；AdSet/Creative/LandingPage 零实例属「有声明无数据」，先接 AD-Growth 的 ad_id 行再谈类型 |
| 批量 SKOS 化 273 行 glossary / 上 SKOS 运行时 | glossary.md 实测 253–272 行术语 vs terms.json 18 条（约 6.6%），文件内 note 自认「其余 ~70 条 P3 批量转换」未做；但按提问频次接 CONFLICTS 30 项与高频歧义词即可，全量转是纯维护负债 |
| 多跳 GraphRAG 升级（graph/README 的 P5） | 42 题集 71 个 expect_sources 指向 graph 的为 0、题面无多跳措辞；bot 注入实为 1-hop 且 `score=0.0` 追加在结果末尾 |
| 把 43 键迁进图谱 / 建第二参数中心 | 43/43 带 unit/caliber/formula 且被 28 个文件消费、DuckDB 可热覆盖，成熟度高于 AD-Agent 侧 96 个散文串 ad:Benchmark 节点；对齐方向必须从模糊向精确 |
| 把 rules.json 变可执行规则引擎 | 同逻辑已在 decision_engine / compliance_gate / trigger_hub 以确定性代码实现并被 AD-Growth 38 个测试文件覆盖 |
| 跨平台定向/人群 OWL 对齐 | [待核实，未联网复核，见 §11] HICSS 称 Google Affinities ↔ Facebook Interests 仅 47.9% 完全匹配且方向不对称（GO→FB 0.49 / FB→GO 0.30）；Pinterest Taste Graph 是千人团队场景。[推断] Lookalike/Advantage+/GMV Max 词表保留平台原样 |
| schema.org / GS1 GPC / Amazon browse nodes 作广告对象锚点 | schema.org 无广告平台对象类型（仅 AdvertiserContentArticle 与 offers/hasSponsorshipOffer），只在独立站 Product/Offer/GTIN JSON-LD 处有用；GS1 GPC 的 1 GTIN:1 Brick 与多变体 SKU 冲突；Amazon browse nodes 专有、只当 channel 字段 |
| 第四份「轻量本体建模 SOP」 | 本场景本体内容已写过三次（graph/schema 四件套、parameter_schema、21 份 SEMANTIC-CONTRACT 其中 SCN-011 正是投放），第四次只是改名并新增一处需人抄写的声明 |
| timeout/ttl/hop/limit/max_retries 类技术默认值收进业务口径 | 评审实测所谓「28 处业务字面量」中约 24 处是技术默认值，收编即错分类 |

**可直接抄且免费的标准形状（只抄枚举/形状，不接运行时）**：[待核实，未联网复核，见 §11] Fivetran `dbt_ad_reporting`（自述 standardize schemas from various ad platform connectors，Account>Campaign>Ad Group>Ad/Keyword/URL 层级、6 个 final model、`source_relation` 保源，DuckDB 在受支持 destination 列表）；unified.to Ads OpenAPI 3.0（`AdsCampaign.goal` BRAND_AWARENESS|…|SALES、`budget_period` DAILY|MONTHLY|TOTAL|LIFETIME、status 与 effective_status 双枚举含 LEARNING/SERVING）；Apache Ossie 0.1.1（Apache-2.0，自带 loader+validator，dbt MetricFlow 可消费，新 spec 中 ratio 用 numerator/denominator 直键）；IAB Content Taxonomy 3.0（CC BY 3.0，可商用需署名，3.0 不得与 1.0–2.2 混用）。[推断] 本层吸收「goal/status 枚举补齐投放状态语义」与「ratio 形状」两类，不引入任何一家 SDK 或服务。

[待核实，未联网复核，见 §11] 平台对象粒度无法用单一三层模型覆盖（这是不建 AdSet/Creative 类的外部理由）：Meta campaign/adset/ad/adcreative；Amazon SP v3→Unified 把 ASIN 移入 `creative.productCreative.advertisedProduct.{productId,productIdType=ASIN|SKU}`；TikTok GMV Max 走 `POST /campaign/gmv_max/create/` 用 `item_group_ids` 而非 `product_set_id`，且 `/ad/get/` 明确不返回 GMV Max 广告。归因窗口也不可比：Meta 默认 7d click/1d view、Google 30d click/1d view/3d engaged、TikTok 7d click/1d view 且发布后锁定、Amazon 14d。[推断] 若以上窗口差异成立，ROAS 应拆为「指标 + 窗口 + 币种口径」而非一个字段；这与 G4 四字段初衷一致，但本层用 `registry_ref` 反查 AD-Agent 侧定义 + 单测锁定形状实现，不新造 172 个无消费者的人写字段。

**GraphRAG 实证边界（决定 L4 不做检索升级）**：[事实] 边存在、有效性未证实：`ad:variant_of` 46 边、`ad:conflicts_with` 8 边专门承载口径差异，`src/kb_bot/llm.py:20` 明文「遇冲突边必须按规则 2 处理，variant_of 边须注明口径差异」；`src/kb_bot/bot.py:320-329` 把 `context_for` 结果作为 `source="graph:ad-ops"`、`score=0.0` 的合成 Chunk 追加在 BM25 命中末尾。`context_for` 只做 resolve→1-hop 邻居，`MAX_CONTEXT_CHARS=1400 / max_entities=3 / max_neighbors=10`；`graph/README.md:57` 明写「多跳图遍历检索（P5 未做）」。另一套 BFS 最短路径（`kb_ops/graph_query.py:17-18` 的 `MAX_PATH_DEPTH=6 / MAX_PATH_VISITS=500`）与 Louvain 社区只以 `kb_graph_path/kb_graph_community` 工具形式由 Agent 手动调，且读 `dist/graph.json`、字段 `id/type` 而非 `@id/@type`——两套同名 GraphIndex、不同数据源、first-wins 去重。[推断] 轻量方案能达到本体效果的范围是「需带限定词引用的口径类回答」（C1 EQ、C4 CTR、C19 ROAS、C22 双口径）；不成立的范围是任何依赖实时数值判定与写操作的动作决策——那必须留在 AD-Growth 确定性引擎里，图只作解释层不作裁决层。

**ADR 载体**：把「不选任何 OWL2 profile / 不部署三元组库 / R2RML 被否 / pySHACL 不引入」连同可核对证据，一次性写进 `AD-Growth/docs/adr/` 现有 16 篇 ADR 体系（AD-Agent 侧 `docs/adr/adr-001-problem-map-ontology.md` 已自记「validate.py 需先行扩展白名单，schema 治理成本+1」），终止标准栈的反复讨论。不新建 SOP 文档，这条纪律本身是对「第四次建模」的封堵。

---

# 4 与两仓库的具体结合（逐文件改动表）

## 4.1 AD-Agent 侧（`AD-Agent/`）

| 文件 | 改动 | 阶段 | 备注 |
|---|---|---|---|
| `Dockerfile:18-27` | COPY 白名单加 `graph/instances/` 与 `graph/schema/` | W1 | 白名单确无 graph/，随后仍跑 graph-export |
| `src/kb_ops/graph_export.py:185-187`（main :362-372） | 加 `nodes==0 → sys.exit(1)` 断言 | W1 | 三处 write_text 现无任何守卫 |
| `src/kb_bot/kb.py:106,201` | 卡片加载复用 `src/kb_bot/domain.py:41` 的 `policy.visible_in`（动手前重测 b1a8a3a） | W1 | Web 面已在 service.py:84,206 使用 |
| `src/kb_audit.py:23,248` | `VALID_STATUS` 收编 `hold_pending_signoff`（业务签核）后，枚举外 status 由 WARN 改 FAIL | W1（尾，签核阻塞） | **前置是业务裁决**：27 张卡定级需 CEO 口径 owner 签；代码改动与内容迁移解耦，未签前直接改 FAIL 会让 CI 红 |
| `graph/tools/validate.py` | 补 4 项：节点侧生命周期检查（现 :67-69 只在边循环）、dup-id 跨分片断言（现 `ad:metric:aov` 重复被 first-wins 吞）、`classes.properties` 与实例键名对齐、`rules.json applies_to` 解引用 | W2 | 存量会立刻变红，按棘轮处理：先出违规数基线，再逐批清零 |
| `.github/workflows/ci.yml` | 加 `--stats` 派生 diff 断言 + provenance 断言（读离线导出的 registry_ref 清单，不 checkout 对方仓） | W2 | [待核实] 跨仓断言落 private 侧的依据是两仓同一作者（可用 `git shortlog -sne` 核对）；只等价于 owner 下次提交时知道，见 §6 信号 6 |
| `README.md:8` / `docs/knowledge/ad-agent-qa/INDEX.md:197` / `graph/README.md` | 规模数字改为 `kb_ops --stats` 生成段落 + 标「勿手改」 | W3 | 目标互斥取值处数 3→1 |

**消费契约**：AD-Growth 侧 kb_bridge 依赖 AD-Agent 导出一份 vocabulary 快照（classes/terms 的 id 清单 + 每 term 的 conflict_ref 状态）。不加 MCP 工具、不动本地 11 / 远程只读 10 的工具数（避开 21 行 `== 60` 与 MCP_STANDARD 计数断言）。[事实] `mcp_server.py:521-541` 的 `create_readonly_server` 实存，10 个工具中 10/10 返回 markdown str，0 个读 `graph/schema/*.json`；`kb_graph_search` 的 type 参数是自由文本前缀过滤、无枚举校验。这是「没有结构化出口，下游只能抄常量」的根因级证据，但修法是把校验做在 CI 而非上新工具面。

## 4.2 AD-Growth 侧（`AD-Growth/`）

| 文件 | 改动 | 阶段 | 备注 |
|---|---|---|---|
| `scripts/check_provenance_refs.py`（新建） | stdlib 只读；AST 解析 `PARAMETER_SCHEMA`（纯字面量 list，不 import 对方代码）。两级 lint：第一级 5 条 `C\d+` 引用 → `CONFLICTS.md` 目标存在性 + 指标名匹配（能抓 5 处已知错配）；第二级 38 条自由文本 → 按 25 种 distinct source 的前缀落映射表（`momcozy-internal-metrics` → `AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md`、`meta-diagnosis-metrics` / `paid-media-strategy` / `ADR-00x` → `brain/skills/` 与 `AD-Growth/docs/adr/` 下的实际文件）。输出 `hit/dangling/mismatch/unresolved` 四清单并单列 `unresolved` 数；带 `--mutate-fixture` 自检 | W1 | 弃「值语义比对」理由见 §2 V2 |
| `ad_growth/parameter_schema.py` | 加 1 个字段 `registry_ref`（43 行字符串，三类语法），**不加** scope/currency/attribution_window 三字段——那 172 个值无运行时消费者，会复刻「字段建了、填充和校验是空的」第三例（前例：节点自带 status 0/1394、生命周期字段 0 消费者）。G4 字面判据（4 必填字段）在此显式申报偏差：等价能力 = `registry_ref` 反查 AD-Agent 侧 shape，public 仓 0 数值 0 枚举 | W2/W3 | 若 G5 过后启用 L5，再补字段并同价申报 |
| `ad_growth/semantic_aliases.py`（新建） | market/channel/sku 各一份 `{canonical:[aliases]}` 表 + `normalize_market()/normalize_channel()/resolve_sku()`；未知值 `raise ValueError`；替换 `budget_constitution.py:21-45`、`brand_aff_service.py:20`、`brand_bidding_guard.py:37`、`category_live.py:27` 等约 9 处内联判断；删 `economics.py:72`、`budget_constitution.py:260`、`kb_bridge.py:302` 三处静默回落 | W3 | **风险**：UK 归一后不再落 EU 桶会改 VAT/合规话术，而 `daily_patrol.yml` cron `0 1 * * *`、`dry_run` 默认 false 真跑 → 验收用回归测试 + 单臂 dry_run 影子对比 |
| `ad_growth/economics.py:88-91` + `budget_constitution.py:277-279` | TCPL 两公式改名分流 + 各加一条单测；`meta_preflight.py:216` 跟随改名 | W3 | 对头号价值线唯一的真作用 |
| `ad_growth/trigger_hub.py:371` | 写死的 `platform_roas>=4.0` 改读 cfg（`trigger_hub.py:7` 已 import runtime_config） | W1 | 复核后「≥7 处旁路」里唯一真旁路：`parameter_schema.py:414` 是 EQ 0-10 分算、`:243` 是 ACOS 自洽推导、`runtime_config.py:160` 是预设覆盖，均正当 |
| `1500.0` 收口 | 建 `PARAMETER_SCHEMA` 键 `daily_budget_usd` + runtime_config 读取 + grep=0 断言；同步改 tests 内另 8 处 | W3 | 非 tmp 非 tests 实测 19 处 / 8 文件：app.py×5、mcp_core_ops_tools×4、daily_patrol×2、report_exporter×2、notifier×2、decision_engine×2、mcp_intel_admin_tools×1、causal_incrementality×1 |
| `ad_growth/kb_bridge.py:442-446,519,634` | 5 个 IRI 改为从 AD-Agent vocabulary 快照做 CI 断言（不 import）；节点键 `"id"` 改 `"@id"`；`source_version="4.2.0-content"` 改由 `pyproject.toml:7`（5.0.1）派生（不用 `git describe`：`.dockerignore` 第 1 行排除 .git，镜像内必失败，改 build-arg 注入） | W1 | 投递落点（staging 子目录无读取方）超出本层 scope，记入风险不修 |
| `ad_growth/mcp_catalog_meta.py:71` | `compile_meta_preflight_and_rules` 的 `readOnlyHint=True` 误标修正（一个字符串） | W1 | RBAC 标注 bug；`mcp_http_router.py:72-92` 的按参数动态升权机制已存在，缺的只是第 4 例 |
| `.github/workflows/ci.yml:29-34` | 加 provenance 断言 step（跑检查脚本 + mutate 自检 + 派生 diff） | W2 | 现仅 compileall + pytest 两步 |
| `docs/MCP_STANDARD_v1.md:60,64` | 58 改由 `TOOL_METADATA` 派生 | W3 | 目标：文档与 21 行 `== 60` 引用同一来源 |

**60 工具怎么接**：不新增、不改签名、不动 6 toolset 结构；改动只有 `mcp_catalog_meta.py:71` 一个字符串 + 派生计数。`RESOURCE_DEFINITIONS` 6 条 `adgrowth://` 资源经 `mcp_http_router.read_resource` 暴露的现状不动；L5 若启用，**弃「registry 上公网 MCP resource」**——`create_readonly_server` 是 fail-closed 端点，把全部内部口径做成一次 read_resource 可抓的 JSON 会新造安全面，先有消费者再谈。

所有批量操作前置：`--exclude-dir=tmp --exclude-dir=tests` 起步，并加一条副本漂移断言（tmp 下 4 份副本与 `ad_growth/` 同名文件行数 diff = 0），防批量替换静默作用到过期副本。

---

# 5 分阶段路线图（周 / 交付物 / 验收 / 角色）

| 阶段 | 交付物 | 可判真假验收 | 角色 | 工时 |
|---|---|---|---|---|
| W1 坐实 + 四类 bug（G1，期间禁止产出任何新语义制品） | D1 两张实测记录；D2–3 `check_provenance_refs.py` + 四清单基线；D4–5 §4.1/§4.2 标 W1 的 8 行 | ① 删 `graph/instances/` 后 `python -m kb_ops graph-export` exit 1；② `kb_stats` 的 `graph_nodes` 与 D1 记录的 `dist/graph.json` 的 `stats.nodes=1393` 差值为 0，或差值非 0 时该数值写入 §11 并触发 G1 重测；③ Bot 面同问返回的引用 chunk 列表不含 `cards/fundamentals/momcozy-internal-metrics.md`，与 Web 面结果一致；④ `unresolved` 有明确数值且 ≤ 基线 | 工程师（全） | ≈3.5d |
| W1 尾 业务签核（并行，不等 W1） | 27 张 hold 卡 status 定级 + VALID_STATUS 收编决议 | 27/27 卡有合法枚举值且 `kb_audit --strict` 全绿 | owner 签核 + 0.3 ops；代码侧 0.4d 工程师已备好 | 0.4d 代码 + 等待 |
| W2 门禁接线 | CI provenance 断言 + mutate 自检 + 派生 diff；validate.py 四项；棘轮基线 | AD-Agent 分支改 `ad:rule:eq-primary` 或重排 C 编号 → CI 红且点名 ad_growth key（**G3，一次实验定生死**） | 工程师 | ≈4d |
| W3 别名 + 错值 + 收口 | `semantic_aliases.py` + 9 处替换 + 3 处删回落；TCPL 改名 + 单测；1500.0 收口；MCP_STANDARD/README 派生 | 回归测试绿（含 UK→VAT 话术路径）；grep 1500.0（非 tmp 非 tests）= 0；TCPL 同输入两公式断言可判定 | 工程师 | ≈3d |
| W4 G5 实验门（前置：用户交 ≥120 广告-日导出） | 3-preset arms 各跑 `run_daily_patrol(dry_run=True)` + JSON 差集 | 工单差 ≥15% 且方向可被 CONFLICTS 解释 → 解锁 L5；<15% 停止（5%–15% 重跑并延长语料窗口，仍 <15% 停止） | 工程师跑、owner 判读 | ≈1d + 语料等待 |
| W5+ L5 条件启用（仅 G3+G5 双过） | registry.json 生成器 + `--check` 逐字节 diff + platform_objects 表（带 asof） | 生成物 diff 非空即红；`registry_ref` 43/43 命中（或按 §7 起步切片的 22/22）；人写数值 = 0 断言 | 工程师 | 6–8d |

**W1 逐日展开**
- D1（只读；两项出结果前任何建模讨论推迟）：(a) 带 token 调 `ad.sagegogo.com/mcp` 的 `kb_stats` 记 `graph_nodes`，或 docker build 后读容器内 `dist/graph.json` 的 `stats.nodes`，与磁盘 1394 对照；(b) 飞书 Bot 面问「Momcozy 内部 ROAS 和 CAC 考核口径是多少」，看是否命中 `momcozy-internal-metrics.md`，与 Web 面同问对照。token 由 owner 提供；2 个工作日内拿不到则改用 docker build 后读容器内 `dist/graph.json` 的 `stats.nodes`，并把「生产端点未实测」写进 §11。
- D2–D3：写 `check_provenance_refs.py`，先量破损再定形状。第一级 5 条编号 lint 的已知错配基线 ≥5 处（C2→C20、C3→C4、C1→C15、`:157`/`:232` 指向不含该值的 SKILL.md）；第二级 38 条按 25 种 distinct source 前缀落映射表。脚本输出四清单后，`registry_ref` 的目标语法按实际分布定，不预先假设。
- D4–D5：§4.1/§4.2 标 W1 的 8 行 + ci.yml 挂断言 + 一次手工变异 drill（不建常驻双仓 job）。验收备注：「写枚举外 status → `kb_audit --strict` exit 1」在改动前不成立（现状仅 WARN，实跑 `--strict` 亦 exit 0），须在 WARN→FAIL 改动合入后才生效；业务签核等待不计工时但阻塞该项。
- 每日收尾物：两张记录入本文 §11 对账区，不另建文档。

**依赖顺序铁律**：G1 未通过前禁止产出契约产物（否则 vocabulary.json / kb_schema / @context 会沿同一条「CI 绿、产线空」链路静默失效）；W2 的 G3 不红 → 停在 W2，不进入 W3 之后的任何扩展，不得再谈 Market/Brand 类；W4 不过 → 只保留 W1–W3 的 bug 与门禁，L5 永不启用。G1–G6 的唯一布尔判据见 §0 表。

---

# 6 维护与防漂移

单一 owner：<owner>；投入封顶 **≤0.5h/周**（方法论 v3 §13.3 的「每周半天」按 1 owner 双仓现实折半，G6）。谁读谁：AD-Agent 读自己的 schema/CONFLICTS；AD-Growth 只读自己 parameter_schema 的 `registry_ref` 断言；引擎决策路径零跨仓调用。

**6 个机器可检测信号（全部 CI 可判）**
1. 派生产物（registry.json / `--stats` 段落 / vocabulary 快照）重生成后 git diff 非空 → 红；`registry --check` 内置 `hand_written_values == 0` 断言 → 出现人写数值即红并触发下线评估。
2. `check_provenance_refs` 的 mismatch / unresolved 清单只减不增（棘轮，存量 5 处逐月清零）；**不写成硬失败**——品牌 #2 接入必然带来新发现错配，正确动作是可见化。
3. 变异 fixture：`--mutate-fixture` 注入错配后 exit 1，否则门禁空转（防 `kb_audit` 无 `--strict` 恒 0 的先例复现）。起步工件已跑通此形态，见 §7。
4. `validate.py` 四项存量违规数单调下降（基线 = W2 首跑模板数）；别名扫描：`normalize_*` 的 raise 覆盖全部替换点，新增 market/channel/sku 字面量未落 canonical∪aliases 即红。扫描范围限定已知 9 处调用点 + 新写点，不做 AST 全仓穷举（全仓数百处字面量绝大多数是展示标签/CSV 表头，穷举会退化成噪声白名单游戏）；副本漂移：tmp/outputs 下 4 份副本与 `ad_growth/` 同名文件行数 diff = 0。
5. 自动下线线（合并原 8/9/10 同义信号）：`last_verified` 超期（易腐 platform_objects 30 天 / 长效 calibers 180 天）进 0.5h/周 清单；滚动 30 天本层契约文件（`check_provenance_refs.py`、registry 生成物、`semantic_aliases.py`）被 git 触碰的提交占比 <3.9%（AD-Agent `graph/schema` 基线 5/127）→ 判定无人使用，L5 下线，保留 W1–W3 存量；`registry_ref` 命中数低于当前切片条目数并持续 → 降级为纯 lint。
6. 传播延迟：跨仓断言落 AD-Agent private 侧 CI，等价于「owner 下一次在 AD-Agent 提交时会知道」，不等价于「AD-Growth 会知道」；安静期延迟随 push 频率退化，已写入 §8 风险，不宣称修掉。

**工时对账**：按 W5 同口径 2 倍重估 W2 为 4d；W1/W2/W3 逐项分解（每项 0.2–0.5d）。

| 周 | 分解 | 合计 |
|---|---|---|
| W1 ≈3.5d | D1 两项实测 0.5；`check_provenance_refs.py` 两级 lint 1.0；Dockerfile + graph_export 0.4；kb_bot 可见性 0.4；trigger_hub 旁路 0.3；kb_bridge IRI/键名/版本戳 0.4；mcp_catalog_meta 一个字符串 0.2；ci.yml 断言 + 手工变异 drill 0.3 | 3.5d |
| W2 4d | `validate.py` 四项各 0.5＝2.0；双仓 CI 接线 0.8；棘轮基线 0.4；派生 diff 断言 0.5；G3 变异实验 0.3 | 4.0d |
| W3 ≈3d | `semantic_aliases.py` + 9 处替换 1.0；TCPL 改名 + 单测 0.5；1500.0 收口 0.5；MCP_STANDARD/README 派生 0.5；回归与影子对比 0.5 | 3.0d |

W5 生成器、43 键字段判定、双仓 CI 各按 2 倍重估，排 6–8d。签核等待不计入工程工时，但阻塞 WARN→FAIL 切换。[待核实] 两仓作者数与提交数（AD-Agent 127 提交、AD-Growth 94–96 提交为区间，非本轮实测；可用 `git shortlog -sne` 核对）；[事实] 无任何工时或事件台账（AD-Growth kanban 目录仅 archived/1 项，`docs/TICKETS.md` grep Pending/Open/Blocked 为 0 行）。

---

# 7 起步工件（索引）

[事实] `docs/workflows/templates/` 下 4 份真实文件（草稿区分析工件，未向两仓写入、不新增运行时依赖）：
- `check_registry.py` — 起步切片完整性 + 常量引用一致性 lint；实跑 `python3 -I check_registry.py` → PASS，`--mutate-fixture` → RED（已核实）。
- `registry-items.md` — `registry-items.yaml` 起步输入，22 条真实键名 / 45 处 `TODO-confirm`。
- `platform-objects.md` — 46 行平台对象映射记录。
- `integration-example.diff` — 两处接入示例；`trigger_hub` 侧写的是 `runtime_config.get_params()["ceo_roas_green_min"]`，`trigger_hub.py:7` 已 `from ad_growth.runtime_config import runtime_config`，故 `runtime_config` 单例可用。

W1 不用它开工（交付物见 §4/§5）；W2 之后以 22 条切片为输入。两条 `TODO-confirm`（`Chunk.source` 改动是否破坏 42 题 `expect_sources`；`trigger_hub.py:371` 的 4.0 是否属 CEO 考核口径）列入 §11。

---

# 8 风险与 kill criteria

**Kill criteria（任一触发即执行，不留愿景化尾巴）**
- **K1（G3 失败）**：W2 变异测试不红（改 `ad:rule:eq-primary` / 重排 C 编号后 CI 仍绿）→ 判 G3 失败，回滚 L4/L5 全部，只保留 W1 四类 bug，此后不得再以「本体」名义立项。
- **K2（G5 失败）**：工单差 <15%（5%–15% 重跑并延长语料窗口，仍 <15%）→ 降级为「口径注册表 + 引用门禁」，对外停用「轻量本体」一词。
- **K3**：`registry_ref` 命中数低于切片条目数持续 2 周 → 停 L5。
- **K4**：生成器出现 `hand_written_values > 0` 或有人直改 `registry.json` → 本层立即下线，不允许改回人写。
- **K5**：30 天提交占比 <3.9% → 自动下线。
- **K6**：AD-Agent 本地 2 个未推送提交推上去后若改变 W1 验收基线 → 重测后修订 §4.1 对应条目，不硬执行。

**主要风险**
- 业务签核是单点：27 张卡定级 + VALID_STATUS 扩展无第二承担人，0.5h/周 封顶下排队 4–8 周；期间 W1 修 `kb_bot` 过滤可先把泄漏面关掉，不依赖签核。
- 别名归一触碰每日 01:00 生产巡检路径（`daily_patrol.yml` 的 `dry_run` 默认 false，推飞书/钉钉）：验收必须含 UK/VAT 话术回归测试，上线走一次 dry_run 影子对比。
- 传播延迟真实值 = AD-Growth 下一次 push 的 CI（无 schedule 触发）：安静期破损可挂数周。接受此限制而非引 repository_dispatch（单 owner 双仓下收益不抵复杂度）。
- 安全面：W1 收紧 Bot 过滤的同时，**不得**把口径表做成公网可一次抓取的 resource。既有暴露（AD-Growth 为 public 且 parameter_schema 已含 CEO ROAS 4.0 / CAC 150 / 止血线，`data/` 下 git 跟踪 CSV 是否真实数据未核实）在 W1 之前单独评估一次。
- 统计污染：tmp/outputs 4 份副本使 grep 放大 4–5 倍，所有量化必须先排除。
- [推测] 多品牌扩展（1 品牌 → 10 品牌）时 G2 不变量可能失效：parameter_schema 是扁平 list、渠道靠键名前缀编码、无品牌维度，品牌 #2 接入时要么枚举组合爆炸要么新增 id 段。本方案用「registry_ref 只引用不抄数值 + 别名扫描纳入 brand」把压力推迟，不声称消除。
- 跨仓知识回流仍写进黑洞（staging 无读取方、`source_version` 过期）、`kb_audit` 副作用写 `REVIEW-PRECHECK.md`：本层修版本戳与键名，投递落点问题记入风险不修，避免扩权到 ingest 状态机。
- `registry_ref` 是否成为第 4 个真相源：[推断] 它不承载数值/枚举/计数，只承载可解引用指针，失效形态是「指针悬空 → CI 红」而非数值静默漂移；尚无运行证据。
- private 侧 CI 断言不等价于「AD-Growth 会知道」：只等价于「owner 下一次在 AD-Agent 提交时会知道」，安静期延迟随 push 频率退化。

**最有力反例**：[推断]「这一切都是数据清洗和 bug 修复，不需要任何语义层的名义」。§1.3 已正面处理「已有图谱已够用」的成立范围；收益无统一分母，不能核算百分比，且 G5 实验今天跑不起来，超出第一周修复的产出至今无证据。本方案接受该反例的前提，并把它的成立条件做成 G3/K1 判据：L5 默认关闭、G3/G5 双 kill、对外名称降级，不预支任何收益。

---

# 9 硬约束清单（不可动）

[事实] 生产端点硬隔离（`MCP_STANDARD_v1.md:31`）；AI 不直接入库的人审门禁（`AD-Agent/README.md:33`）；git 唯一事实源（`docs/kb-mcp-setup.md:21`）；DuckDB 串行写（`SPEC.md:47` 的 `DB_WRITE_LOCK`）；工具注册数由测试钉死（21 行 `== 60`）；`graph/README.md` 约定「schema 变更需用户评审」「无 ref 的边不入图」。本体不得引入新的写入口或新权威源，只能以「引用 + 派生 + 人审」方式叠加。

---

# 10 对用户方法论理解的判定

| 方法论 v3 论断 | 判定 |
|---|---|
| 「企业真正要回答的是选对 profile、用对方法论、配好工具链」 | **不适用**：正确答案是 [推断] 不选任何 OWL2 profile（已建 SKOS-lite 模式层；用户两处明文否决 RDF/OWL；两仓零 RDF 依赖） |
| 「判断要不要建本体 = 判断四件事卡在哪一件」 | **仍有效，但答案改写**：[推断] 统一语义各自做了一半，打通关系/执行规则/驱动联动已由确定性代码解决；缺的是「让两套已有的互相可校验」（graph/schema 四件套 + parameter_schema 43 键 + decision_engine/trigger_hub/daily_patrol） |
| 「只是词表和对齐需求用 SKOS；数据校验用 SHACL；推理用 OWL2 EL+ELK」 | **只保留第一句的一半**：[事实] terms.json 已是 `skos:Concept` 字段形状；[推断] SHACL 在已有 CI 门禁的仓库里是换 DSL；EL+ELK 无推理需求（`validate.py` 98 行 + ci.yml 独立 step；两仓 py/toml/yml 对 pyshacl/elk 命中 0） |
| 「用 SAMOD 方式起步」/「把 10–20 个核心问题列出来反推结构」 | **起点后移**：[推断] 第一步是「盘点已有 + 量破损」（已有 28 类 / 43 键 / SCN-011 16 条）；能力问题清单改用 `tests/eval_questions.json` 42 题，28 题集不卫生须弃用 |
| 「哪怕只指定一个人每周花半天」 | **折半为 0.5h/周 并配自动下线线**（[待核实] 1 owner 双仓、127/96 提交；[事实] 无工时台账；G6） |
| 13.2 四条警惕 | **有实证**：缺出处（43/43 source 自由文本 + ≥5 处已指错）；SOP 只到替代手段层（`UPDATING.md` 145 行未覆盖跨仓回填）；隐性维护成本（生命周期四字段 0 消费者、`graph/schema` 仅 5/127 提交）；作者立场（标准栈当默认选项，本项目两条已否决路线） |
| 13.3「先做四件事自检」 | **执行了，且结论是「不做第四次建模」**（§1–§3） |

---

# 11 待核实清单（不作假定）

- 生产 `kb_stats graph_nodes` 实测值（D1；token 由 owner 提供，2 工作日内拿不到则记「生产端点未实测」）；Bot 面 `hold` 卡泄漏是否复现；D1 两项出结果前任何建模讨论推迟。
- 38 条自由文本 source 按 25 种 distinct 前缀的完整映射（`unresolved` 基线数值）；43 键 × CONFLICTS C 编号完整映射（仅抽样 5 处）；60 工具中 4 个 toolset 的默认值重复度。
- DuckDB `runtime_config` 表是否已覆盖默认值；`b1a8a3a` 推远端后 W1 验收 delta；`service.stats()` 的 88 与 cards/ 115 个 .md 的差额构成是否恰为 27 张 hold；6 值 status 分布（review 101 / rejected 12 / stable 5 / draft 3 / promoted 2）在何处复现；README「59 卡 / 313 QA」的计数方式；`dist/graph.json` 由谁何时重建；`raw/` 层 21MB / 95 条目中多少已蒸馏进卡片与图谱；`brain/skills` 6 个 SKILL.md 是否在别处有结构化副本被程序消费；`REVIEW.md`/`SOURCES.md`/`INDEX.md` 与 CONFLICTS 是否存在第四处口径重复登记。
- `integration-example.diff` 两条 TODO-confirm：`Chunk.source` 改 C 编号是否破坏 42 题 `expect_sources`；`trigger_hub.py:371` 的 4.0 是否属 CEO 考核口径 4.0 还是外部诊断线 2.2–4.5x（C19 双口径）。
- G5 实验所需 ≥120 广告-日真实导出由 owner 提供，未跑前工单集合是否改变一律「无法确认」；两仓作者数与提交数用 `git shortlog -sne` 核对（本文 127 / 94–96 为区间，未本轮实测）；第三仓 21 份 SEMANTIC-CONTRACT 与 SCN-011 评审日期（`SEMANTIC-CONTRACT-SCN-011.md`，2026-11-24）未本轮复核。
- 外部/网络类论断本次只沿用事实包，未联网复核，标 [待核实]：Fivetran `dbt_ad_reporting` 最新版本与 DuckDB 覆盖、unified.to Ads OpenAPI 3.0、Apache Ossie 0.1.1 许可、IAB Content Taxonomy 3.0、Morph-KGC 关系源列表、Re-SHACL 12 天 / rdflib 30s 数字、HICSS 47.9%、Meta/Google/TikTok/Amazon 官方 API 字段与归因窗口日期、schema.org / GS1 GPC / Amazon browse nodes 类型细节。

---

# 附录 证据索引（本文引用的仓库路径清单）

**方法论与本文工件**
- `./docs/knowledge/methodology-lightweight-ontology-v3.md`
- `archive/docs/ontology-plan-synthesis.md`（综合方案骨架）
- `docs/workflows/templates/check_registry.py`
- `docs/workflows/templates/registry-items.md`
- `docs/workflows/templates/platform-objects.md`
- `docs/workflows/templates/integration-example.diff`

**AD-Agent**
- `README.md`、`Dockerfile`、`.dockerignore`、`.gitignore`、`.github/workflows/ci.yml`、`compose.yml`
- `docs/knowledge/ad-agent-qa/graph/schema/{classes,relations,terms,rules}.json`
- `docs/knowledge/ad-agent-qa/graph/instances/*.nodes.json` 与 `*.edges.json`（35 对 / 70 文件）
- `docs/knowledge/ad-agent-qa/graph/tools/validate.py`、`graph/README.md`、`graph/dist/graph.json`
- `docs/knowledge/ad-agent-qa/{CONFLICTS.md,QUERY.md,INDEX.md,glossary.md,UPDATING.md,REVIEW-PRECHECK.md,SOURCES.md,REVIEW.md}`
- `docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md`、`cards/fundamentals/tcpl-financial-derivation.md`、`cards/architecture/ad-growth-v3-dual-brain-integration.md`
- `docs/knowledge/ad-agent-qa/cards/platform-ops/momcozy-bfcm-omnichannel-ad-playbook-2026.md`
- `docs/adr/adr-001-problem-map-ontology.md`、`docs/kb-mcp-setup.md`、`docs/kb-mcp-ops.md`
- `src/kb_audit.py`、`src/kb_bot/{kb.py,bot.py,llm.py,domains.json,domain.py}`、`src/graph_query/__init__.py`
- `src/kb_ops/{graph_export.py,graph_query.py,mcp_server.py,ingest.py,web/service.py,lint_semantic.py,evaluate.py}`
- `brain/skills/{ad-account-diagnosis,short-video-ads-diagnosis,paid-media-strategy}/SKILL.md`
- `tests/fixtures/eval_questions_28.json`、`tests/eval_questions.json`、`tests/test_kb_t_w4_07_signoff.py`

**AD-Growth**
- `ad_growth/{parameter_schema.py,runtime_config.py,economics.py,budget_constitution.py,decision_engine.py,daily_patrol.py,trigger_hub.py,compliance_gate.py,meta_preflight.py,meta_csv_parser.py,amazon_ppc.py,schema.py,storage.py,kb_bridge.py,skill_protocol.py,provider_clients.py,voc_miner.py,notifier.py,report_exporter.py,action_log.py,causal_incrementality.py,brand_aff_service.py,brand_bidding_guard.py,category_live.py,category_live_sources.py,category_registry.py,mcp_catalog_meta.py,mcp_core_ops_tools.py,mcp_intel_admin_tools.py,mcp_http_router.py,v4_planning_router.py}`
- `app.py`、`mcp_server.py`、`pyproject.toml`、`requirements.txt`、`.env.example`、`.env.prod.example`
- `docs/{MCP_STANDARD_v1.md,SPEC.md}`、`docs/adr/`（16 篇）、`.github/workflows/{ci.yml,daily_patrol.yml}`
- `tests/{test_step6_runtime_config.py,test_step9_cross_repo_kb_bridge.py,test_step11_daily_patrol.py,test_step24_v49_live_autopilot.py}`、其他 `tests/test_*.py`
- `data/ad_growth.duckdb`、`data/sample_meta_ads_manager_en.csv`、`tmp/outputs/new-environment-20261217/`

**AI组织变革**
- `docs/08-data/{SEMANTIC-LAYER-STRATEGY.md,FLOW-09-ONTOLOGY-PILOT.md,SEMANTIC-CONTRACT-SCN-011.md}`、`docs/08-data/` 下 21 份 SEMANTIC-CONTRACT 与 3 份 json
- `docs/03-scenarios/ONTOLOGY-READINESS.md`
- `docs/14-research/ONTOLOGY-BOOK-ANALYSIS.md`（四项决策记录未逐条复核，标待核实）

**生产端点**：`aigc.sagegogo.com/mcp`（AD-Growth 引擎）、`ad.sagegogo.com/mcp`（AD-Agent 知识检索）。
