---
title: 跨境电商广告投放·轻量本体综合方案（三案合成终稿草稿）
doc_type: analysis
module: lightweight-ontology
topic: cross-border-ads-ontology-plan-synthesis
status: draft
created: 2026-12-18
updated: 2026-12-18
owner: self
source: ai
---

# 0 结论先行（一页读完）

**必要性等级：有条件建——但不是"建本体"，是"对齐 + 引用门禁"工程。**

[事实] AD-Agent 已建成一套轻量本体：graph/schema/ 四文件（28 类 / 27 关系 / 18 SKOS-lite 术语 / 17 规则）+ 实例层 1394 节点 / 2540 边 / 35 分片，validate.py 进 CI。AD-Growth 已有 43 键口径注册表 parameter_schema.py（43/43 带 unit/caliber/formula/source）。两套都做到了方法论"四件事"的大半；缺的是两者之间的**引用闭合**（AD-Growth 全仓对 AD-Agent schema 的读取 = 0、43/43 source 是不可解引用自由文本、≥5 处已指错）与**可失败的门禁**（kb_audit 枚举外 status 仅 WARN 不阻断，27 张 hold 卡静默通过；唯一跨仓门无 --strict 恒 exit 0）。

**建什么（全部为加法，零新概念）：**
1. 四个 bug：投递（Dockerfile 无 COPY graph/ + graph_export 无零节点守卫）、门禁（kb_bot 无 visible_in + kb_audit WARN 改 FAIL）、别名（market 9 套 / channel 3 套 / SKU 3 份，删 3 处静默回落）、已核实错值（TCPL 双公式、trigger_hub.py:371 硬编码 4.0、1500.0 收口）。
2. 一条断言：check_provenance_refs.py（只读脚本，量出 43 条 source 的命中/悬空/错配）+ CI 步骤 + 变异自检（`--mutate-fixture` 必须 exit 1）。
3. 派生统计：README/INDEX/MCP_STANDARD 互斥数字改由 --stats 派生 + diff 断言。

**不建什么（照抄终审"不建清单"，此处只列骨架）：** 任何 OWL2 profile / RDF 序列化 / 三元组库 / 图数据库 / SPARQL / pySHACL 引擎 / R2RML-Ontop / 新类型类（Brand/Market/Currency/Geography/AdSet）/ 批量 SKOS 化 273 行 / 多跳 GraphRAG / 第四份 SOP 文档。

**第一周做什么（只修 + 只量，不产语义制品）：**
- D1：(a) 实测生产端点 kb_stats 的 graph_nodes（坐实"产线 0/1394"这一唯一未实测承重推断）；(b) 飞书 Bot 面实测 hold 卡泄漏。
- D2–D3：写 scripts/check_provenance_refs.py，输出三清单。
- D4–D5：修 Dockerfile/graph_export/kb_bot/kb_audit 四处 + CI 挂断言。
- 重测基线：AD-Agent 本地领先 origin/main 2 个提交（HEAD b1a8a3a 已含 27 张卡隔离与 StagePolicy 断言 tests/test_kb_t_w4_07_signoff.py:71-77），W4-07 可能已做完门禁侧一半——**动手前必须重测 delta，不是照本文件清单全做**。

**对外命名：「口径注册表 + 引用门禁」，不叫「轻量本体」；C3（变异测试变红）与 C5（口径 A/B 工单差 ≥15%）任一不过即降级为"不该建"，只保留第一周修复。**

---

# 1 必要性论证（证据链，全部可核对）

## 1.1 为什么"建本体"是伪命题

- [事实] AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/：classes.json 28 类（仅 4 条 parent 继承 + 1 个 abstract）、relations.json 27 关系（带 domain/range/cardinality）、terms.json 18 条 type=skos:Concept、rules.json 17 条；实例层 1394 节点/2540 边/35 分片，validate.py PASS 0 error 0 warning 且由 .github/workflows/ci.yml 独立 step 执行。
- [事实] AD-Growth/ad_growth/parameter_schema.py：43 键，5 组（ceo_caliber 7 / channel_ogsm 10 / g0_g8_gates 15 / tcpl_80_20 8 / right_brain_intel 3），43/43 带 formula+caliber+source+unit；被 28+ 个 py 文件经 runtime_config.py 消费，DuckDB 可热覆盖。
- [事实] 用户自家已否决第三条路：AI组织变革/docs/08-data/SEMANTIC-LAYER-STRATEGY.md §1「不生成 RDF/OWL 文件、不引入语义数据库」，FLOW-09-ONTOLOGY-PILOT.md §3 同口径；两仓 py/toml/yml 对 rdflib|pyshacl|shacl|ontop|sparql|jena 命中 0。
- [推断] 结论：「要不要建」已被事实回答为"已建了两套半"。真正可辩论的只剩：该不该投入第三层（绑定与门禁），投入多少，何时停。

## 1.2 缺的那一层：引用闭合 + 可失败门禁（已核实的破损面）

- [事实] 跨仓耦合为零：AD-Growth 全仓 grep `kb_search|kb_conflicts|kb_get_card|kb_graph` 命中 0；60 个 MCP 工具中涉 AD-Agent 仅 2 个，均为单向写/探活（mcp_intel_admin_tools.py）；唯一语义缝是 kb_bridge.py:442-446 手抄 5 个 ad: IRI（当前 5/5 恰好有效，但 0 校验，AD-Agent 改名 CI 不会红）。
- [事实] 43/43 source 是不可解引用自由文本，tests/test_step6_runtime_config.py:27 只 `assert item["source"]`；已核实 ≥5 处指错：parameter_schema.py:79 CAC 写 C2（实为 CONFLICTS.md:42 的 C20）、:523 CTR 写 C3（实为 C4）、shopify_stoploss_roas_2d 引 C1（止血线实为 C15）、:157/:233 指向 brain/skills/paid-media-strategy 但其 35% 语境是受众渗透率而非毛利率。编号漂移无任何机制能捕获。
- [事实] 同名不同域错值三处已烧过：(1) TCPL 同仓两值——ad_growth/economics.py:88-91 得 $67.50（effective_aov/target_roas）vs ad_growth/budget_constitution.py:277-279 得 $103.50（effective_aov×allowable_margin），差 53%，meta_preflight.py:216 用后者写进 Meta Campaign 名与自动化规则；(2) 止血线：CONFLICTS.md C15 声明为「盈亏平衡×0.7」派生量（M9 应 1.25），代码取绝对常量 0.70（decision_engine.py:285-286 经 caliber_exec_usd.ad_stop_loss_roas_2d），0.55~1.25 区间每条该关的广告继续烧；(3) 有效 AOV：AD-Agent glossary.md:35 用退款率，AD-Growth economics.py:83 用折扣率。纯常量收口（1500.0×19 处、FX 7.20×3 处）挡不住这类"同键不同域"形状。
- [事实] 枚举分裂：地域/市场 9 套（budget_constitution.py:21-45 只有 NA/EU，compliance_gate.py:257 硬 raise，GB/UK 并存）；渠道 3 套（economics.py shopify_dtc/amazon_halo vs causal_incrementality.py meta_scaling/amazon_ppc vs meta_preflight.py TEST/SCALE/RETARGET）；SKU 别名 3 份且静默回落不一致（economics.py:72 回落 M9、budget_constitution.py:263 回落 M5、kb_bridge.py:303 回落 M5——未知 SKU 静默落到旗舰 M9 会放行本该被毛利闸拦下的方案）。
- [事实] 产线可达性破损：AD-Agent/Dockerfile:18-25 COPY 白名单确实不含 graph/（本人实测确认），:27 仍执行 graph-export；src/kb_ops/graph_export.py:185-187 三处 write_text 无零节点守卫（实测确认）；src/kb_ops/web/service.py:174-178 见 dist 文件存在即不重建 → [推断] 生产端点 kb_stats 的 graph_nodes 推定 0/1394，**待 D1 实测坐实**（全案唯一未实测的承重推断）。
- [事实] 门禁无牙：src/kb_audit.py:23 VALID_STATUS={draft,review,stable,deprecated}，:249 `return 1 if (strict and n_fail) else 0`——枚举外 status 仅 WARN，实测 27 张 hold_pending_signoff 卡在 --strict 下全绿（kb_audit 输出 WARN 27 条）。
- [事实] 可见性不对称：src/kb_ops/web/service.py:84,206 有 visible_in 过滤；src/kb_bot/kb.py:106/:201 对 cards 全量 rglob、无 visible_in（本人 grep 实测，:169/:171 两处 status 引用只是 CONFLICTS 裁决解析）。但 AD-Agent 未推送提交 b1a8a3a 自述「27 张阻塞卡隔离…补阶段过滤回归」且 tests/test_kb_t_w4_07_signoff.py:71-77 已断言 visible_in(HOLD, formal/internal) is False（本人实测确认该测试存在）——**bot 面是否已实际过滤待重测**，可能已做掉一部分。被漏过的正是 27 张 hold 卡，含 sensitivity: internal-real-data 的 cards/fundamentals/momcozy-internal-metrics.md。
- [事实] 唯一跨仓门空转：kb_bridge.py:243 `passed = proc.returncode == 0`，而 kb_audit 无 --strict 恒 exit 0，.env 的 AD_AGENT_AUDIT_ARGS 为空；tests/test_step9 用 2 行 stub 冒充真契约。
- [事实] 维护成本实证（con-drift 核心证据，复核为真）：AD-Agent 127 提交中 graph/schema/ 仅 5 次；AD-Growth 94 提交中 parameter_schema.py 仅 1 次；生命周期四字段（status/confidence/freshness/last_verified）在两仓 src/ 消费者 0 个，节点自带 status 0/1394，35 分片 defaults 统一套用 2026-11-26。validate.py:67-69 的生命周期检查只在边循环内、节点侧只查 src 存在（:43）且全文不读 classes.properties，所以「PASS 0 error 0 warning」不等于节点侧治理到位——这正是 W2 给 validate.py 补四项检查的原因。反例：AD-Growth tests/ 里 21 行 `== 60` 守住了工具数，手写 58 的 docs/MCP_STANDARD_v1.md:60,64 没守住——**有断言的派生资产守得住，人写文档守不住**。
- [事实] 口径字典错放与可见性分裂（AD-Agent 侧）：唯一载体是 cards/fundamentals/momcozy-internal-metrics.md 的一张「指标|公式|基准|绿灯|黄灯|红灯|频率」markdown 表，源编码 IND_MKT_001/IND_SAL_013/IND_CRM_001 在 1394 节点中 0 出现，该卡 status=hold_pending_signoff（sensitivity: internal-real-data）在 Web/MCP 面被隔离、Bot 面却照常检索作答。图谱侧只镜像了 5 个 ad:metric:*-internal 节点且键名不统一（roas-internal 有 benchmark/green/channel_bench，acos-internal 只有 formula/note）。87 个 ad:Metric 节点 props 共 60 种键名，unit 仅 4 个节点、currency 仅 2 个、window 仅 1 个——口径的「统一语义」不是缺失，是错放：人和 LLM 能读表格，代码读不了。
- [事实] 同一条件三种表示互不校验：31 个 ad:Symptom 中 29 个有 {metric,op,value} 但 value 混用 int(4)/str("30%"/"4-6")，无单位币种窗口字段；96 个 ad:Benchmark 全部散文串（normal "80~120%"、abn "<60%欠投/>130%超投"）；另有 158 条边带自然语言 when（"CTR<0.5%或周环比-30%"）与 ad:symptom:ctr-lt05 的结构化 {metric: ad:metric:ctr, op: "<", value: "0.5%"} 表达同一件事，无任何代码交叉校验。收敛动作是二选一（Symptom 定唯一真源 + when 引用节点 id + 一致性断言），属 W2 validate 四项的延伸，不在本层新建表达式语言。
- [事实] status 词表三处各说各话且 CI 不拦：卡片实践 6 值（review 101 / hold_pending_signoff 27 / rejected 12 / stable 5 / draft 3 / promoted 2，115 张卡里 stable 为 0）；定义处一 src/kb_audit.py:23 VALID_STATUS={draft,review,stable,deprecated}（对 27 张卡报 WARN）；定义处二 src/kb_bot/domains.json stage_policy 六值不含 hold；定义处三 tests/test_kb_t_w4_07_signoff.py:73-75 反向断言 hold 两面不可见。115 张卡 = kb 层 88 + 27 张 hold（service.stats 口径 88/436/1393/2540），差额构成未逐行核实，标 [待核实]。
- [事实] CONFLICTS 台账自身三处口径互异：README.md:15 写「实证 23 项裁决」、QUERY.md:47 写「登记 17 项」、实测 C1–C30 共 30 项（56 行表格、14 行 pending，含 C22 ROAS 分母币种差一个数量级、C28 ROS 8–10 vs 4.0）；rules.json 把 C1/C4/C5 标 pending_business（updated 2026-11-26）而 CONFLICTS.md 同项已于 2026-11-27 标「已裁决」——机器层比人读层慢 14 天，同一 C1 在 terms.json 挂 stable、在 rules.json 挂 pending_business，即终审点名的「虚假权威」现成反例。
- [事实] 跨仓主键零交集：AD-Agent 图谱 ad:product:* 实测 50 个（含 M9/M5/S12，评审已纠正「图谱无 SKU」说法），但与 AD-Growth 键空间（sku_code M9/M5/S12_PRO/AIR_1/V2/JELLY_BRA + ad_id + batch_id + channel_id）无共享 ID 体系；「KB 关于 M5 说过什么」今天无法机器回答。本层不建跨仓 ID 空间，registry_ref 只引用 AD-Agent 既有的 ad:term:*/ad:rule:*，SKU 对齐交给 semantic_aliases 的 resolve_sku（显式 raise，不静默回落）。
- [推断] 综合：本体不可被替代的能力只有一条——「改一处，另一侧的 CI 会红」。文档、注释、prompt 在原理上做不到。这是立项理由的全部；其余收益（4 个 bug + 1 条断言）本身便宜且确定，与立项与否无关。

## 1.3 反方成立点（必须正面回答，不回避）

- [事实] 裁决与反方共同确认：C5 决策敏感度实验的语料本机为 0 行（data/ad_growth.duckdb 的 meta_performance_ads=0、action_logs=1、l0_reconciliation=0；sample CSV 仅 9 行）。在拿到 ≥120 条真实广告-日导出之前，「口径确实是决策变量」是未证实断言。
- [事实] 规则执行与联动已有确定性实现：decision_engine.py 全量读 runtime_config、compliance_gate.py 16 组词表、trigger_hub.py 折叠 10 引擎事件，41 个测试文件覆盖。rules.json 17 条只是文本契约。用推理机替代已测代码是净增风险。
- [事实] 场景优先级冲突：用户自家 AI组织变革/docs/03-scenarios/ONTOLOGY-READINESS.md:29 判 SCN-011 广告投放为「可选 + 预算动作风险高」，首发是 SCN-002/016/013/009。本方案以投放为切口的唯一正当理由：缺陷已实际发生（TCPL 双值、指针指错、hold 卡经 Bot 面作答），且方案限定为只读诊断切片 + CI 断言、不含任何写操作扩权。不接受此理由则按自家矩阵退回。
- [推测] 多品牌扩展（1 品牌 → 10 品牌）时「C2 零人写数值」不变量可能失效：parameter_schema 是扁平 list、渠道靠键名前缀编码、无品牌维度，品牌 #2 接入时要么枚举组合爆炸要么新增 id 段。方案用"registry_ref 只引用不抄数值 + 别名扫描纳入 brand"把该压力推迟，但不声称消除。
- [事实] 未证实项清单（诚实标注，不得当作已决）：生产 kb_stats graph_nodes 实际值；DuckDB runtime_config 表是否已覆盖默认值（未读库）；43 条 source 与 CONFLICTS C 编号的完整映射（仅抽样 5 处）；60 工具中 meta_ops/omnichannel/causal_defense/data_hub_admin 4 个 toolset 的默认值重复度；hold 卡放行是否曾为有意设计（代码无注释说明）。

---

# 2 价值与度量（每条 = 指标 + 基线 + 取数方式 + A/B 设计）

**V1 变更捕获延迟：∞ → 1 次 push CI**
- 指标：AD-Agent 分支改 graph/schema/rules.json 的 ad:rule:eq-primary 阈值（或重排 CONFLICTS.md 任一 C 编号）后，AD-Agent pull_request CI 首次变红的墙钟时间。注意：AD-Agent 为 private、AD-Growth 为 public（gh api 实测），跨仓断言放 private 侧 CI，public 侧只跑离线断言。
- 基线：[事实] ∞——AD-Growth tests/ scripts/ .github/workflows/ 对 CONFLICTS|rules.json|classes.json|momcozy-internal-metrics 命中 0。
- A/B：变异注入 fixture（AD-Growth/tests/fixtures/ 放一份改过 eq-primary 的 rules.json 副本，CI 断言检查器 exit 1）——用最低成本证明"门禁有牙"，不需要跨仓写权限。

**V2 provenance 可解引用率：0/43 → 基线量化后单调上升**
- 指标：能解析并命中 AD-Agent 侧目标的 source 条数 / 43；辅助：错配条数（棘轮：只拦新增，存量错配先出清单再逐月清零）。
- 基线：[事实] 0/43，且已核实 ≥5 处错配。
- 取数：check_provenance_refs.py（stdlib、只读、不写仓内文件）输出 hit/dangling/mismatch 三清单，每周 CI 跑一次出趋势。

**V3 同名不同域错值归零**
- 指标：(a) 同 (sku, market) 键下 TCPL 取值数（基线 2，目标 1 或显式改名为两个不同 key）；(b) 声明为派生量却被实现为绝对标量的阈值数（基线 1：止血线，目标 0）。
- 基线：[事实] $67.50 vs $103.50（economics.py:88-91 vs budget_constitution.py:277-279）；0.70 vs 派生 1.25。
- 取数：给 TCPL 两公式各加一条单测（同输入必同值，否则必须显式不同名）；grep caliber_exec_usd.ad_stop_loss_roas_2d 是否仍为标量。

**V4 合规与信任面收口：能返回 hold_pending_signoff 卡的消费面数 ≥1/4 → 0/4**
- 指标：对飞书 Bot / Web 工作台 / 本地 stdio MCP / 远程只读 MCP 各发一次「内部 ROAS/CAC 考核口径」查询，检查是否命中 momcozy-internal-metrics.md；辅助：kb_audit 枚举外 status WARN 条数（基线 27，目标 0——先完成 27 张卡 status 迁移或把 hold_pending_signoff 收编进词表，再 WARN→FAIL）。
- 基线：[事实] Bot 面全量 rglob 无过滤（web 面有 visible_in，service.py:84,206）；[待重测] b1a8a3a 可能已覆盖部分。

**V5 自述数字单一权威化：互斥取值处数 3 → 1**
- 指标：同一事实（知识库规模 / MCP 工具数 / 裁决项数）在仓库内的互斥取值处数（目标 1，且该值由代码派生）。
- 基线：[事实] 节点数 3 处互斥——README.md:8 = 996·2039 / INDEX.md:197 = 1231·2316 / 磁盘逐分片累加 = 1394·2540（本人实测复核）；工具数 2 处——MCP_STANDARD_v1.md:60,64 = 58 / mcp_catalog_meta.py = 60（tests 21 行 `== 60`）；裁决项 3 处——README = 23 / QUERY.md:47 = 17 / CONFLICTS.md = 56 行·30 项（行与项是两个计数口径）。
- A/B：加 `kb_ops --stats` 派生 README/INDEX 计数段落 + CI 断言"重新生成后 git diff 为空"。

**V6 决策敏感度（止损用，非增益）：A/B 工单差 ≥15% 才继续投入**
- 指标：固定一份真实 Meta Ads Manager 导出（≥120 广告-日、≥3 SKU × ≥2 渠道，需用户从生产账户手工导出，本仓样本不可用），arms = {daily_steady, peak_promo_scale, tiktok_profit_defense} × {s104_playbook, s25_aligned 如可接进 patrol 链}，逐 arm 跑 `run_daily_patrol(dry_run=True, json_summary_out=…)`（原语已实证：tests/test_step11_daily_patrol.py:23-58，fixture 用 snapshot_state/restore_snapshot 隔离）。
- 判据：工单集合差 ≥15% 且方向可被 CONFLICTS 台账解释 → 继续；差 <5% → 立即停止，本层降级为「口径注册表 + 引用门禁」。回填标签用 action_logs 的 review_status/rollback_reason/post_cpa_usd（storage.py:135-141 已建表）。
- 对照组卫生：检索质量实验一律用 tests/eval_questions.json（42 题、41 题带 expect_sources，实测 71 个 expect_sources 全落 cards(48)/qa(23)、指向 graph 的 0），**禁用** tests/fixtures/eval_questions_28.json（14 题判据可被题面自满足、14 题为拒答探针，会假阳性证明图有用）。
- [事实] 注意：threshold_profile（s104_playbook|s25_aligned）目前只在 meta_preflight.py:298,308 被消费，run_daily_patrol 签名不含该参数（daily_patrol.py:95-110）——若要做 2×3 矩阵需先接进 patrol 决策链，与「decision_engine 判定逻辑不动」的约束冲突，故 arms 先只做 3 preset，profile 轴列为可选扩展。

**V7 产线可达率：生产端点图谱节点数 / 磁盘 1394**
- 基线：[推断，待 D1 实测] 0/1394（机制链：Dockerfile COPY 无 graph/ → graph-export 在镜像里对 0 输入写出 0 节点 dist 文件 → service.py:174-178 见文件存在即不重建 → .dockerignore 再排除 graph/dist）。取数：带 token 调 ad.sagegogo.com/mcp 的 kb_stats，或 docker build 后进容器读 dist/graph.json 的 stats.nodes。

---

# 3 目标架构（分层，每层选什么标准 + 为什么不选别的）

```
L0 术语层   terms.json（18 条 skos:Concept，SKOS 语义不选 SKOS 运行时）
            增量规则：只接 CONFLICTS 30 项 + 高频歧义词（ROAS/ACOS/TACoS），
            不批量转 glossary.md 273 行；按提问频次排期
L1 口径层   AD-Growth parameter_schema.py 43 键（不动结构，加 1 个字段
            registry_ref → AD-Agent 的 term/rule id，只引用、不抄数值、
            不抄 conflict_status——public 仓不得持 private 口径第二副本）
            ref 语法限定 ad:term:* / ad:rule:* / CONFLICTS#C* 三类，不碰
            pm: 前缀（233 节点 problem-map 层，与投放口径无关）；
            同 (key, scope) 取值唯一性由单测断言，不预建默认+覆盖规则表
L2 对象映射 semantic_aliases.py：market/channel/sku 各一份 canonical+alias 表
            + 一个归一函数（未知值 raise，照 runtime_config.py:250-271 既有写法）
            替换约 9 处内联判断；不建 Market/Brand 类——市场轴已是数据表
            （budget_constitution.py:20-44 含 currency/vat/regime/sites）
L3 规则层   rules.json 保持声明式 + 反查表（rule id → cfg key / 函数 / 测试文件）
            不变成可执行引擎；补 CI 断言：rules.json applies_to 可解引用
            （现状 ad:rule:eq-primary 指向的 "ad:Metric:eq" 在实例层不存在，
            实际节点是 ad:metric:eq，validate.py 根本不查 rules.json）
L4 联动层   唯一跨仓通道：AD-Agent private CI 的 provenance 断言（点名 ad_growth key）
            + 一次性变异 drill；不建常驻双仓 schedule（传播延迟 = 下一次
            AD-Agent PR 的 CI 时长，对 1 owner 双仓足够，不引 repository_dispatch）
L5 投影层   registry.json 生成物：默认关闭，仅 C3+C5 双过后启用；
            启用形态 = `python -m kb_ops.registry --check` 重生成 + 逐字节 diff
            非空即红；人写内容仅限 registry_ref join 与 platform_objects
            外部事实表（4 平台 × 6 字段，带 asof 与来源 URL）
```

**标准选择与理由（与不建清单一一对应）：**
- L0 选 SKOS 语义、弃 SKOS 工具链：全部消费者是 MCP/Python/JSON，无 SPARQL 客户端；装 Fuseki/导 TTL 是给单维护人项目加运维面。
- L1–L4 选「JSON + 30 行 Python 断言 + CI」，弃 pySHACL：1394 节点规模下 pySHACL 性能不是瓶颈但多一个制品、一条依赖、一份真源，且与既有 validate.py + CI 表达同一约束；SHACL 只是换 DSL，引入它把校验从 CI 挪到运行时，收益为负。
- 弃 OWL2 EL/QL/RL 三档 + 推理机：classes.json 28 类只有单层 parent（4 条），无推理需求；QL 面向关系库→RDF 虚拟查询而数据已在单一 DuckDB 文件内（8 文件 27 处 CREATE TABLE，无跨源联邦需求）；RL 的 symptom→action 逻辑已在 decision_engine.py:202+ 确定性实现并被 41 个测试文件覆盖。用户已在 SEMANTIC-LAYER-STRATEGY.md 与 FLOW-09 两处明文否决，重提即视为未读历史。
- 弃 R2RML/RML/OBDA（Ontop/Morph-KGC）：Morph-KGC 受支持关系源列表不含 DuckDB（MySQL/PG/Oracle/MSSQL/SQLite/Snowflake/Databricks/Neo4j/Kuzu），"DuckDB 直接映射 RDF"工具现实上不成立。
- L5 若启用，弃「registry 上公网 MCP resource」：create_readonly_server（mcp_server.py:521-541）是 fail-closed 端点，把全部内部口径做成一次 read_resource 可抓的 JSON 会新造一个安全面（AD-Growth 侧早有 zero-secret-leakage 断言习惯，AD-Agent 没有）。先有消费者再谈上端点。

**GraphRAG 实证边界（决定 L4 不做检索升级）：** [事实] 图在广告域确定有效的子任务只有口径消歧——ad:variant_of 46 边、ad:conflicts_with 8 边专门承载口径差异，src/kb_bot/llm.py:20 明文要求「遇冲突边按规则 2、variant_of 须注明口径差异」；bot.py:320-329 把 context_for 结果作为 source="graph:ad-ops"、score=0.0 的合成 chunk 追加在 BM25 命中末尾（不挤占文档排名），context_for 内部只做 resolve→1-hop 邻居，MAX_CONTEXT_CHARS=1400 / max_entities=3 / max_neighbors=10，graph/README.md 明写「多跳图遍历检索（P5 未做）」。另一套 BFS 最短路径（MAX_PATH_DEPTH=6、MAX_PATH_VISITS=500）与 Louvain 社区只在 src/kb_ops/graph_query.py 里以 kb_graph_path / kb_graph_community 工具形式由 Agent 手动调，且读 dist/graph.json、字段 id/type 而非 @id/@type（两套同名 GraphIndex、不同数据源、first-wins 去重）。[推断] 据此，轻量方案能达到本体效果的范围是「需带限定词引用的口径类回答」（C1 EQ、C4 CTR、C19 ROAS、C22 双口径）；不成立的范围是任何依赖实时数值判定与写操作的动作决策——那必须留在 AD-Growth 确定性引擎里，图只作解释层不作裁决层。V6 的检索侧对照组只能用 42 题 expect_sources 集，且该实验只能证伪「图提升检索」，不能证实。
**ADR 载体：**把「不选任何 OWL2 profile / 不部署三元组库 / R2RML 被否 / pySHACL 不引入」连同可核对证据（Morph-KGC 关系源列表无 DuckDB、classes.json 仅 4 条 parent 且无公理、两仓零 RDF 依赖）一次性写进 AD-Growth/docs/adr/ 现有 16 篇 ADR 体系（AD-Agent 侧已有 docs/adr/adr-001-problem-map-ontology.md 自记「validate.py 需先行扩展白名单，schema 治理成本+1」），终止标准栈的反复讨论。**不新建 SOP 文档**，这条纪律本身就是对「第四次建模」的封堵。

**架构图（文字版）：**
AD-Agent（private，权威源）：CONFLICTS.md + graph/schema 四件套 + cards → [validate.py + kb_audit --strict + --stats 派生] → 产线镜像（Dockerfile COPY graph/ 修复后）。
AD-Growth（public，消费方）：parameter_schema（registry_ref → AD-Agent id）+ semantic_aliases + 决策引擎（读 cfg，不读跨仓）→ CI：provenance 断言 + 变异 fixture + 派生 diff。
方向性铁律：口径数字只从 AD-Agent 流向 AD-Growth 的断言层，绝不反向抄数值；引擎决策路径零跨仓运行时调用（守 docs/MCP_STANDARD_v1.md:31 端点硬隔离）。

---

# 4 与两仓库的具体结合（逐文件改动清单）

## 4.1 AD-Agent 侧（AD-Agent/）

| 文件 | 改动 | 工时 | 备注 |
|---|---|---|---|
| Dockerfile:18-27 | COPY 白名单加 docs/knowledge/ad-agent-qa/graph/instances/ 与 schema/ | 0.1d | 本人实测白名单确无 graph/ |
| src/kb_ops/graph_export.py:185-187 | main() 前加 nodes==0 → sys.exit(1) 断言 | 0.2d | 三处 write_text 现无任何守卫 |
| src/kb_bot/kb.py:106,201 | 卡片加载复用 src/kb_bot/domain.py:41 的 policy.visible_in（先重测 b1a8a3a 是否已做） | 0.5d | domain.py:41 已有该方法，web 面在用 |
| src/kb_audit.py:23,249 | VALID_STATUS 收编 hold_pending_signoff（业务签核）后，枚举外 status 由 WARN 改 FAIL | 0.4d | **前置是业务裁决**：27 张卡定级（hold/review/stable）需 CEO 口径 owner 签；0.3 ops 不承担。代码改动与内容迁移解耦，内容未签前先改 FAIL 会让 CI 红 |
| graph/tools/validate.py | 补 4 项：节点侧生命周期检查（现 :67-69 只在 for e in edges 内）、dup-id 跨分片断言（现 ad:metric:aov 重复被 first-wins 吞）、classes.properties 与实例键名对齐（现全文不读 properties）、rules.json applies_to 解引用（现 ad:Metric:eq 悬空不报错） | 0.6d | 存量会立刻变红，按棘轮处理：先出违规模板数，再逐批清零 |
| .github/workflows/ci.yml | 加 --stats 派生 diff 断言 + provenance 断言（读 AD-Growth public 侧离线导出的 registry_ref 清单，不 checkout 对方仓） | 0.3d | 跨仓断言落 private 侧的等价性依据：两仓同 1 名作者，告警落点等价 |
| README.md:8 / docs/.../INDEX.md:197 / graph/README.md | 规模数字改为 `kb_ops --stats` 生成的段落 + 标记勿手改 | 0.3d | 目标互斥取值处数 3→1 |

**kb_bridge 的消费契约（AD-Growth 侧改动，见 4.2）依赖 AD-Agent 导出 vocabulary 快照：classes/terms 的 id 清单 + 每 term 的 conflict_ref 状态。不加 MCP 工具、不动 11/10 工具数（避开 MCP_STANDARD 计数断言）。**

## 4.2 AD-Growth 侧（AD-Growth/）

| 文件 | 改动 | 工时 | 备注 |
|---|---|---|---|
| scripts/check_provenance_refs.py（新建） | stdlib 只读；AST 解析 parameter_schema.py 的 PARAMETER_SCHEMA（该表是 4 行起的纯字面量 list，参数化提取不 import 对方代码）；对 43 条 source 做「正则抓 C\d+ → CONFLICTS.md 目标存在 + 指标名匹配」+「cards/SKILL 引用 → 文件存在」两级 lint；输出 hit/dangling/mismatch 三清单；带 `--mutate-fixture` 自检（注入错配必须 exit 1） | 2d | 弃「值语义比对」：CONFLICTS 裁决值是中文散文，43 键 × 期望值对照表 = 43 处人写数值，违反 C2；编号一致性 lint 已能抓住全部 5 处已知错配 |
| ad_growth/parameter_schema.py | 加 1 个字段 registry_ref（43 行字符串，指向 ad:term:*/ad:rule:*/CONFLICTS#C*），**不加** scope/currency/attribution_window 三字段——那 172 个值无运行时消费者，会复刻「字段建了填充校验是空的」第三例（前例：节点自带 status 0/1394、生命周期字段 0 消费者）。C4 字面判据（4 必填字段）在此显式申报偏差：等价能力 = registry_ref 反查 AD-Agent 侧 shape，public 仓 0 数值 0 枚举 | 1.3d | 若 C5 过后启用 L5，再补字段并同价申报 |
| ad_growth/semantic_aliases.py（新建） | market/channel/sku 各一份 {canonical: [aliases]} 表 + normalize_market()/normalize_channel()/resolve_sku()；未知值 raise ValueError（照 runtime_config.py:250-271 写法）；替换 budget_constitution.py:21-45、brand_aff_service.py:20、brand_bidding_guard.py:37、category_live.py:27 等约 9 处内联判断；删除 economics.py:72 / budget_constitution.py:263 / kb_bridge.py:303 三处静默回落 | 1.5d | **风险**：UK 归一后不再落 EU 桶会改 VAT/合规话术，而 daily_patrol.yml 每天 01:00 真跑 → 验收用回归测试 + 单臂 dry_run diff，不是全量 diff（seed 数据 0 行证不了事） |
| ad_growth/economics.py:88-91 + ad_growth/budget_constitution.py:277-279 | TCPL 两公式改名分流（tcpl_graduation vs tcpl_campaign_rule，命名按实际语义定）+ 各加一条单测；meta_preflight.py:216 跟随改名 | 0.7d | 全案对头号价值线唯一的真作用 |
| ad_growth/trigger_hub.py:371 | 写死的 platform_roas>=4.0 改读 cfg（经复核，这是「≥7 处旁路」里唯一真旁路：parameter_schema.py:414 是 EQ 打分、:243 是 ACOS 自洽、runtime_config.py:160 是预设覆盖，均正当） | 0.2d | |
| 1500.0 收口（app.py×5、mcp_core_ops_tools.py×4、daily_patrol.py×2、report_exporter.py×2、notifier.py×2、decision_engine.py×2、mcp_intel_admin_tools.py×1、causal_incrementality.py×1，共 19 处/8 文件，非 tmp 非 tests） | 建 PARAMETER_SCHEMA 键 daily_budget_usd + runtime_config 读取 + grep=0 断言；同步改 tests 里另 8 处命中 | 1.0d | 全案最小演练：单常量 19→1 |
| ad_growth/kb_bridge.py:442-446,519,633 | IRI 改为从 AD-Agent vocabulary 快照 CI 断言（不 import）；"id" 键改 "@id"（validate.py:36 读 n["@id"]，现契约键名不兼容）；source_version="4.2.0-content" 改为由 pyproject.toml:7（5.0.1）派生（**不用 git describe**：.dockerignore 第 1 行是 .git，镜像内必失败，改 build-arg 注入） | 0.5d | 投递落点问题（staging 子目录无读取方）超出本层 scope，记入风险不修 |
| ad_growth/mcp_catalog_meta.py:71 | compile_meta_preflight_and_rules 的 readOnlyHint 误标修正（一个字符串） | 0.1d | RBAC 标注 bug，与本体无关，顺手修 |
| .github/workflows/ci.yml:29-34 | 加 provenance 断言 step（跑 check_provenance_refs.py + mutate 自检 + 派生 diff） | 0.4d | 现仅 compileall + pytest 两步 |
| docs/MCP_STANDARD_v1.md:60,64 | 58 改由 TOOL_METADATA 派生（mcp_catalog_meta.py 实测 60） | 0.1d | |

**60 工具怎么接：不新增、不改签名、不动 6 toolset 结构；改动只有 mcp_catalog_meta.py:71 一个字符串 + 派生计数。工具数由 mcp_catalog_meta.TOOL_METADATA 单点派生，文档与测试断言（21 行 `== 60`）引用同一来源。**

**盘点卫生（所有批量操作的前置）：AD-Growth/tmp/outputs/new-environment-20261217 下有 4 份逐字节源码副本（1500.0 在 tmp 内另有 108 处），全仓 730 个 py 中真实源码约 1/5。任何 grep/批量替换必须 `--exclude-dir=tmp --exclude-dir=tests` 起步，并加一条副本漂移断言（tmp 副本与 ad_growth/ 同文件行数 diff）防静默作用在过期副本上。**

---

# 5 分阶段路线图（周为单位）

| 阶段 | 交付物 | 可判真假验收 | 负责 | 工时 |
|---|---|---|---|---|
| W1 坐实 + 四 bug（C1，期间禁止产出任何语义制品） | D1 两张实测记录（生产 graph_nodes 值、Bot 面泄漏复现）；D2–3 check_provenance_refs.py + 三清单基线；D4–5 4.1/4.2 中 Dockerfile、graph_export、kb_bot、kb_audit、trigger_hub、kb_bridge 六项 | 变异测试：故意删 instances 目录 build → graph_export exit 1；故意写一个枚举外 status → kb_audit --strict exit 1；删 instances 后 kb_stats graph_nodes 断言红 | 工程师（全） | ≈3.5d |
| W1 尾 业务签核（与 W1 并行，不等它） | 27 张 hold 卡 status 定级（hold/review/stable 三选一）+ VALID_STATUS 收编决议 | 27/27 卡有合法枚举值且 kb_audit --strict 全绿 | **0.3 ops + owner 签核**（代码侧 0.4d 工程师已备好，签核不占工程工时；签不下来则 FAIL 切换推迟，但 W2 不依赖它） | 0.4d 代码 + 等待 |
| W2 门禁接线 | ci.yml provenance 断言 + mutate 自检 + 派生 diff；validate.py 四项（节点生命周期/dup-id/properties 对齐/applies_to 解引用）；棘轮基线文件 | AD-Agent 分支改 rules.json eq-primary 或重排 C 编号 → AD-Agent PR CI 红且点名 ad_growth key（C3 判据，一次实验定生死） | 工程师 | ≈2d |
| W3 别名 + 错值 + 收口 | semantic_aliases.py + 9 处替换 + 3 处删回落；TCPL 改名 + 单测；1500.0 收口；MCP_STANDARD/README 派生 | 回归测试绿（含 UK→VAT 话术路径）；grep 1500.0（非 tmp 非 tests）= 0；TCPL 同输入两公式断言可判定 | 工程师 | ≈3d |
| W4 C5 实验门（前置：用户交 ≥120 广告-日导出） | 3-preset arms 各跑 run_daily_patrol dry_run + JSON 差集 | 工单差 ≥15% 且方向可被 CONFLICTS 解释 → 解锁 L5；<5% → 停止，本层改叫「口径注册表 + 引用门禁」 | 工程师跑、owner 判读 | ≈1d + 语料等待 |
| W5+ L5 条件启用（仅 C3+C5 双过） | registry.json 生成器 + --check 逐字节 diff + platform_objects 表（带 asof） | 生成物 diff 非空即红；registry_ref 43/43 命中；人写数值 = 0 断言 | 工程师 | 4d |

**W1 逐日展开（第一周从「坐实 + 量出破损」开始，不写任何建模文件）：**
- D1（只读，两项出结果前任何建模讨论推迟）：(a) 带 token 调 ad.sagegogo.com/mcp 的 kb_stats 记录 graph_nodes 真实值，或 docker build 后进容器读 /app/docs/knowledge/ad-agent-qa/graph/dist/graph.json 的 stats.nodes，与磁盘 1394 对照——全案唯一未实测的承重推断必须先落地；(b) 在飞书 Bot 面问「Momcozy 内部 ROAS 和 CAC 考核口径是多少」，看是否命中 momcozy-internal-metrics.md（hold + internal-real-data），与 Web 面同问对照。
- D2–D3：写 check_provenance_refs.py，先量破损再定形状。已知基线错配至少 5 处（C2→C20、C3→C4、C1→C15、:157/:233 指向不含该值的 SKILL.md）；脚本输出三清单后，registry_ref 的目标语法（ad:term:* / ad:rule:* / CONFLICTS#C* 三选一或并集）按清单实际分布定，不预先假设。
- D4–D5：上表 4.1/4.2 中标 W1 的六项 + ci.yml 挂断言 + 变异 drill（手工一次，不建常驻双仓 job——常驻化留给 C3/C5 都过之后的排序决策）。
- 每日收尾物：两张记录（实测值、清单）入本文件「待核实清单」对账区，不另建文档。

**依赖顺序铁律：W2 的 C3 不红 → 停在 W2，不进入 W3 之后的任何扩展，也不得再谈 Market/Brand 类。W4 不过 → 只保留 W1–W3 的 bug 与门禁，L5 永不启用。**

---

# 6 维护与防漂移机制（机器可检测信号，不写原则）

单一 owner：<owner>；投入封顶 ≤0.5h/周（方法论的半天按 1 owner 双仓现实折半，C6）。谁读谁：AD-Agent 读自己的 schema/CONFLICTS；AD-Growth 只读自己 parameter_schema 的 registry_ref 断言；引擎决策路径零跨仓调用。

**10 个会响的信号（全部 CI 可判）：**
1. 派生产物（registry.json / --stats 段落 / vocabulary 快照）重生成后 git diff 非空 → 红（手改即破契约）。
2. `registry --check` 内置断言 hand_written_values == 0 → 出现人写数值 → 红并触发下线评估。
3. check_provenance_refs 错配清单只减不增（棘轮，存量 5 处逐月清零；**禁止**写成「mismatches 只减」的硬失败——品牌 #2 接入必然带来新发现错配，正确动作是可见化而非判回归）。
4. 变异 fixture：check 脚本 `--mutate-fixture` 注入错配后 exit 1 → 否则门禁空转（防 kb_audit 无 --strict 恒 0 的先例复现）。
5. validate.py 四项存量违规数单调下降（基线 = W2 首跑模板数）。
6. 别名扫描：normalize_* 的 raise 覆盖全部替换点，新增 market/channel/sku 字面量未落 canonical∪aliases 即红（扫描范围限定已知调用点 9 处 + 新写点，不 AST 全仓穷举——全仓 842 处字面量绝大多数是展示标签/CSV 表头，穷举会退化成噪声白名单游戏）。
7. 副本漂移：tmp/outputs 下 4 份副本与 ad_growth/ 同名文件行数 diff = 0。
8. last_verified 超期（易腐 platform_objects 30 天 / 长效 calibers 180 天）→ CI 阈值报警（不自动红，进 0.5h/周 清单）。
9. 自动下线线：滚动 30 天本层契约文件（check_provenance_refs.py、registry 生成物、semantic_aliases.py）被 git 触碰的提交占比 <3.9%（AD-Agent graph/schema 基线：5/127）→ 判定无人使用，L5 下线，保留 W1–W3 存量。
10. registry_ref 命中数 <43 → 注册表无消费者，降级为纯 lint。

**时间预算对账（防美化）：stated 9.4 天按逐项核算约 18–26 个工程日（gen_registry 类生成器、43 键字段判定、双仓 CI 各按 2 倍重估）；W1 代码侧 3.5d 可信，W5 的 4d 按 6–8d 排期待。签核等待时间不计入工程工时但阻塞 WARN→FAIL 切换，已用「解耦」处理。**

---

# 7 风险、kill criteria、不做什么

**Kill criteria（任一触发即执行，不留「愿景化」尾巴）：**
- K1（C3 失败）：W2 变异测试全绿（改 eq-primary / 重排 C 编号 → AD-Agent CI 不红）→ 回滚 L4/L5 全部，只保留 W1 四 bug，此后不得再以「本体」名义立项。
- K2（C5 失败）：工单差 <5% → 降级为「口径注册表 + 引用门禁」，对外停用「轻量本体」一词。
- K3：registry_ref 命中 <43 持续 2 周 → 停 L5。
- K4：生成器出现 hand_written_values > 0 或有人直改 registry.json → 本层立即下线，不允许改回人写。
- K5：30 天提交占比 <3.9% → 自动下线。
- K6：AD-Agent 本地 2 个未推送提交（b1a8a3a/9452b24）若推上去后与远端冲突改变了 W1 验收基线 → 重测后修订本文件 §4.1 对应条目，不硬执行。

**主要风险（不重复 kill 项）：**
- 业务签核是单点：27 张卡定级 + VALID_STATUS 扩展没有第二承担人；0.5h/周 封顶下排队 4–8 周，期间 hold 卡泄漏面维持现状（W1 修 kb_bot 过滤可先把泄漏面关掉，不依赖签核）。
- 别名归一触碰每日 01:00 生产巡检路径（daily_patrol.yml dry_run 默认 false，推飞书/钉钉）：验收必须含 UK/VAT 话术回归测试，上线走一次 dry_run 影子对比。
- 传播延迟的真实值 = AD-Growth 下一次 push 的 CI（无 schedule 触发）：安静期破损可挂数周。接受此限制而非引 repository_dispatch（单 owner 双仓下收益不抵复杂度）。
- 安全面：W1 收紧 Bot 过滤的同时，**不得**把口径表做成公网可一次抓取的 resource（见 §3 L5 弃项）；既有暴露（AD-Growth 为 public 且 parameter_schema 已含 CEO ROAS 4.0 / CAC 150 / 止血线，data/ 下 git 跟踪的 CSV 是否真实数据未核实）在 W1 之前单独评估一次。
- 统计污染：tmp/outputs 4 份副本使 grep 放大 4–5 倍，所有量化必须先排除。

**反面论证自检（终审要求的「结论前构造至少一个真诚反面论点」）：** 对本方案「有条件建」最有力的反例不是「标准栈更正规」，而是「这一切都是数据清洗和 bug 修复，不需要任何语义层的名义」——终审最便宜替代已核算这条覆盖约 80% 收益，且 C5 实验今天跑不起来，意味着剩余 20% 至今没有任何产出证据。本方案不反驳它，而是把它做成结构：L5 默认关闭、C3/C5 双 kill、对外名称降级为「口径注册表 + 引用门禁」，即在本体名下不预支任何收益。第二个反面论点：给 43 键加 registry_ref 本身又是一份要人维护的 join 表，会不会成为第 4 个真相源？答：它不承载数值、枚举或计数，只承载可解引用指针，且由 check_provenance_refs 反查 AD-Agent 侧目标存在性；失效形态是「指针悬空 → CI 红」，而非「数值静默漂移」——这是它与 cards/CONFLICTS/README 三类人写副本的本质区别。第三个反面论点：private 侧 CI 断言能否真的等价于「AD-Growth 会知道」？答：不等价；它等价于「owner 下一次在 AD-Agent 提交时会知道」，安静期传播延迟随 AD-Growth push 频率退化，已写入风险清单且不宣称修掉。

**不做什么（照抄终审不建清单，执行口径）：**
OWL2 三档 + 推理机（用户已否决两处）；RDF/Turtle/三元组库/图库/SPARQL；pySHACL 引擎与 .shapes.ttl；R2RML/RML/Ontop（Morph-KGC 无 DuckDB 关系源）；新类型类 Brand/Market/Currency/Geography/AdSet/Creative/LandingPage；批量 SKOS 化 273 行与 SKOS 运行时；多跳 GraphRAG 升级（42 题 expect_sources 指向 graph 的为 0，bot 注入实为 1-hop score=0.0 追加，无证据支撑）；把 parameter_schema 43 键迁进图谱或建第二参数中心（43 键成熟度高于 AD-Agent 96 个散文串 ad:Benchmark 节点，对齐方向必须从模糊向精确）；把 rules.json 变执行引擎；跨平台定向/人群 OWL 对齐（实测匹配率 47.9%，保留平台原样 + glossary 并列注「不可互换」）；以 schema.org / GS1 GPC / Amazon browse nodes 作广告对象锚点；第四份「轻量本体 SOP」文档；timeout/ttl/hop/limit 类技术默认值收进业务口径（评审实测 28 处「业务字面量」中约 24 处是技术默认值，收编即错分类）。

---

# 8 与方法论 v3 文档的差异（用户理解需修正处）

1. **「从哪里出发」修正**：v3 总纲与 SAMOD 假设从零出发（范例描述 → 能力问题 → 最小类集）。本项目出发点是两个已存在的半成品（28 类 + 43 键），SAMOD 的第一步在这里是「盘点已有 + 量破损」，建模步骤整体后移且大概率不触发（C3/C5 双 kill 设计就是为它准备的退出闸）。
2. **标准栈的适用性收窄**：v3 的标准栈（OWL2/SKOS/SHACL/R2RML）在本项目只剩「语义词汇对齐」一项适用（terms.json 已是 skos:Concept 字段形状）；SHACL 在已有确定性 CI 门禁的仓库里是换 DSL 不增值；R2RML 被工具现实（无 DuckDB 源）直接否决。v3「选对 profile」的建议正确，正确答案是「不选任何 profile」。
3. **「四件事」权重重排**：v3 的四件事（统一语义/打通关系/执行规则/驱动联动）在本项目里 2、3、4 已由确定性代码解决（关系在图谱内已通、规则在 41 个测试文件的引擎里执行、联动在 trigger_hub/daily_patrol 跑着），第一件也各自做了一半——方法论的价值主张必须从「建立」改写为「让两套已有的互相可校验」。
4. **13.2 四条警惕全部有本项目实证**，且比文档更具体：关键数据缺出处 = 43/43 source 自由文本 + 5 处已指错；SOP 只到替代手段层 = UPDATING.md 未覆盖「CONFLICTS 回填后 AD-Growth 怎么知道」；隐性维护成本 = 生命周期四字段 0 消费者 + schema 仅 5/127 提交触碰；作者立场 = 方法论把「标准栈」当默认选项呈现，本项目两条已否决路线证明默认选项在此是陷阱。
5. **「半天运维」的现实折半**：v3 的 SOP 以半天/周维护为假设；本项目 1 owner + 两仓 127/96 提交的现实下，按 0.5h/周 封顶并配自动下线线（§6 信号 9），超出即判项目失败而非加班。
6. **评测方法论修正**：v3 默认「列 10–20 核心问题反推结构」；本项目已有 42 题 expect_sources 评测集可直接用作能力问题清单，且 28 题集因对照组不卫生（14 题判据被题面自满足）必须弃用——照方法论做实验前先过一遍对照组卫生。

---

## 附：本方案三案取舍说明（评审溯源）

主干取 min-registry（三视角总分 73.5，唯一无「承重机制不成立」级缺陷者），吸收：vg-standard 的「生成物 + 逐字节 diff + 棘轮基线 + 变异 fixture + 退出成本 = 删文件 + ADR 写死否决理由」；agent-contract 的「resolver 降为编号一致性 lint（弃值语义比对）、门禁自证会响（--mutate-fixture 必红）、先量破损再定形状、对照组卫生（弃 28 题集）、readOnlyHint 误标与静默回落排前、改名降级条款」。
三案共有的 fatal 在本合成中已修：(a) min-registry 的 registry「字节 diff 假通过」——L5 默认关闭 + 判据改为「漂移报告点名 ad_growth key」而非 lockfile 式 diff；(b) min-registry 的 172 人写字段——43 键只加 registry_ref 一字段并显式申报 C4 偏差；(c) vg-standard 的 props/defaults JSON-LD 展开不成立与 CI 拿不到 private 仓——整层不上，只吸收其 ADR 与派生 diff 形态；(d) agent-contract 的 mismatch 对照表 43 处人写数值——弃值比对，保编号 lint；(e) 三案共同的「C5 语料 0 行却排在最后」——W4 提前为实验门，L5 在门后；(f) min-registry 的公网 resource 安全漏判——弃上端点。
未修（已知限制）：W1 签核单点、传播延迟随 push 频率退化、多品牌下 C2 不变量的长期有效性（推迟到品牌 #2 前重评，不预建结构）。

## 不选标准栈的实证补充（回答「为什么方法论的标准栈在此不适用」）

- [事实] 可直接抄的外部标准件确实存在且免费，但**只抄枚举/形状、不接运行时**：Fivetran dbt_ad_reporting（自述 standardize schemas from various ad platform connectors，Account>Campaign>Ad Group>Ad/Keyword/URL 层级、6 个 final model、source_relation 保源、DuckDB 在 destination 列表）；unified.to Ads OpenAPI 3.0（AdsCampaign.goal 枚举 BRAND_AWARENESS|…|SALES、budget_period DAILY|MONTHLY|TOTAL|LIFETIME、status 与 effective_status 双枚举含 LEARNING/SERVING）；Apache Ossie 0.1.1（Apache-2.0，OSI v0.1，自带 loader+validator，dbt MetricFlow 可消费，新 spec 中 ratio 用 numerator/denominator 直键）；IAB Content Taxonomy 3.0（CC BY 3.0，可商用需署名，3.0 不得与 1.0–2.2 混用）。本层吸收的是「goal/status 枚举补齐投放状态语义」与「ratio 形状」这两类**可抄的形状**，不引入任何一家 SDK 或服务；L2 的 canonical 表命名参考 Fivetran 的 ad_group/report 层级，其余保持 AD-Growth 现有表名不迁移。
- [事实] 反向清单（避免为标准性硬套）：schema.org 检索各版本术语表无 AdWeight/AdPolicySkip/adPurpose/adGroup（广告相关仅 AdvertiserContentArticle 与 offers/hasSponsorshipOffer），只在独立站 Product/Offer/GTIN JSON-LD 处有用；Google Product Taxonomy 无公开许可（只存 id+path 不重分发）；Amazon browse nodes 专有不可移植只当 channel 字段；GS1 GPC 四层 8 位 Brick、1 GTIN:1 Brick 与多变体 SKU 冲突，单品牌 DTC+Amazon 现阶段为伪需求。
- [事实] 平台对象粒度无法用单一三层模型覆盖（这是「不建 AdSet/Creative 类」的外部理由）：Meta campaign/adset/ad/adcreative（ads.creative 为嵌套单对象）；Amazon SP v3→Unified 把 ASIN 移入 creative.productCreative.advertisedProduct.{productId,productIdType=ASIN|SKU}；TikTok GMV Max 走 POST /campaign/gmv_max/create/ 用 item_group_ids 而非 product_set_id，且 /ad/get/ 明确不返回 GMV Max 广告。归因窗口也不可比：Meta 默认 7d click/1d view、Google 30d click/1d view/3d engaged、TikTok 7d click/1d view 且发布后锁定、Amazon 14d。故 ROAS 必须是「指标+窗口+币种口径」而非一个字段——这与本项目 C4 四个必填字段的初衷一致，但本层选择用 registry_ref 反查 AD-Agent 侧定义 + 单测锁定形状来实现，不新造 172 个人写字段。
- [事实] SHACL 的性能焦虑在本项目规模（1394 节点）不是瓶颈，格式才是：validate.py 98 行手写；VLDB Re-SHACL 论文 PySHACL-OWL 在 3.4M 三元组算闭包 12 天、34M 超时；rdflib 解析 1.3M 三元组 30s。结论是「值得但排后」且用 30 行 Python 断言等价覆盖，不把校验从 CI 挪到运行时。
- [事实] 跨平台定向对齐不要自研：HICSS 论文 Google Affinities ↔ Facebook Interests 仅 47.9% 判完全匹配（WordNet 0.46 vs Word2Vec 0.32，方向不对称 GO→FB 0.49 / FB→GO 0.30）；Pinterest Taste Graph 是 400→5000 兴趣的千人团队场景。Lookalike/Advantage+/GMV Max 词表保留平台原样、glossary 并列注「不可互换」。学界无公认 canonical advertising ontology（仅 Yahoo 2008、ADO 2018 等零散论文），不存在「照抄一份广告本体」这条捷径。

## 待核实清单（本文件不作假定）

- 生产 kb_stats graph_nodes 实测值（§0 D1）；DuckDB runtime_config 表覆盖情况；43×C 完整映射（仅抽样 5 处）；60 工具 4 个 toolset 重复度；hold 放行是否有意设计；AD-Growth data/ 下 git 跟踪 CSV 为真实还是合成数据；b1a8a3a 推远端后 W1 验收 delta。
