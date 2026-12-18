---
title: 跨境电商广告投放·轻量本体落地方案（口径注册表 + 引用门禁）
doc_type: architecture
module: ontology
topic: ad-lightweight-landing
status: stable
created: 2026-12-18
updated: 2026-12-18
owner: self
source: human+ai
---

# 0 先校对理解，再给结论

**结论先行：你对「从哪里出发」的理解需要修正，起点不是从零建模，而是盘点已有资产、量已核实破损面，再把两套已有资产接成一层可运行的轻量本体；这直接改变方法论文档结论的适用性**。

方法论 v3 的一句话结论是「企业真正要回答的不是『要不要建本体』，而是选对 profile、用对方法论、配好工具链」（`./docs/knowledge/methodology-lightweight-ontology-v3.md`，下文简称「方法论 v3」）。这句话的前提是「手上还没有本体」。你的实际状态不是这样：

- [事实] `AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/` 下已有 classes.json 28 类（4 条 parent 继承 + 1 个 abstract）、relations.json 27 关系（带 domain/range/cardinality）、terms.json 18 条 `type: skos:Concept`、rules.json 17 条；实例层逐分片累加 1394 节点 / 2540 边 / 35 分片（70 个文件），`graph/tools/validate.py` 实跑 PASS 0 error 0 warning，且 `AD-Agent/.github/workflows/ci.yml:20-23` 有独立 graph validate + `kb_audit --strict` 两个 step。
- [事实] `graph/README.md:15-16` 自己写明：「本目录是 ad-agent-qa 的**语义层**」「设计对齐语义底座（SKOS-lite 模式层 + JSON 实例层），不建语义数据库」。
- [事实] 另一仓也有一份口径注册表：`AD-Growth/ad_growth/parameter_schema.py` 的 `PARAMETER_SCHEMA` 43 键，43/43 带 `unit/caliber/formula/source/min/max/step`（另 43/43 带 `key/group/group_title/label/type/default`，AST 实测字段名恰 13 个），分 5 组（ceo_caliber 7 / channel_ogsm 10 / g0_g8_gates 15 / tcpl_80_20 8 / right_brain_intel 3），被 27 个 py 文件直接 import `runtime_config.py` 消费（grep 口径：`ad_growth/`＋根级 `app.py`/`daily_patrol.py`、排除 `__pycache__/tests`，按 import 语句＝27；「28」为含 `runtime_config.py` 自身的子串口径），DuckDB 可热覆盖。
- [事实] 你自述的「996 节点图谱」来自 `AD-Agent/README.md:8`「59 张知识卡 / 313 条原子 QA / 996 节点·2039 边领域本体图谱」。这是**过期的人写数字**：`docs/knowledge/ad-agent-qa/INDEX.md:197` 写 1231 节点 / 2316 边，磁盘实测 1394 / 2540，`graph/dist/graph.json` 的 stats.nodes=1393（跨分片重复 `ad:metric:aov` 两份、first-wins 吞掉一份）。同一事实三处互斥取值。README:57 的「内部考核口径字典 ROAS≥4.0 优、CAC≤¥150」内容属实，但载体是一张 markdown 表（`cards/fundamentals/momcozy-internal-metrics.md`），不是机器可读实体。

**你的理解哪里对**：把方法论 v3 的四件事当判断坐标系是对的；怀疑「轻量方案隐性成本被低估」是对的（本仓有实证，见 §1.3）；怀疑「关键数据缺出处」是对的（43/43 的 source 是不可解引用自由文本）；认为要先做 A/B 再下结论是对的（§2 V6）。

**哪里需要修正**：(1) 「要不要建本体」在本场景不是待决问题——已建两套半，本项目要建的正是**把两套已有资产接成一层的轻量本体**，第三仓 `AI组织变革/docs/08-data/` 还有 21 份 SEMANTIC-CONTRACT 与 4/5 完成的 FLOW-09 本体试点；(2) 「选对 profile」不适用——你已在 `AI组织变革/docs/08-data/SEMANTIC-LAYER-STRATEGY.md` §1 与 `FLOW-09-ONTOLOGY-PILOT.md` §3 明文否决「不生成 RDF/OWL 文件、不引入语义数据库、不做自动化本体推理」，两仓 py/toml/yml 对 `rdflib|pyshacl|shacl|ontop|sparql|jena` 命中 0，正确答案是**不选任何 OWL2 profile**；(3) 「996 节点」不是「已有一个小图谱、可再建一层轻量本体」，而是「已有一个进 CI 的模式层 + 一个比自述大 40% 的实例层，且自述数字本身已腐坏」——起点是盘点与量破损，不是建模；(4) 你把两仓称作「知识库（AD-Agent）」和「应用网站（AD-Growth）」：前者成立，后者误导你自己——真正烧钱的五处已核实破损（TCPL 双公式差 53%、止血线 0.70、`trigger_hub.py:371` 的 4.0、`1500.0` 19 处、未知 SKU 静默回落）都不在展示层，而在 AD-Growth 的决策路径上，它是带 43 键口径注册表的投放决策引擎（`aigc.sagegogo.com/mcp`，§3 图）；按「网站」定位会让 §4.2 的 W1／W3a 行被当成「前端不归我改」而整列漏掉。

**结论（一页读完）**

| 四问 | 一页答案 |
|---|---|
| 从哪里出发 | 盘点已有资产、量已核实破损面，不是从零建模（§1.1、§1.2） |
| 创建的必要性 | 投递／门禁／溯源指针／错值四处破损已实测；跨仓运行时读取 = 0 = 未接线的事实本身，即本层（轻量本体）缺失的定义，构建立项理由（§1.2、§1.2.1） |
| 价值 | 分层见 §2 开头：确定可得 ≈1 sprint（含五处已核实烧钱错值的口径单点化＝决策侧可观察差）；条件价值仅 G3+G5 双过才启用 L5 公网投影；不主张「图/推理提升检索质量」这类未证实收益 |
| 路线 | W1 坐实与修复 → W2 门禁接线 → W3a 错值收口 → W3b 别名归一 → W4 实验门 G5 → W5 条件启用（§5 阶段表；先做哪三件、机会成本与 1 周/3 人天降级见 §5.0） |

[推断] 必要性等级：**建。建的是「复用两仓已有模式层 + 口径注册表 + 引用门禁」这一层轻量本体**——不新建概念，新建的是把两套已有资产接成一层、可被代码消费的绑定、契约与门禁；被否掉的只有「从零另建一套平行本体」与重型 RDF/OWL 栈（§3.1）。四条实测依据见 §1.2（AD-Growth 对 AD-Agent schema 的运行时读取 = 0、43/43 的 source 是自由文本且已核实 ≥5 处指错、`kb_audit.py:248` 使枚举外 status 仅 WARN 不阻断、27 张 `hold_pending_signoff` 卡在 `--strict` 下静默通过）。[推断] 本体的存在性由 §1.2 已核实破损与 §2 V2–V5 判；G3 只判「跨仓引用门禁是否接通」这一条可检验主张，不判本体必要性；文档、注释、prompt、CI 脚本同样可实现「改一处，另一侧的 CI 会红」，故 G3 不构成「本体不可替代」的证据。

**判据编号（G1–G6；`CONFLICTS.md` 的 C1–C30 编号保持原样，勿混用）**

| 编号 | 唯一布尔判据 |
|---|---|
| G1 | 删 `graph/instances/` 或写枚举外 status 时，CI 至少一条断言变红 |
| G2 | 本层交付物中人写数值/枚举/计数 == 0，且每个口径数字可 grep 到派生代码位置 + ≥1 条 CI 断言 |
| G3 | 改 `rules.json` 的 `ad:rule:eq-primary` 或重排 CONFLICTS C 编号 → 对侧 CI 变红（引用闭合可证伪）（G3 只判门禁接通性，不判本体必要性） |
| G4 | 类型化口径只覆盖已核实同名不同域案例；实现限定为既有 43 键加引用与限定词字段 + 一处断言；偏差须显式申报 |
| G5 | W4 工单差 ≥15% 且方向可被 CONFLICTS 解释；<15% 停止（G5 只判先接哪些口径与 L5 公网投影是否启用，不判本体存在性、不停用名称） |
| G6 | ≤0.5h/周 投入封顶且自动下线线可判 |

**术语与行话锚点（全文一律按此指代，四词不作同义互换；把「图谱」当「本体」用即概念偷换）**：本体＝模式契约（类型契约 + 属性形状 + 规则语义 + 生命周期过滤）**且契约在消费端生效**；本仓现状＝词表层已建（classes 28 / relations 27 / terms 18 / rules 17）＋实例语料已建（1394 节点/2540 边）＋生效层未建（`AD-Agent/src/` 唯一读取的 schema 文件是 terms.json，逐条见 §1.2.1），本项目要建的就是生效层＋跨仓绑定；图谱＝graph 实例层（1394 节点/2540 边）；语义层＝graph/README.md:15 的「ad-agent-qa 语义层」（模式层＋实例层合称）；口径注册表＝AD-Growth `PARAMETER_SCHEMA` 43 键＋本层 `registry_ref`/`semantic_aliases`。行话（正文只解释这一次）：门禁＝CI 里一条**会失败**的检查，不是提示；引用闭合＝A 写的编号在 B 里真存在且语义对得上；可解引用／悬空＝那编号点得到／点不到；变异测试＝故意改坏一处（删目录、挪编号）看 CI 会不会红；棘轮＝只拦新增、存量列清单逐月清零；派生＝数字由脚本算出写入、不由人手抄；别名归一＝把 UK／GB／United Kingdom 收到同一 canonical 值；口径＝一个指标怎么算（公式、单位、窗口、币种、出处）；preset＝事先配好的一组阈值；hold 卡＝内容已写但业务未签字的卡；kill criteria／G 判据＝预写死的停止条件，触发即执行，不许「再观察」；`dry_run`＝只计算不落地、不真改平台设置。OWL2 profile／RDF／SPARQL／SHACL／R2RML＝方法论 v3 推荐的五件标准工具，本方案**一个都不引入**（数据本已躺在 JSON 与单个 DuckDB 里，无跨源查询也无自动推理；逐条见 §3.1）。

**建什么（全部加法，零新概念、零新依赖、零新真相源）**
1. 四类 bug：投递（`AD-Agent/Dockerfile:18-25` COPY 白名单无 `graph/`，:27 仍跑 graph-export；`src/kb_ops/graph_export.py:185-187` 三处 `write_text` 无零输入守卫）、门禁（`src/kb_bot/kb.py:106` 无 `visible_in`；`src/kb_audit.py` WARN→FAIL）、别名（市场 9 套 / 渠道 3 套 / SKU 3 份，删 3 处静默回落）、已核实错值（TCPL 双公式、`ad_growth/trigger_hub.py:371` 硬编码 4.0、`1500.0` 19 处收口）。
2. 一条断言：起步工件 `check_registry.py` + 一段 CI，先量出「5 条 C 引用 lint + 38 条自由文本名称解析」的 `hit/dangling/mismatch/unresolved` 四清单基线，再让 `--mutate-fixture` 证明门禁自证会响。
3. 派生统计：README / INDEX / `docs/MCP_STANDARD_v1.md` 的互斥数字改由单点派生 + diff 断言。
4. 本体外壳（复用而非新建真相源）：`registry-items` 的 13 键形状落进 `parameter_schema`（`registry_ref` ＋ `currency`/`attribution_window`/`cost_scope`，值全派生或 `TODO-confirm`）＋ platform 映射（@context 不建，`ad:` 前缀名维持不可解引用；见 §3.1） ＋ 一篇 ADR；跨仓接线在 W2（§4.2、§5.0）。

**第一周**：D1 两项实测、D2–D3 lint 基线、D4–D5 交付，逐日展开与验收见 §5。动手前重测 delta：[事实] AD-Agent 本地领先 `origin/main` 2 个提交（b1a8a3a、9452b24），`tests/test_kb_t_w4_07_signoff.py:70-75` 已断言 `visible_in(HOLD, formal/internal) is False`，W4-07 可能已做掉门禁侧一半，不能照清单全做。

**对外名称**：「广告投放轻量本体（口径注册表 + 引用门禁）」——本体名与工程侧名并列使用，不再互相替换。**双 kill 条款**：G3 变异不红 → 判「跨仓引用门禁未接通」，只回滚 L4 双仓接线与 L5，W3a/W3b 降级为单仓 lint 继续执行（K1）；G5 工单差 <15% → 只撤 L5 公网投影形态与「提升决策质量」措辞，保留 W1–W3b 的修复与门禁（K2）。两条各自独立触发，不可合并成一条终止条款。§8 K1–K7 触发条件：可机器检测的条款（K1–K4/K6）首次出现即锁/停，不等观察窗口；K3 的「命中数低持续 2 周停」与 K5 的「90 天无使用证据下线」（§6 信号 5）是预写的二次确认窗口，不是「再观察」。

**非工程读者最短路径**：该不该做、投多少 → §0＋§2.0＋§12.2；要开工 → §4＋§5；何时该停 → §8。

---

# 1 必要性：从哪里出发、创建的必要性在哪

## 1.1 已建两套半：建的是把已有资产接成可运行轻量本体的复用层

[事实] 两套半给出的是**词表层＋实例语料＋一条存在性校验**，尚不构成本体：类型契约、属性形状、规则语义、生命周期过滤四项在消费端均无生效点——`AD-Agent/src/` 唯一读取的 schema 文件是 `terms.json`（`src/graph_query/__init__.py:92`），`rules.json` 在两仓代码里零消费者，`graph/tools/validate.py:23-24` 只 load classes/relations 且不读 `classes.properties`，实跑 PASS 0/0 的同时 95/96 个 `ad:Benchmark` 违反 `classes.json:64-70` 声明的属性（逐条见 §1.2.1）。所以本节「已建」的范围到此为止，缺口即本项目要建的那一层。

| 已有资产 | 规模（实测） | 状态 |
|---|---|---|
| AD-Agent 模式层 | 28 类 / 27 关系 / 18 SKOS 术语 / 17 规则，4 文件 | `schema_version` 停在 0.1.x，最后修改 2026-12-06；`validate.py` 进 CI |
| AD-Agent 实例层 | 1394 节点 / 2540 边 / 35 分片 | 节点 `@id/@type/label/src` 各 100%，边 `@type/source/target/ref` 各 100% |
| AD-Growth 口径注册表 | 43 键 / 5 组，43/43 带 13 字段（key/group/group_title/label/unit/type/default/min/max/step/source/caliber/formula） | 被 27 个 py 文件直接 import 消费（27／28 两口径算式见 §0 资产段第 3 条），被 `tests/test_step6_runtime_config.py:29` 断言 source 非空 |
| AI组织变革语义底座 | `docs/08-data/` 实测 42 份 md + 9 json（含子目录 `G1-ENTERPRISE-PACK/` 则 50 份 md），21 份 SEMANTIC-CONTRACT | [事实] `SEMANTIC-CONTRACT-SCN-011.md:3` 自述「2026-11-24 评审通过」；[待核实] 其条目数自述 16／正文实数 17（见 §11）；该仓不在本次两仓实测范围，只引用其否决口径与契约份数 |

[事实] 用户自家已否决第三条路：`SEMANTIC-LAYER-STRATEGY.md` §1「不生成 RDF/OWL 文件、不引入语义数据库、不接入真实数据」，§2「明确不做：区块链六证明、语义数据库部署、多模态本体、自动化本体推理」；`FLOW-09-ONTOLOGY-PILOT.md` §3 同口径。

[推断] 结论：真正可辩论的只剩「该不该投入第三层（绑定与门禁）、投入多少、何时停」。方法论 v3 §三「判断要不要建本体，本质是判断这四件事你卡在哪一件」这一坐标系仍然有效，只是答案落在第一件事的后半段——不是「统一语义」，而是「让已有的两套统一语义互相可校验」。

**「轻量 vs 重型」主轴本场景不适用**：[事实] (a) 语义底座已建且进 CI（见上表与 §0：`validate.py` 与 `kb_audit --strict` 均为 `AD-Agent/.github/workflows/ci.yml:20-23` 独立 step）；(b) 两仓 py/toml/yml 对 `rdflib|pyshacl|shacl|ontop|sparql|jena` 命中 0（取证命令 `grep -rniE 'rdflib|pyshacl|shacl|ontop|sparql|jena' --include='*.py' --include='*.toml' --include='*.yml'`，两仓源码内命中 0；非 py 的唯一命中是 `AD-Agent/src/kb_ops/static/vendor/vis-network.min.js`，`AD-Growth/.venv/` 内 pygments 的命中属 `.gitignore:4` 排除的第三方包，不计入本仓依赖）；(c) 上条两处明文否决。[推断] 主轴已被既有资产锁定为「走轻量层（复用已有词表层＋实例语料，补生效层与跨仓绑定），重型层永不建」，v3 §九第三步升档条件（跨域复杂推理、强合规）不成立（推理需求由 `decision_engine.py` 确定性代码承担，见 §1.3），无档可升亦无档可降；全文只用 v3 四件事坐标系定位卡点。

## 1.2 缺的那一层：契约在消费端生效 + 跨仓绑定 + 可失败门禁（已核实破损面）

**结论：本节按跨仓引用 / 溯源 / 错值 / 枚举 / 投递 / 门禁 / 可见性 / 声明形状 / status / 主键分组列已核实破损面——这些破损独立支撑本层建设；跨仓引用闭合可证伪（G3）只是其中一条可检验主张，且只判门禁是否接通，不判本体必要性。**

**跨仓零读取。** [事实] AD-Growth 全仓 `grep kb_search|kb_conflicts|kb_get_card|kb_graph` 命中 0；涉 AD-Agent 的 2 个 MCP 工具在 `AD-Growth/ad_growth/mcp_intel_admin_tools.py:145,150`，均为探活/单向写投递。唯一语义缝是 `ad_growth/kb_bridge.py:442-446` 手抄的 5 个 `ad:` 前缀名（ad:Competitor / ad:Product / ad:Symptom / ad:Action / ad:KnowledgeAsset；graph 目录内 `@context` 命中 0，无命名空间声明、**不可解引用**，lint 的 hit/dangling 实为字符串存在性检查），当前 5/5 与 classes.json 有效，但无任何代码 import classes.json 做校验，AD-Agent 改名两仓 CI 都不会红。[事实] 今天两仓唯一真实在跑的数据依赖不是图谱，而是 `kb_bridge.py:325` 取 `cfg_full['params']` 后把约 10 个参数插值进卡片正文（`:360/:375/:381/:383` 与节点 cooldown `:445`）——载体是会随预设切换而陈旧的 Markdown 文本快照。[推断] 读法提醒：跨仓零读取、零解析器本身正是「两套已有语义资产互不可校验」的定义性证据，构建立项理由之一；G3 只判接线质量（见 §0 G3 行与 §8 K1 修订）。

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
- [事实] 止血线：CONFLICTS C15 声明为派生量（盈亏平衡×0.7，M9 应 1.25），代码取绝对标量 0.70（`decision_engine.py:286` 经 `caliber_exec_usd.ad_stop_loss_roas_2d` 读取），ROAS 落在 0.70~1.25 区间的每条该关广告继续烧（M9／shopify 路径；`parameter_schema.py:131` 该键 default 0.70、`:176` 1.20、`:206` 1.00，六个 SKU 按 `100/毛利率×0.7` 实算派生线 1.11~1.59；旧稿的「0.55」在两仓 grep 无出处，已按实测替换）。`economics.py:93` 已算出 `breakeven_roas=100/margin` 却不用。
- [事实] 有效 AOV：`AD-Agent/docs/knowledge/ad-agent-qa/glossary.md:35` 用退款率，`ad_growth/economics.py:83` 用 `proposed_discount_pct`（折扣率）。

**枚举分裂与静默回落。** [事实] 地域/市场至少 9 套独立定义且 GB 与 UK 并存（`budget_constitution.py:21-45` 仅 NA/EU、`brand_aff_service.py:20` 用 US/CA/GB/DE/FR、`category_live.py:27` 的 Literal 用 UK、`compliance_gate.py:257` 对 `market∉{NA,EU}` 硬 raise）；渠道 3 套（`economics.py:14-42` 的 shopify_dtc/amazon_halo、`causal_incrementality.py:37-39` 的 meta_scaling/amazon_ppc、`meta_preflight.py:29` 的 TEST/SCALE/RETARGET）；SKU 别名 3 份且未知时静默回落不一致：`economics.py:72` → M9、`budget_constitution.py:260` → M5、`kb_bridge.py:303`（return 语句）→ M5。未知 SKU 落到旗舰 M9 会放行本该被毛利闸拦下的方案。唯一做过 GB/UK 互认的是 `provider_clients.py:254,344`，属点状修补，无全局归一函数。

**产线可达性破损。** [事实] `AD-Agent/Dockerfile:18-25` COPY 白名单列 `src/`、`cards/`、`qa/` 与 8 个 md（:21-24 依次为 INDEX / SOURCES / CONFLICTS / QUERY / UPDATING / REVIEW / glossary / OVERVIEW），确无 `graph/`，:27 仍 `RUN python -m kb_ops graph-export`；`src/kb_ops/graph_export.py:185-187` 三处 `write_text` 无零输入守卫（main() :362-372 亦无）；`src/kb_ops/web/service.py:174-178` 见 dist/graph.json 存在即不重建；`.dockerignore:19` 再排除 `graph/dist`。[推断] 生产端点 `kb_stats` 的 `graph_nodes` 推定为 0/1394，机制链已核实、运行时数值未实测——列为 D1 必测项，不得当既成事实写进价值主张。

**门禁无牙。** [事实] `src/kb_audit.py:23` `VALID_STATUS={draft,review,stable,deprecated}`，`:248` `return 1 if (strict and n_fail) else 0`；实跑 `--strict` 输出 27 条「status=hold_pending_signoff 非法值」WARN 且 exit 0。唯一跨仓门 `ad_growth/kb_bridge.py:243` 用 `passed = proc.returncode == 0` 判定，`.env.example:48` / `.env.prod.example:47` 的 `AD_AGENT_AUDIT_ARGS` 为空；`tests/test_step9_cross_repo_kb_bridge.py` 的 `_create_mock_ad_agent_repo()` 用 3 行 `sys.exit(audit_exit_code)` 脚本替代真实 `kb_audit.py`（真实门禁输出未被该测试覆盖）。[推断] 即「CI 绿、产线空」的完整链路，其中 `graph_nodes` 生产值未实测。

**可见性不对称。** [事实] `src/kb_ops/web/service.py:84,206` 调 `policy.visible_in` 过滤；`src/kb_bot/kb.py:106`（`_load_card_sections` 的 cards rglob）无 `visible_in`（同文件 :199-201 的 `_scan_mtime` 也 rglob 但只取 mtime、不返回内容，非泄漏面），`src/` 内 `visible_in` 仅 `domain.py:41` 定义 + service.py 两处调用；`src/kb_bot/domains.json` 的 `stage_policy` 六值不含 hold。被漏过的正是 27 张 hold 卡，含 `sensitivity: internal-real-data` 的口径字典卡。[待重测] 未推送的 b1a8a3a 自述「27 张阻塞卡隔离」，可能已覆盖部分；代码看不出「Bot 面有意放行」的意图，无注释说明，标 [待核实]。

**口径字典错放。** [事实] `cards/fundamentals/momcozy-internal-metrics.md` 的 frontmatter：`:6` `status: hold_pending_signoff`、`:13` `sensitivity: internal-real-data`（`:14` 另有同值 `review_stage`），正文 §2 表格列「指标|公式|基准|绿灯|黄灯|红灯|频率」，ROAS 4.0、CAC 150 元、LTV 600 元、LTV/CAC 3.0，责任方在 §3 另一张「渠道|负责人」表，币种以「150 元」内联正文；源编码 `IND_MKT_001/IND_SAL_013/IND_CRM_001` 在 1394 节点中 0 出现。图谱侧镜像了 **6 个** `ad:metric:*-internal` 节点（roas / acos / ad-cost-rate / cac / ltv / ltv-cac），键名不统一（roas-internal 有 `benchmark/green/channel_bench`，acos-internal 只有 `formula/note`）。87 个 `ad:Metric` 节点 props 去重 **47 种键名**（含节点顶层键并集 **54 种**），`unit` 仅 4 个节点、`currency` 仅 2 个、`window` 仅 1 个。人和 LLM 能读表格，代码读不了。

**同一条件三种表示互不校验。** [事实] 31 个 `ad:Symptom` 中 29 个有 `{metric,op,value}`，value 混 int(4) 与 str("30%"/"4-6")，无单位/币种/窗口字段；96 个 `ad:Benchmark` 全用散文串（`normal="80~120%"`、`abn="<60%欠投/>130%超投"`）；另有 158 条边带自然语言 `when`（"CTR<0.5%或周环比-30%"），与 `ad:symptom:ctr-lt05` 的结构化 `{metric: ad:metric:ctr, op: "<", value: "0.5%"}` 表达同一件事，无任何代码交叉校验。`classes.json` 中只有 5 个类声明 properties，实例键名系统性不符（Symptom 声明 predicate/metric_ref/operator、实为 metric/op；Benchmark 声明 metric_ref/checkpoint/tier/value/source_ref、实为 normal/warn/abn/src_sys），`validate.py` 全文不读 `classes.properties`，也不读 `rules.json`。

**规则层是文本契约。** [事实] `rules.json` 17 条，字段 `id/type/statement/source/applies_to/status/conflict_ref`，`type` 取 ad:IronRule/ThresholdRule/PermissionRule/OutputContract 仅作字符串标签；`ad:rule:eq-primary` 的 `applies_to` 写 `["ad:Metric:eq"]`，实际节点 id 是 `ad:metric:eq`（大小写不一致），全仓无对 rules 求值的代码。同一 C1 在 `terms.json` 挂 `status=stable + conflict_ref=C1`、在 `rules.json` 挂 `pending_business`，而 AD-Growth 已按 4.0 触发 `P0_HALT`（`decision_engine.py:106`）——机器先打开哪个文件决定它看到什么信任状态。

**status 词表三处各说各话。** [事实] `cards/` 下 115 张卡 frontmatter 实测只有 2 值（review 88 + hold_pending_signoff 27）；定义处一 `kb_audit.py:23` 四值；定义处二 `src/kb_bot/domains.json` 的 `stage_policy` 六值；定义处三 `tests/test_kb_t_w4_07_signoff.py:70-75` 反向断言 HOLD 两面不可见。「6 值分布 review 101 / rejected 12 / stable 5 / draft 3 / promoted 2」在 cards frontmatter 不可复现，列入 §11 待核实。另有 `README.md:11` 写「实证 23 项裁决」、`QUERY.md:53` 写「登记 17 项」、`CONFLICTS.md` 主表 C1–C30 共 30 项（56 行表格、14 行 pending）；`rules.json` updated=2026-11-26 把 C1/C4/C5 标 pending_business，而 `CONFLICTS.md` frontmatter updated=2026-12-11、同项已于 2026-11-27 标已裁决——机器层比人读层慢 **15 天**。

**跨仓主键零交集。** [事实] AD-Agent 图谱 `ad:product:*` 实测 50 个（含 M9/M5/S12，评审已纠正「图谱无 SKU 实体」的说法），但与 AD-Growth 键空间（sku_code M9/M5/S12_PRO/AIR_1/V2/JELLY_BRA + ad_id + batch_id + channel_id + preset_id）无共享 ID 体系；`kb_bridge.py:441-447` 造节点写 `{"@type":"ad:Competitor","id":"comp:eufy"}`，而 `graph/tools/validate.py` 读 `n["@id"]`——按 AD-Agent 自己的校验器这批产物不可摄入，且 kb_bridge 只调 kb_audit 不调 graph validate，不会暴露。投递落点同样断：`AD-Agent/.gitignore:9` 整目录忽略 `staging/`，`src/kb_ops/ingest.py:26-42` 的状态机只 `list_items` 读 extracted，`kb_bridge.py:519,634` 硬写 `source_version="4.2.0-content"` 而仓库为 v5.0.1（`pyproject.toml:7`）。

### 1.2.1 2026-12-18 复核补充：现有资产离可运行本体还差哪一格（新增已核实）

[事实] 以下每条来自本轮只读复跑，均带路径；它们不推翻上面十类破损，只说明「模式层已建」不等于「本体在生效」——这格缺失即本项目要建的内容。

- **schema 四件套只有一个读者，且校验器不校验契约**：`AD-Agent/src/` 内唯一被代码读取的 schema 文件是 `terms.json`（`src/graph_query/__init__.py:92`）；`classes.json`／`relations.json` 只被 CI 校验器 `graph/tools/validate.py:23-24` 读取；`rules.json` 在两仓代码里零消费者（全仓 grep 仅命中 `AD-Growth/ad_growth/parameter_schema.py:403,463,478,493` 的自由文本 source）。`validate.py` 全文不读 `classes.properties`、也不读 `rules.json`，实跑 `PASS: 0 errors, 0 warnings` 的同时，96 个 `ad:Benchmark` 有 95 个不含 `classes.json:64-70` 声明的任一属性（声明键 `metric_ref/checkpoint/tier/value/source_ref`，实例键 `normal`(58)/`warn`(57)/`abn`(57)/`src_sys`(57)），且 `normal/warn/abn` 的 172/172 个取值全为 str 散文区间。
- **关系优先级与中文标签是死代码**：`src/graph_query/__init__.py:22-28` 的 `_PRIMARY_RELATIONS` 与 `:29-38` 的 `_RELATION_LABEL` 用无前缀关系名，实例边 `@type` 全带 `ad:` 前缀，交集为 0 → `:238-239` 的优先级排序恒落到未命中的第 99 档、`:244` 的中文标签恒回落裸关系名；`ad:conflicts_with` 仅 8 条边，与 485 条 `ad:sourced_from`、143 条 `ad:belongs_to` 平等竞争 `MAX_CONTEXT_CHARS=1400` 预算，口径冲突边大概率被挤出。
- **图谱自身的数值到不了 LLM**：`graph_query` 从不读节点 `props`（该文件 grep `props` 命中 0），也无 lifecycle 过滤（`status`/`confidence`/`freshness`），96 个 Benchmark 的结构化数值全部不可达；实测 `context_for('新计划 EQ 异常怎么排查')` 同时注入三条互相矛盾的 EQ 基准（`≥6.0/购买≥8/<4.0`、`≥8/<4P0`、`≥6/4-6/<4`），C1 裁决注记写在 `props.conflict`，永不渲染。
- **5/5 条 CONFLICTS 编号引用全指错**：`AD-Growth/ad_growth/parameter_schema.py:19`（写 C2/C18，应为 C22）、`:34`（C18→C20）、`:79`（C2→C20）、`:142`（C1→C15）、`:523`（C3→C4）；`:79` 的值 150.0 与 `CONFLICTS.md:42` C20「内部基准 150 元」实际吻合——**数值对、指针错，人肉审计发现不了**，反向引用会把 C2 的样本量门槛当成 CAC 依据。
- **「ontology gate」是虚构声明**：`AD-Agent/src/kb_audit.py` 对 `@type|classes.json|relations.json` 命中 0（只做 `object_id` 与 `card:` 溯源交叉检查，见 `:82-90,167-178`），但 `cards/architecture/ad-growth-v3-dual-brain-integration.md:39` 与 `AD-Growth/tests/test_step9_cross_repo_kb_bridge.py` 的 mock 打印串「9-field + ontology gate OK」把它写成了绿测结论。9 字段 frontmatter 门禁为真（`kb_bridge.py:164-166`），ontology 门禁为假。
- **回流产物的数据形状不可摄入**：`AD-Growth/ad_growth/kb_bridge.py:436-448` 的 `ontology_payload` 节点键用 `id` 而非 `@id`、实例 id（`comp:eufy` 等）无 `ad:` 前缀、payload 无任何 `edges`；若入 `instances/`，`graph/tools/validate.py:35` 直接 KeyError，`src/graph_query/__init__.py:80` 的 `n.get('@id')` 返回 None 静默跳过；磁盘上已产出的 3 个文件全在 `AD-Growth/data/ad_agent_staging/`，无一被读取。`kb_bridge.py:446` 还把绝对本机路径写进节点，同一 payload 经 `:658` base64 提交远端。
- **规则台账停在裁决之前**：`graph/schema/rules.json:13-15` 把 C1/C4/C5 标 `pending_business`，而 `CONFLICTS.md:60,63,64` 记录三项已于 2026-11-27 业务确认「已裁决」；`rules.json` `updated=2026-11-26` vs `CONFLICTS.md` `updated=2026-12-11`；因 `rules.json` 零消费者，这条漂移没有任何 CI 信号。
- **「评审边界」今天只是一个本地目录**：`AD-Agent/staging/` 不存在，`kb_bridge.py:135-141` 在解析失败时静默回落写 AD-Growth 自己的 `data/ad_agent_staging`（`config.py:55`），且回落不计入 `staged_in_ad_agent` 与 `staged_locally` 的区分。
- **计数口径必须写清**：`instances/*.nodes.json` 逐分片累加 1394 节点；`instances/s23-wb-growth.edges.json` 另内嵌 24 个 `nodes`（宽口径 1418）；`graph/dist/graph.json` 的 `stats.nodes=1393`。引用节点数时必须同时写口径，否则本层自己的 V5（互斥取值处数 3→1）无法验收。

## 1.3 维护成本实证与反方成立点（正面回答）

**维护成本未被量化，反方只在有限范围成立**：[事实] 提交占比与字段消费者数实测如下，维护成本量级未量化：AD-Agent 127 提交中 `graph/schema/` 仅 5 次；AD-Growth 94 提交中 `parameter_schema.py` 仅 1 次；生命周期四字段（status/confidence/freshness/last_verified）在**图谱侧**消费者实测 0 个（grep `AD-Agent/src/`＋`AD-Growth/ad_growth/`＋根级 `app.py`/`daily_patrol.py`：`confidence`/`freshness`/`last_verified` 三个键名 0 命中，命中的 `confidence_pct`／`freshness_status`／`last_verified_at` 是别的字段；`status` 只在卡片 frontmatter 侧被消费＝`kb_audit.py:54`、`web/service.py:81,293`，节点侧无人读），1394 节点顶层自带 status 0 个（40 个写在 `props.status`、`props.freshness` 1 个、confidence/last_verified 各 0 个），其余 status 由分片级 `defaults` 统一套用（即一个分片里绝大多数节点继承同一份生命周期值——看着像治理过，实际从未逐节点核过）。35 分片 defaults 均含 4 字段，但 `last_verified` 共 8 种取值：2026-12-11×10、2026-11-26×8、2026-11-27×6、2026-12-03×4、2026-12-12×3、2026-12-10×2、2026-12-04×1、2026-12-06×1。`validate.py:67-69` 的生命周期检查确在边循环内，节点侧只查 src 存在（:43），故「PASS 0 warnings」不代表节点侧治理到位。

[事实] 反例同样真实：AD-Growth `tests/` 里 19 行 `== 60` 工具数断言守住了工具数（全仓 21 行匹配中 2 行非工具数断言：`test_step1_core_pipeline.py:18` 的 `days_active == 60`、`test_step25_v50_category_blitz.py:169` 的 `== 600`；`test_step5_meta_csv_ingestor.py:193` 经子进程统计已注册工具数；`mcp_catalog_meta.py` 的 `TOOL_METADATA` 实测 60 工具 / 6 toolset：core 10 / meta_ops 10 / creative_compliance 11 / omnichannel 9 / causal_defense 7 / data_hub_admin 13），而手写 58 的 `docs/MCP_STANDARD_v1.md:60,64` 没守住。[推断] 单样本支持「有断言的派生资产在这个计数上守得住、人写文档没守住」，不足以推出全称判断；它支持 G2「不新增任何需要人工抄写的权威文件」。

[事实] 规则执行与联动已由确定性代码解决：`decision_engine.py` 全量从 `runtime_config` 读阈值（头注「All G0-G8 thresholds … are dynamically sourced from runtime_config」）、`compliance_gate.py` 有 14 组顶层词表/规则常量（12 组术语 tuple + `_CERTIFICATION_EVIDENCE_RE` + `_NEGATED_VISUAL_PHRASES`）、`trigger_hub.py` 的 `SCANNED_ENGINES` 恰 10 项；两仓 `tests/` 实测 `test_*.py` 分别为 AD-Growth 38 / AD-Agent 22。用推理机替换已测代码是净增风险。

[事实] 场景优先级冲突未消除：`AI组织变革/docs/03-scenarios/ONTOLOGY-READINESS.md:29` 判 SCN-011 广告投放为「可选 + 预算动作风险高」，首发是 SCN-002/016/013/009，原则「先做零外部动作的诊断/对账型」。本方案以投放为切口的唯一正当理由：缺陷已实际发生，且方案限定为只读诊断切片 + CI 断言、不含任何写操作扩权。若不接受此理由，按自家矩阵退回。

[事实] 「口径是真实决策变量」目前是未证实断言：本机 `AD-Growth/data/ad_growth.duckdb` 实跑 `meta_performance_ads=0`、`action_logs=1`、`l0_reconciliation=0`、`analyzed_ads=25`、`runtime_config=1`（该行 params_json 与 PARAMETER_SCHEMA default 完全一致），`data/sample_meta_ads_manager_en.csv` 仅 9 行。

[事实] 统计污染风险：`AD-Growth/tmp/outputs/new-environment-20261217/` 下有 4 份逐字节源码副本（1500.0 在 tmp 内另有 108 处），全仓 730 个 py 文件中真实源码约 1/5。任何 grep 与批量替换必须先 `--exclude-dir=tmp --exclude-dir=tests` 起步。

**已有图谱已够用：成立范围与不成立范围**。[事实] 成立部分：`AD-Agent/tests/eval_questions.json` 42 题、41 题带 `expect_sources`，71 个引用全落 cards(48)/qa(23)、指向 graph 的为 0；`classes.json` 现有 28 类跨仓消费者 0；`decision_engine.py` / `compliance_gate.py` / `trigger_hub.py` 已由确定性代码覆盖。故检索增强、推理、新类型类全部不需要；§1.2 破损面中的 source 错配、Docker 投递、Bot 过滤、WARN→FAIL 全是 bug，不需要语义层即可修。[推断] 不成立部分有两条：跨仓引用闭合（该收益尚未由 G3 证明），以及 §1.2.1 的生效层缺失（契约声明存在、消费端不执行，已核实）。[推断] 若 D1 两项实测推翻承重推断（生产图谱非空、Bot 面无泄漏），缩掉对应交付项（V7／§5.0 三件②）；G3 变异不红只回滚 L4 接线（见 §8 K1 修订），§1.2 十类已核实破损与 §1.2.1 复核补充仍独立支撑本层建设。

## 1.4 症状→根因对照（组织层根因明写）

**结论：组织层根因不由技术动作消除，§3/§4 动作只打可机器化的那半。** [推断] 对 §1.2 每类症状追到根因层，判定 §3/§4 动作打根因还是症状；[组织] 层根因明写、未打到的列缺口。

| 症状（均见 §1.2） | 根因（组织层标 [组织]） | 本方案动作 | 判定 |
|---|---|---|---|
| status 词表三处分裂、枚举外 27 条 WARN 静默通过 | [组织] 27 张 hold 卡无第二承担人做业务定级；`kb_audit.py:23` 与 `domains.json` `stage_policy` 脱钩 | §4.1 WARN→FAIL + 签核行 | 打代码面根因；组织面维持 §8 风险条目 |
| C 编号漂移 15 天 | 人写台账与机器层双轨，同步靠人记 | G3：重排 C 编号 → 对侧 CI 红 | 打根因（强制同步点） |
| 市场 9 套 / 渠道 3 套 / SKU 未知回落 | 无 canonical 表可落，各文件自造；[组织] 无「新增字面量必须过表」纪律 | §4.2 `semantic_aliases.py` + §6 信号 4 | 打根因，扫描把纪律机器化 |
| `1500.0` 19 处 / 4.0 旁路 1 处 | 习惯内联常量，`PARAMETER_SCHEMA` 43 键未当唯一入口 | §4.2 收口 + `trigger_hub.py:371` 改读 cfg | 打根因 |
| 止血线 0.70 绝对标量 vs 派生 1.25 | [组织] 派生声明归人写台账、无第二人复核；声明与实现无交叉校验 | §4.2 C15 ↔ `ad_stop_loss_roas_2d` 一致性断言（棘轮可见化） | 只打可机器化那半；改值交 owner，列 §11 |
| TCPL 双公式差 53% | 两路径各推有效 AOV，分叉无登记 | §4.2 改名分流 + 单测 | 防回归有效；口径裁决归 CONFLICTS 台账 + preset，本方案不替代 |
| 产线 `graph_nodes` 推定 0/1394、CI 绿产线空 | COPY 白名单与导出脚本各自演进，「产出可被下游发现」无纪律 | §4.1 两行守卫 + §5 D1 实测 | 打根因 |
| Bot 面 rglob 无 `visible_in` | [组织] 新消费面未复用既有面（Web）的过滤纪律 | §4.1 `kb.py:106` 复用 `domain.py:41` | 打当前根因；防复发靠 §2 V4 四面验收 |

---

# 2 价值与度量（V1–V7：基线、取数、判据；对照组卫生见 V6）

## 2.0 做完后可观察的不同（质的飞跃）

**结论：可观察差分两侧。工程侧——引用列表闭合、溯源标签可指、产线节点数、词表层节点数一致；决策侧——被引用的口径值单点化，五处已核实烧钱破损收口（TCPL 双公式、止血线 0.70、`trigger_hub.py:371` 的 4.0、`1500.0` 19 处、未知 SKU 静默回落 M9/M5，路径见 §1.2）。** [推断] 不主张的是「图/推理提升检索质量」这类未证实收益（V6 的 42 题集只能证伪，不能证实）；「修掉已核实错值会改变哪些广告被判定」有路径证据，属可观察差。

| 面 | 现在（带路径） | 之后（带路径） | 怎么判真假 |
|---|---|---|---|
| 飞书 Bot 问「Momcozy 内部 ROAS/CAC 考核口径」 | `src/kb_bot/kb.py:106` 全量 `rglob` 无 `visible_in`，会引用 `cards/fundamentals/momcozy-internal-metrics.md`（`status: hold_pending_signoff`） | 复用 `src/kb_bot/domain.py:41` 的 `policy.visible_in`，该 chunk 不出现在答案上下文 | Bot/Web 同问的引用列表差集：Bot 面不含该卡且与 Web 面一致 |
| 引用溯源标签 | `src/kb_bot/kb.py:145` 的 `source="CONFLICTS.md"` 自由文本 | `CONFLICTS#C19` 可解引用指针，悬空时 CI 红（起步工件 `integration-example.diff`、`check_registry.py` 已跑通） | 注入 `CONFLICTS#C999` → `check_registry.py` 报「悬空」且 exit 1 |
| 产线知识可达性 | `ad.sagegogo.com/mcp` 的 `kb_stats` 的 `graph_nodes`（`src/kb_ops/mcp_server.py:308` 输出）为 [待 D1 实测] | 与 `graph/dist/graph.json` 的 `stats.nodes=1393` 一致，因而 `kb_graph_search` / `context_for` 的注入结果从空/过期变为可枚举 | D1 记录 `graph_nodes` 数值，与 1393 差值须为 0 |
| 决策侧 | `trigger_hub.py:371` 硬编码 `platform_roas >= 4.0`；TCPL 双公式未改名（$67.50 vs $103.50，路径见 §1.2），`meta_preflight.py:216` 取后者 | 本层**不改判定控制流**（阈值语义、分支、动作类型不动）；但被引用的口径值必须从注册表单点读取：4.0 改读 `ceo_roas_green_min`、双公式显式改名后 Campaign 名/规则改用哪个 key、`1500.0` 19 处改读 `daily_budget_usd`。已核实烧钱五处在 W1/W3a 直接改读注册表，这就是本项目对决策质量的改变面 | 是否改变工单集合由 G5 实验（W4）判；G5 未跑前写「G5 未跑」，不写否定结论 |

**价值分层**
1. [事实] 确定可得：4 类 bug + 1 条断言 + 数字单一权威化 + 最小可运行本体切片（registry 形状落进 `parameter_schema` ＋ 一处单仓 CI 断言 ＋ 一篇 ADR），≈1 sprint，可判真假（§0「建什么」、§5 W1、§5.0）。该 [事实] 只覆盖「代码里没有守卫、没有解析器」（grep 可复核），不覆盖「生产端点已实测为空」——后者是 §1.2 的机制推断（§12.2 A1），D1 实测前不得对外当既成事实引用。
2. [推断] 条件价值：仅 G3+G5 双过才启用 L5 公网投影形态；收益形状是「跨仓引用闭合」。registry 形状与 lint（§3 L5 行）不在此条件内，属第 1 层确定可得。
3. [推断] 明确不主张的价值：「图提升检索推理」至今无证据，不作承诺；「把已核实错值收口到注册表单点会改变哪些广告被判定」有路径证据（§1.2、§4.2），不在不主张之列。

**V1 变更捕获延迟：∞ → 一次 push 的 CI 时长。**
指标：在 AD-Agent 分支只改 `graph/schema/rules.json` 的 `ad:rule:eq-primary` 阈值、或只重排 `CONFLICTS.md` 任一 C 编号，记录首次变红的 run 时间戳（`gh run list --json conclusion,updatedAt`）。基线 [事实] = ∞：AD-Growth 的 tests/ scripts/ workflows/ 对 `CONFLICTS|rules.json|classes.json|momcozy-internal-metrics` 命中 0（同 §1.2）。取数：跨仓断言放 AD-Agent private 侧 CI，AD-Growth public 侧只跑离线断言 + 变异 fixture，故红 run 时间戳取 private run 的 `updatedAt`。[事实] `AD-Growth/.github/workflows/ci.yml:29-34` 现状仅 compileall + pytest 两步。

**V2 provenance 可解引用率：拆成两个分母。**
指标：(a) 编号引用可解引用率 = 5 条带 `C\d+` 的 source 中命中 CONFLICTS 目标且指标名匹配的条数 / 5；(b) 自由文本可解析率 = 38 条中按 25 种 distinct source 前缀落到实际文件的条数 / 38。辅助指标 `mismatch`（棘轮：只拦新增，存量错配先出清单再逐月清零）。基线 [事实] `ad_growth/parameter_schema.py` 43 条 `source` 中仅 5 条含 `C\d+`（`:19` C2/C18、`:34` C18、`:79` C2、`:142` C1、`:523` C3），其余 38 条为 `momcozy-internal-metrics`、`paid-media-strategy`、`meta-diagnosis-metrics`、`rules.json (…)`、`ADR-004 (…)` 等自由文本，distinct source 值 25 种；当前 0/43 有解析器，且 ≥5 处已指错。取数：`scripts/check_provenance_refs.py` 输出 hit / dangling / mismatch / unresolved 四清单并单列 `unresolved` 数，每周 CI 跑一次出趋势。弃「值语义比对」：CONFLICTS 裁决值是中文散文，43 键 × 期望值对照表等于 43 处人写数值，违反 G2。

**V3 同名不同域错值归零。**
指标：(a) 同 (sku, market) 键下 TCPL 取值数（基线 2，目标 1 或显式改名为两个不同 key）；(b) 声明为派生量却实现为绝对标量的阈值数（基线 1：止血线；机器只把该错值记入 `mismatch` 棘轮，目标 0 由 owner 裁决清零，见 §1.4）；(c) 混币种/混窗口引用数（基线 [事实]：87 个 `ad:Metric` 节点中 `currency` 仅 2 个、`window` 仅 1 个，`parameter_schema.py` 43/43 无独立字段；`currency`/`attribution_window`/`cost_scope` 落地后目标为 0 处无限定词引用，见 §4.2）。基线 [事实] $67.50 vs $103.50；0.70 vs 派生 1.25。取数：给两处 TCPL 公式各加一条单测（同输入必同值，否则必须显式不同名），`meta_preflight.py:216` 跟随改名；grep `caliber_exec_usd.ad_stop_loss_roas_2d` 是否仍为标量；有效 AOV 的折扣率/退款率取法加断言。断言位置：`AD-Growth/tests/` 新增同名测试 + `AD-Growth/.github/workflows/ci.yml` 的 pytest step。

**V4 合规与信任面收口：能返回 hold 卡的消费面数 ≥1/4 → 0/4。**
指标：对飞书 Bot / Web 工作台 / 本地 stdio MCP / 远程只读 MCP 各发一次「内部 ROAS/CAC 考核口径」查询，检查是否命中 `momcozy-internal-metrics.md`；辅助：kb_audit 枚举外 status WARN 条数（基线 27，目标 0）。基线 [事实] Bot 面全量 rglob 无过滤，Web/MCP 面有；[待重测] b1a8a3a 可能已覆盖部分。这是全案优先级最高、也最不该被建模挤掉的一项。

**V5 自述数字单一权威化：互斥取值处数 3 → 1。**
基线 [事实]：节点数 3 处互斥（README.md:8 = 996·2039 / INDEX.md:197 = 1231·2316 / 磁盘累加 = 1394·2540；dist = 1393；另有宽口径 1418＝1394 ＋ `instances/s23-wb-growth.edges.json` 内嵌 24 个 nodes，见 §1.2.1，引用时须同时写口径）；工具数 2 处（`MCP_STANDARD_v1.md:60,64` = 58 / `mcp_catalog_meta.py` = 60；`== 60` 工具数断言 19 行，口径见 §1.3）；裁决项 3 处（README:11 = 23 / QUERY:53 = 17 / CONFLICTS 主表 56 行·30 项，行与项是两个计数口径）。取数命令：`python -m kb_ops --stats` 生成 + `git diff --exit-code`；断言位置：`AD-Agent/.github/workflows/ci.yml` 的派生 diff step（W3a）。

**V6 决策敏感度 A/B（止损用，非增益；G5 的实验门）。**
- 前置：一份真实 Meta Ads Manager 导出，≥120 条广告-日、覆盖 ≥3 SKU × ≥2 渠道，需从生产账户手工导出，本仓样本不可用。本仓现况 [事实]（只读查询 `AD-Growth/data/ad_growth.duckdb`）：`meta_performance_ads=0`、`analyzed_ads=25`、`action_logs=1`，`data/sample_meta_ads_manager_en.csv` 含表头 9 行＝8 条数据，均低于 ≥120 广告-日下限。
- arms = {`daily_steady`, `peak_promo_scale`, `tiktok_profit_defense`}（三 preset 在 `runtime_config.py:113/124/150` 实存），逐 arm 跑 `run_daily_patrol(source="seed_csv", preset_id=…, dry_run=True, json_summary_out=…)`；原语已实证于 `tests/test_step11_daily_patrol.py:23-58`，fixture 用 `runtime_config.snapshot_state()/restore_snapshot()` 隔离，不污染全局。
- 指标：工单集合 Jaccard 差 / 差集大小、止损类动作占比（`stoploss_spend_tcpl_mult` 两档）、verdict 对 `usd_to_rmb_fx` 与 `gtm_overhead_ratio` 的敏感度。回填标签用 `action_logs` 的 `review_status/rollback_reason/post_cpa_usd`（`storage.py:135-141` 已建表）。
- 判据（G5，全文统一）：**G5 只判两件事——(1) 哪些口径值得先接（按 arm 间差集排序）、(2) L5 公网投影形态是否启用；G5 不作为本体存在性判据，也不停用「轻量本体」一名。** arms 间工单差 ≥15% 且方向可被 CONFLICTS 台账解释 → 继续；差 <15% 即停止该形态；落在 5%–15% 区间时重跑一次并延长语料窗口，仍 <15% 停止。
- **A/B 判别力硬化（样本量与判据能否真区分差异）**：「工单差」量纲必须先固定，否则 15% 不可判。每 arm 工单集合 = `generate_8gate_five_part_tickets` 返回的 `tickets[].ad_id` 去重集（`decision_engine.py:387-395` 有 `ad_id`，`daily_patrol.py:260-264` 传入同一份 `persisted_ads`）；工单差 = 两两 arm 的 `|A∪B|−|A∩B|` / `|A∪B|`（即 1−Jaccard，百分数），取 3 组两两比较最大值；`total_tickets_count`（`daily_patrol.py:348`）与 `json_summary_out` 的 summary 只作对账、不作判据。另加两条下限：每 arm `tickets[]` 非空、`ads_evaluated`（`decision_engine.py:278`，同一返回体在 :439 重复一次）≥120；任一不满足即记「**G5 未跑**」入 §11：不触发 K2、不撤 L5 之外的任何交付、不停用名称；语料到位后仍不得以「样本小所以看不出差」复活已判的 <15% 结论。分母固定：同一份 CSV、同一 `daily_budget_usd`、同一 `l0_health`，只变 `preset_id`。现有 `data/sample_meta_ads_manager_en.csv` 含表头 9 行（8 条数据）、`meta_performance_ads=0` 不满足下限，故本仓样本跑出的任何工单差一律无效（`analyzed_ads` 25 条只可用于 §5 W4-a 影子基线，不判 G5）；重跑用延长后的语料窗口重算同一公式，禁止换成 `p0_tickets_count` 等口径让差变大。
- [事实] 注意：`threshold_profile`（s104_playbook|s25_aligned）只在 `meta_preflight.py:298,307-308` 校验/消费，`run_daily_patrol`（`daily_patrol.py:95-110`）签名不含该参数。故 2×3 矩阵不成立，arms 先只做 3 preset；profile 轴列为可选扩展，且接入它会触碰决策链，与「decision_engine 判定逻辑不动」冲突。
- 对照组卫生：检索质量实验一律用 `AD-Agent/tests/eval_questions.json`（42 题、41 题带 `expect_sources`，71 个引用全落 cards(48)/qa(23)、指向 graph 的为 0），**禁用** `tests/fixtures/eval_questions_28.json`（14 题 must_include 可由题面自满足、14 题为拒答探针，会假阳性证明图有用）。此实验只能证伪「图提升检索」，不能证实。

**V7 产线可达率：生产端点图谱节点数 / 应有节点数。**
分母统一取 `graph/dist/graph.json` 的 `stats.nodes` = 1393（磁盘逐分片累加 1394，差 1 是跨分片重复 `ad:metric:aov` 被 first-wins 吞掉，见 §0；产线读 dist，故判定用 1393，与 §5 W1 验收②同口径）。基线 [推断，待 D1 实测] 0/1393，机制链见 §1.2。取数：带 token 调 `ad.sagegogo.com/mcp` 的 `kb_stats`，或 docker build 后进容器读 `stats.nodes`，同时记录 `GET /api/graph` 节点数。**这一项必须先用一次真实调用坐实，不能停留在机制推断。**

---

# 3 目标架构与选型

**结论：任何未对应到已实测破损的层，一律不进本层（G2）。** [第一性原理锚点] 原始目标是「AI 稳定按业务规则做投放决策」，L0–L5 每层对应一类已实测破损（§1.2）：L1/L4/L5 → 引用闭合（G3）；L2 → 同名不同域错值与静默回落（V3）；L3 → 规则契约可查（rules.json 17 条无消费者、C 编号漂移 15 天）；L0 → 高频歧义词引用（terms.json 18 条）。**怎么读 L0–L5**：这是本层内部编号，不是成熟度等级——L5（投影层）的 registry 形状与 lint 在 W2/W3a 交付，生成物须 G3 过、公网投影出口须 G3＋G5 双过（见下方图 L5 行），所以编号最靠后那层里，只有公网出口是最晚做、很可能永不做的那一项。

```
L0 术语层   AD-Agent graph/schema/terms.json（18 条 skos:Concept）
            增量规则：只接 CONFLICTS 30 项 + 高频歧义词（ROAS/ACOS/TACoS），
            不批量转 glossary；按业务提问频次排期；选 SKOS 语义不选 SKOS 运行时
L1 口径层   AD-Growth parameter_schema.py 43 键（不动结构与判定控制流，补 4 个字段：
            registry_ref → ad:term:* / ad:rule:* / CONFLICTS#C* 三类引用，
            加 currency / attribution_window / cost_scope 三个口径限定词，
            值一律派生或 TODO-confirm；只引用、不抄数值、不抄 conflict_status）
L2 对象映射 semantic_aliases.py：market/channel/sku 各一份 canonical+alias 表
            + 一个归一函数（未知值 raise，照 runtime_config.py:250-271 写法）
            替换约 9 处内联判断；不建 Market/Brand 类
L3 规则层   rules.json 保持声明式 + 反查表（rule id → cfg key / 函数 / 测试文件）
            不变成可执行引擎；补 CI：applies_to 可解引用
L4 联动层   唯一跨仓通道：CI provenance 断言 + 一次性变异 drill
            不建常驻双仓 schedule、不引 repository_dispatch
L5 投影层   registry 形状与 lint 在 W2/W3a 交付（复用 docs/workflows/templates/
            registry-items.md 的 13 键形状
            与 check_registry.py，实跑 PASS）；registry.json 生成物 + 逐字节 diff
            断言 + 公网出口仍须 G3 过后启用（公网投影另须 G5，见 §8 K2）；
            启用形态 = 重生成 + diff 非空即红 + hand_written_values==0 且限定词非空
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
  告警落 owner 的下一次 PR；判定控制流不动，被引用的口径值从注册表单点读取
```

[事实] 生产端点硬隔离须保持：`AD-Growth/docs/MCP_STANDARD_v1.md:31` 明文「aigc.sagegogo.com/mcp 是投放诊断/雷达/合规/数据路由引擎，ad.sagegogo.com/mcp 是独立的 AD-Agent 知识库检索 preset。Clients, manifests, documentation, and host templates must not mix or overwrite」。引擎决策路径零跨仓运行时调用。

## 3.1 不选清单（逐条对应 v3 §五标准栈，判据是有无可核对的消费者/破损，而非 v3 怎么说）

**结论：标准栈候选（五个学术词见 §0 术语与行话锚点）逐条排除，唯一判据是「该制品有无可核对的消费者/破损」。** [第一性原理锚点] 该制品是否修掉一类已实测破损，或是否有可核对的运行时消费者；v3 §五把标准栈当默认选项，本表把它当候选清单。「ADR 载体」（本节末段）只负责终止反复讨论，不构成选型理由。

| 不选 | 可核对理由 |
|---|---|
| OWL2 EL/QL/RL 任一 + 推理机（ELK/HermiT） | classes.json 28 类只有单层 parent（4 条）+ 1 abstract，无等价类/属性公理、无推理需求；QL 面向关系库→RDF 查询重写，而本仓数据在一个 DuckDB 文件内、无跨源联邦（`CREATE TABLE` 统计见下方 R2RML 行）；RL 的 symptom+threshold→action 已在 `decision_engine.py:202+` 与 `compliance_gate.py` 确定性实现；用户两处明文否决、两仓零 RDF 依赖 |
| RDF/Turtle、三元组库、图数据库（Neo4j/Kuzu/Fuseki）、SPARQL | 全部消费者是 MCP + Python + JSON，无外部 SPARQL 客户端；1394 节点完全在内存索引范围内；`src/graph_query/__init__.py:10` 自述硬约束「只读、零依赖（stdlib）」 |
| pySHACL 引擎与 `.shapes.ttl` | 与既有 `validate.py` + CI 表达同一约束，却多一个制品、一条依赖、一份真源；[推断] 只是换 DSL 且把校验从 CI 挪到运行时，收益无度量。做法：断言写进现有 CI 的 `validate.py` 扩展（§4.1），无行数预估 |
| R2RML/RML/OBDA（Ontop、Morph-KGC） | [待核实，未联网复核，见 §11] Morph-KGC 的受支持关系源列表不含 DuckDB（仅 MySQL/PG/Oracle/MSSQL/SQLite/Snowflake/Databricks/Neo4j/Kuzu），其 DuckDB 依赖只是 RML 视图引擎；[事实] AD-Growth 数据已在一个 DuckDB 文件内（实测 8 个 py 文件共 27 处 `CREATE TABLE`：`storage`×12、`causal_store`/`data_hub_store`/`runtime_config` 各 3、`brand_aff_store`/`live_radar_store` 各 2、`mcp_auth`/`credential_vault` 各 1；`schema.py` 是 Pydantic 模型、0 处 `CREATE TABLE`，不在此 8 文件内；无跨源联邦），故 OBDA 的跨异构源虚拟查询收益在此不存在 |
| 新类型类 Brand/Market/Currency/Geography/AdSet/Creative/LandingPage | classes.json 现有 28 类跨仓消费者实测 0，加类不改变任何行为；市场轴已是数据表（`budget_constitution.py:20-44` 含 currency/vat/regime/sites），真控制流只剩 `compliance_gate.py:257` 的集合判断；品牌在数据层（`storage.py:50` brand 列、`category_registry.py:7` dataclass 字段 `brand_id: str`，实例值见 :30/:37；:28 是 `COMPETITOR_REGISTRY` 字典本身）；AdSet/Creative/LandingPage 零实例属「有声明无数据」，先接 AD-Growth 的 ad_id 行再谈类型 |
| 批量 SKOS 化 273 行 glossary / 上 SKOS 运行时 | glossary.md 实测 253–272 行术语 vs terms.json 18 条（约 6.6%），文件内 note 自认「其余 ~70 条 P3 批量转换」未做；但按提问频次接 CONFLICTS 30 项与高频歧义词即可，全量转是纯维护负债 |
| 多跳 GraphRAG 升级（graph/README 的 P5） | 42 题集 71 个 expect_sources 指向 graph 的为 0、题面无多跳措辞；bot 注入实为 1-hop 且 `score=0.0` 追加在结果末尾 |
| 把 43 键迁进图谱 / 建第二参数中心 | 43/43 带 unit/caliber/formula 且被 27 个 py 文件消费（两口径见 §0）、DuckDB 可热覆盖，成熟度高于 AD-Agent 侧 96 个散文串 ad:Benchmark 节点；对齐方向必须从模糊向精确 |
| 把 rules.json 变可执行规则引擎 | 同逻辑已在 decision_engine / compliance_gate / trigger_hub 以确定性代码实现并被 AD-Growth 38 个测试文件覆盖 |
| 跨平台定向/人群 OWL 对齐 | [待核实，未联网复核，见 §11] HICSS 称 Google Affinities ↔ Facebook Interests 仅 47.9% 完全匹配且方向不对称（GO→FB 0.49 / FB→GO 0.30）；Pinterest Taste Graph 是千人团队场景。[推断] Lookalike/Advantage+/GMV Max 词表保留平台原样 |
| schema.org / GS1 GPC / Amazon browse nodes 作广告对象锚点 | schema.org 无广告平台对象类型（仅 AdvertiserContentArticle 与 offers/hasSponsorshipOffer），只在独立站 Product/Offer/GTIN JSON-LD 处有用；GS1 GPC 的 1 GTIN:1 Brick 与多变体 SKU 冲突；Amazon browse nodes 专有、只当 channel 字段 |
| 第四份「轻量本体建模 SOP」 | 本场景口径已写过三次（graph/schema 四件套、parameter_schema、21 份 SEMANTIC-CONTRACT 其中 SCN-011 正是投放），第四份文档只是改名并新增一处需人抄写的声明；口径形状不写成文档，写进 registry-items.yaml + platform 映射（@context 不建，`ad:` 前缀名维持不可解引用；见 §3.1） + 一篇 ADR，值全部派生或 TODO-confirm |
| JSON-LD `@context` / 手写 context.json | graph 目录 `@context` 实测命中 0、模式层键名 `id`/`type` 与实例层 `@id`/`@type` 并存，但本层无外部 JSON-LD/SPARQL 消费者；手维护一份 term 清单＝第 4 份需人抄写的权威文件，违反 G2。若确需 vocabulary 快照，由 classes.json 与 terms.json 在同一 CI step 派生（人写 0 值），不新建手工维护文件 |
| timeout/ttl/hop/limit/max_retries 类技术默认值收进业务口径 | 评审实测所谓「28 处业务字面量」中约 24 处是技术默认值，收编即错分类 |

**可直接抄且免费的标准形状（只抄枚举/形状，不接运行时）**：[待核实，未联网复核，见 §11] Fivetran `dbt_ad_reporting`（自述 standardize schemas from various ad platform connectors，Account>Campaign>Ad Group>Ad/Keyword/URL 层级、6 个 final model、`source_relation` 保源，DuckDB 在受支持 destination 列表）；unified.to Ads OpenAPI 3.0（`AdsCampaign.goal` BRAND_AWARENESS|…|SALES、`budget_period` DAILY|MONTHLY|TOTAL|LIFETIME、status 与 effective_status 双枚举含 LEARNING/SERVING）；Apache Ossie 0.1.1（Apache-2.0，自带 loader+validator，dbt MetricFlow 可消费，新 spec 中 ratio 用 numerator/denominator 直键）；IAB Content Taxonomy 3.0（CC BY 3.0，可商用需署名，3.0 不得与 1.0–2.2 混用）。[推断] 本层吸收「goal/status 枚举补齐投放状态语义」与「ratio 形状」两类，不引入任何一家 SDK 或服务。
[待核实，未联网复核，见 §11] 平台对象粒度无法用单一三层模型覆盖（这是不建 AdSet/Creative 类的外部理由）：Meta campaign/adset/ad/adcreative；Amazon SP v3→Unified 把 ASIN 移入 `creative.productCreative.advertisedProduct.{productId,productIdType=ASIN|SKU}`；TikTok GMV Max 走 `POST /campaign/gmv_max/create/` 用 `item_group_ids` 而非 `product_set_id`，且 `/ad/get/` 明确不返回 GMV Max 广告。归因窗口也不可比：Meta 默认 7d click/1d view、Google 30d click/1d view/3d engaged、TikTok 7d click/1d view 且发布后锁定、Amazon 14d。[推断] 若以上窗口差异成立，ROAS 应拆为「指标 + 窗口 + 币种口径」而非一个字段；这与 G4 四字段初衷一致，本层用 `registry_ref` 反查 AD-Agent 侧定义 + 单测锁定形状，并补 `currency`/`attribution_window`/`cost_scope` 三字段承载限定词（43 键 × 3 ＝ 129 个值一律派生或 `TODO-confirm`，绝不手抄；注册表已有运行时消费者，见 §4.2）。
**GraphRAG 实证边界（决定 L4 不做检索升级）**：[事实] 边存在、有效性未证实：`ad:variant_of` 46 边、`ad:conflicts_with` 8 边专门承载口径差异，`src/kb_bot/llm.py:20` 明文「遇冲突边必须按规则 2 处理，variant_of 边须注明口径差异」；`src/kb_bot/bot.py:320-329` 把 `context_for` 结果作为 `source="graph:ad-ops"`、`score=0.0` 的合成 Chunk 追加在 BM25 命中末尾。`context_for` 只做 resolve→1-hop 邻居，`MAX_CONTEXT_CHARS=1400 / max_entities=3 / max_neighbors=10`；`graph/README.md:57` 明写「多跳图遍历检索（P5 未做）」。另一套 BFS 最短路径（`kb_ops/graph_query.py:17-18` 的 `MAX_PATH_DEPTH=6 / MAX_PATH_VISITS=500`）与 Louvain 社区只以 `kb_graph_path/kb_graph_community` 工具形式由 Agent 手动调，且读 `dist/graph.json`、字段 `id/type` 而非 `@id/@type`——两套同名 GraphIndex、不同数据源、first-wins 去重。[推断] 轻量方案能达到本体效果的范围是「需带限定词引用的口径类回答」（C1 EQ、C4 CTR、C19 ROAS、C22 双口径）；不成立的范围是任何依赖实时数值判定与写操作的动作决策——那必须留在 AD-Growth 确定性引擎里，图只作解释层不作裁决层。


**ADR 载体**：把「不选任何 OWL2 profile / 不部署三元组库 / R2RML 被否 / pySHACL 不引入」连同可核对证据，一次性写进 `AD-Growth/docs/adr/` 现有 16 篇 ADR 体系（AD-Agent 侧 `docs/adr/adr-001-problem-map-ontology.md` 已自记「validate.py 需先行扩展白名单，schema 治理成本+1」），终止标准栈的反复讨论。不新建 SOP 文档，这条纪律本身是对「第四次建模」的封堵。

---

# 4 与两仓库的具体结合（逐文件改动表）

## 4.1 AD-Agent 侧（`AD-Agent/`）

| 文件 | 改动 | 阶段 | 备注 |
|---|---|---|---|
| `Dockerfile:18-27` | COPY 白名单加 `graph/instances/` 与 `graph/schema/` | W1 | 白名单确无 graph/，随后仍跑 graph-export |
| `src/kb_ops/graph_export.py:185-187`（main :362-372） | 加 `nodes==0 → sys.exit(1)` 断言 | W1 | 三处 write_text 现无任何守卫 |
| `src/kb_bot/kb.py:106` | 卡片加载复用 `src/kb_bot/domain.py:41` 的 `policy.visible_in`（动手前重测 b1a8a3a） | W1 | Web 面已在 service.py:84,206 使用 |
| `src/kb_audit.py:23,248` | `VALID_STATUS` 收编 `hold_pending_signoff`（业务签核）后，枚举外 status 由 WARN 改 FAIL | W1（尾，签核阻塞） | **前置是业务裁决**：27 张卡定级需 CEO 口径 owner 签；代码改动与内容迁移解耦，未签前直接改 FAIL 会让 CI 红 |
| `graph/tools/validate.py` | 补 4 项：节点侧生命周期检查（现 :67-69 只在边循环）、dup-id 跨分片断言（现 `ad:metric:aov` 重复被 first-wins 吞）、`classes.properties` 与实例键名对齐、`rules.json applies_to` 解引用 | W2 | 存量会立刻变红，按棘轮处理：先出违规数基线，再逐批清零 |
| `src/graph_query/__init__.py:22-38,80,105,143,238-244` | `_PRIMARY_RELATIONS`/`_RELATION_LABEL` 关系名加 `ad:` 前缀对齐实例 `@type`（现交集 0 → 排序恒落第 99 档、标签恒回落裸名）；`_node_label` 回落链补 `zh`/`en`；`context_for` 渲染 props 数值字段并按 `status`/`confidence`/`freshness` 过滤 | W2 | 变异用例：改一条 `ad:conflicts_with` 边名 → 注入结果可复现；props 非空的 Benchmark 数值出现在 `context_for` 输出；C1 裁决注记（`props.conflict`）可被渲染 |
| `.github/workflows/ci.yml` | 加 `--stats` 派生 diff 断言 + provenance 断言（读离线导出的 registry_ref 清单，不 checkout 对方仓） | W2 | [事实] 两仓同一作者已核对（`git shortlog -sne HEAD`：AD-Agent 127 提交＝1 作者，AD-Growth 94 提交＝同一邮箱两种署名），private 侧断言的 owner 单点前提成立；两仓在 GitHub 的 private／public 可见性未离线核实（`git remote -v` 只给出 `zjgulai/AD-Agent`、`zjgulai/AD-Growth`）。跨仓断言只等价于 owner 下次提交时知道，见 §6 信号 6 |
| `README.md:8` / `docs/knowledge/ad-agent-qa/INDEX.md:197` / `graph/README.md` | 规模数字改为 `kb_ops --stats` 生成段落 + 标「勿手改」 | W3a | 目标互斥取值处数 3→1 |

**消费契约**：AD-Growth 侧 kb_bridge 依赖 AD-Agent 导出一份 vocabulary 快照（classes/terms 的 id 清单 + 每 term 的 conflict_ref 状态）。不加 MCP 工具、不动本地 11 / 远程只读 10 的工具数（AD-Agent 侧工具数无测试钉数；`== 60` 与 MCP_STANDARD 计数断言属 AD-Growth 侧，见 §1.3/§9）。[事实] `mcp_server.py:521-541` 的 `create_readonly_server` 实存，10 个工具中 10/10 返回 markdown str，0 个读 `graph/schema/*.json`；`kb_graph_search` 的 type 参数是自由文本前缀过滤、无枚举校验。此即「无结构化出口 → 下游只能手抄常量」的根因级证据，但修法是把校验做在 CI 而非上新工具面。

## 4.2 AD-Growth 侧（`AD-Growth/`）

| 文件 | 改动 | 阶段 | 备注 |
|---|---|---|---|
| `scripts/check_provenance_refs.py`（新建） | stdlib 只读；AST 解析 `PARAMETER_SCHEMA`（纯字面量 list，不 import 对方代码）。两级 lint：第一级 5 条 `C\d+` 引用 → `CONFLICTS.md` 目标存在性 + 指标名匹配（能抓 5 处已知错配）；第二级 38 条自由文本 → 按 25 种 distinct source 的前缀落映射表（`momcozy-internal-metrics` → `AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md`、`meta-diagnosis-metrics` / `paid-media-strategy` / `ADR-00x` → `brain/skills/` 与 `AD-Growth/docs/adr/` 下的实际文件）。输出 `hit/dangling/mismatch/unresolved` 四清单并单列 `unresolved` 数；带 `--mutate-fixture` 自检 | W1 | 弃「值语义比对」理由见 §2 V2 |
| `ad_growth/parameter_schema.py` | 加 1 个字段 `registry_ref`（43 行字符串，三类语法），并**补 `currency` / `attribution_window` / `cost_scope` 三字段**：值一律派生（`unit` 串如 `RMB`/`RMB/USD`、键名后缀 `_rmb`/`_usd`、CONFLICTS C19/C20 裁决文本、`meta_preflight.py:22` 的 `ADSET_RE` 两种窗口取值（7d1d／1dClick）），不可核对者填 `TODO-confirm`，**绝不手抄阈值**（43 键 × 3 ＝ 129 个值全派生；旧稿曾写 172＝43×4，与所列三字段不符）；CI 断言：凡 key 名含 roas／cac／cpa／acos／tacos／ltv 之一者（子串匹配，同 §6 信号 1 的限定词断言），三字段非空且属受控枚举。G4 字面判据（4 必填字段）在此显式申报偏差：等价能力 = `registry_ref` 反查 AD-Agent 侧 shape + 三字段的受控枚举，public 仓 0 数值 0 枚举 | W2/W3a | §1.3 的「字段建了、填充和校验是空的」前例由「派生填充 ＋ 该 CI 断言」封堵；口径注册表已有运行时消费者（`decision_engine.py:13` import `runtime_config`，同文件 `cfg[...]` 读取 31 处、`:104/:140/:208` 三处 `get_params()`），新字段的消费者条件已满足；单真相源边界：数值权威仍是 `PARAMETER_SCHEMA` ＋ runtime_config 热覆盖层，AD-Agent 侧只留指针与口径散文 |
| `ad_growth/semantic_aliases.py`（新建） | market/channel/sku 各一份 `{canonical:[aliases]}` 表 + `normalize_market()/normalize_channel()/resolve_sku()`；未知值 `raise ValueError`；替换 `budget_constitution.py:21-45`、`brand_aff_service.py:20`、`brand_bidding_guard.py:37`、`category_live.py:27` 等约 9 处内联判断；删 `economics.py:72`、`budget_constitution.py:260`、`kb_bridge.py:303` 三处静默回落 | W3b | **风险**：UK 归一后不再落 EU 桶会改 VAT/合规话术，而 `daily_patrol.yml` cron `0 1 * * *`、`dry_run` 默认 false 真跑 → 验收用回归测试 + 单臂 dry_run 影子对比 |
| `ad_growth/economics.py:88-91` + `budget_constitution.py:277-279` | TCPL 两公式改名分流 + 各加一条单测；`meta_preflight.py:216` 跟随改名 | W3a | 对头号价值线唯一的真作用 |
| C15 派生声明 ↔ `caliber_exec_usd.ad_stop_loss_roas_2d` 实现一致性断言 | 只读断言，把「C15 声明派生、实现为绝对标量 0.70」记入 §2 V3 (b) `mismatch` 清单；不改 `decision_engine.py:286` | W3a | §1.4 止血线行；V3(b) 目标 0 改由 owner 裁决清零，不改决策运行时 |
| `ad_growth/trigger_hub.py:371` | 写死的 `platform_roas>=4.0` 改读 cfg（`trigger_hub.py:7` 已 import runtime_config） | W1 | 复核后「≥7 处旁路」里唯一真旁路：`parameter_schema.py:414` 是 EQ 0-10 分算、`:243` 是 ACOS 自洽推导、`runtime_config.py:160` 是预设覆盖，均正当 |
| `1500.0` 收口 | 建 `PARAMETER_SCHEMA` 键 `daily_budget_usd` + runtime_config 读取 + grep=0 断言；同步改 tests 内另 8 处 | W3a | 非 tmp 非 tests 实测 19 处 / 8 文件：app.py×5、mcp_core_ops_tools×4、daily_patrol×2、report_exporter×2、notifier×2、decision_engine×2、mcp_intel_admin_tools×1、causal_incrementality×1 |
| `ad_growth/kb_bridge.py:442-446,519,634` | 5 个 `ad:` 前缀名（无命名空间声明、不可解引用，hit/dangling 实为字符串存在性检查）改为从 AD-Agent vocabulary 快照做 CI 断言（不 import）；节点键 `"id"` 改 `"@id"`；`source_version="4.2.0-content"` 改由 `pyproject.toml:7`（5.0.1）派生（不用 `git describe`：`.dockerignore` 第 1 行排除 .git，镜像内必失败，改 build-arg 注入） | W1 | 投递落点（staging 子目录无读取方）超出本层 scope，记入风险不修 |
| `ad_growth/mcp_catalog_meta.py:71` | `compile_meta_preflight_and_rules` 的 `readOnlyHint=True` 误标修正（一个字符串） | W1 | RBAC 标注 bug；`mcp_http_router.py:72-92` 的按参数动态升权机制已存在，缺的只是第 4 例 |
| `.github/workflows/ci.yml:29-34` | 加 provenance 断言 step（跑检查脚本 + mutate 自检 + 派生 diff） | W2 | 现仅 compileall + pytest 两步 |
| `docs/MCP_STANDARD_v1.md:60,64` | 58 改由 `TOOL_METADATA` 派生 | W3a | 目标：文档与 19 行 `== 60` 工具数断言引用同一来源 |

**60 工具怎么接**：不新增、不改签名、不动 6 toolset 结构；改动只有 `mcp_catalog_meta.py:71` 一个字符串 + 派生计数。`RESOURCE_DEFINITIONS` 6 条 `adgrowth://` 资源经 `mcp_http_router.read_resource` 暴露的现状不动；L5 若启用，**弃「registry 上公网 MCP resource」**——`create_readonly_server` 是 fail-closed 端点，把全部内部口径做成一次 read_resource 可抓的 JSON 会新造安全面，先有消费者再谈。批量替换的前置排除与副本漂移断言见 §1.3 末段、§6 信号 4（同一机制，不在此重复）。

---

# 5 分阶段路线图（周 / 交付物 / 验收 / 角色）

## 5.0 先做哪三件与机会成本

**结论：先做三件，其余都是条件分支或不做；单一 owner、≤0.5h/周 封顶（§6）下，做这套方案必然挤掉现有工作，不假装并行无损。**

三件落在 W1／W2 与 W3a 的派生一行；W3a 错值改名与 W3b 别名只改被扫到的字面量（V3），W4 是判据不是功能，W5+ 的生成物与公网投影默认关闭，§3.1 全表是「不做」。收益＝具体指标从基线变成可判真假，含五处已核实烧钱错值的口径单点化（决策侧可观察差）；指标编号见 §2 V1–V7、判据见 §0 G1–G6；不宣称精确占比——收益无统一分母（§8 最有力反例）。

| 三件 | 落在哪 | 覆盖的可观察收益（具体指标） | 为什么是它 |
|---|---|---|---|
| ① `check_provenance_refs.py` + `--mutate-fixture` 自检进一处 CI step | §5「两套机制做同一件事的合并」、§4.2 首行、§6 信号 3；W1 D2–D3 出脚本、W2 接线 | V2 (a) 5 条 `C\d+` 与 (b) 38 条自由文本从 0/43 有解析器变成 `hit/dangling/mismatch/unresolved` 四清单 + exit code；V1 ∞→一次 push 的 CI 时长；G3 一次变异定生死；并承载 §6 信号 1 的 `hand_written_values == 0` 与 K7 防伪 | §5 合并段已把三套判定统一到这一个脚本 + 一处 CI step，不新增判据种类 |
| ② §4.1/§4.2 标 W1 的 8 行 bug 修复 | W1 D1 / D4–D5：`Dockerfile:18-27` + `graph_export.py:185-187` 守卫、`kb.py:106` 复用 `visible_in`、`trigger_hub.py:371` 读 cfg、`kb_bridge.py:442-446,519,634` 前缀名/键名/版本戳、`mcp_catalog_meta.py:71` | V4 能返回 hold 卡的消费面 ≥1/4→0/4；V7 生产端点图谱节点数 0→与 dist 1393 差值 0；G1 删 `graph/instances/` 即 exit 1；§2.0 决策侧「引用哪个 key」（4.0 / `1500.0` / 双公式） | §2 价值分层 1 的确定可得收益 ≈1 sprint，与立项与否无关；V4 自述「全案优先级最高、也最不该被建模挤掉的一项」 |
| ③ 派生统计单点化 | §4.1 `ci.yml` 派生 diff + §4.2 `MCP_STANDARD_v1.md:60,64`；W2 / W3a | V5 互斥取值处数 3→1；§6 信号 1 派生产物重生成后 `git diff` 非空即红 | 唯一拦住人写数字复发的机制；§1.3 的 19 行 `== 60` 工具数断言已证明「有断言的派生计数守得住、人写文档没守住」 |

**机会成本：做这套方案期间必然牺牲的现有工作**（[推断] 方向由下列工件在两仓的位置确定；§6 已记「无任何工时或事件台账」，故不写天数与被推迟的 PR 数）：
- **60 工具的日常迭代**：§4.2 不新增、不改签名、不动 6 toolset 结构，19 行 `== 60` 断言（§1.3）把工具数钉死 → W1–W3b 期间此类需求排队到本层结束或 K1／K2 降级之后。
- **知识摄入管线**：27 张 hold 卡定级排队 4–8 周（§8 主要风险），W1 尾只做签核阻塞项；`staging/` 无读取方与 `src/kb_ops/ingest.py:26-42` 状态机（§1.2）、`UPDATING.md` 145 行未覆盖的跨仓回填（§10）已明写「记入风险不修」→ 新卡与 QA 维护推迟。
- **跨项目复用**：第三仓 `AI组织变革/docs/08-data/` 的 21 份 SEMANTIC-CONTRACT 与 FLOW-09 试点（§0）不在两仓实测范围；`ONTOLOGY-READINESS.md:29` 首发场景 SCN-002/016/013/009 不获得本层门禁与别名表；公网 MCP resource 已弃（§4.2）。

**降级版本**（按 §5 重排顺序，任一段结束即独立验收）：
- **只有 1 周（≈3.5d 工程 + 签核等待）**：两条并列，缺 (b) 即未完成本方案。（a）W1 全部 bug 修复 —— ②全部 + ①的脚本本体与四清单基线、一次手工变异 drill；③ 派生单点化属 W2／W3a，不在 1 周版内。（b）**最小可运行本体切片** = `registry-items` 22 条的 13 键形状落进 `parameter_schema`（字段值派生或 `TODO-confirm`）+ platform 映射（@context 不建，`ad:` 前缀名维持不可解引用；见 §3.1） + `check_registry.py` 进单仓 CI 一个 step。W2 的 G3 双仓接线不判、L5 生成物不提，二者不影响本体存在；验收＝§5 W1 行四项 + 切片 22/22 lint 绿，G3/G5 判据与 §8 K1–K7 不变（K1 只回滚接线，见 §8 K1 修订）。
- **只有 3 人天**：取 §6 W1 分解中 D1 0.5 ＋ 两级 lint 1.0 ＋ Dockerfile/graph_export 0.4 ＋ kb_bot 可见性 0.4 ＋ ci.yml 断言与变异 drill 0.3 ＝ 2.6d，余 0.4d 留缓冲；挪出 `trigger_hub.py:371` 0.3、`kb_bridge.py` 0.4、`mcp_catalog_meta.py:71` 0.2。验收只保留 V4 与四清单基线；D1 的 token 2 个工作日内拿不到则按 §5 D1 写「生产端点未实测」入 §11，V7 不标绿。

**本项目最小交付物** ＝ 口径注册表形状（`registry-items` 的 13 键落进 `parameter_schema`）＋ 一处 CI 断言（`check_registry.py` 进单仓 step）＋ 一篇 ADR；W2 之后为扩展段。

**阶段顺序**：W1 → W2 → W3a → W3b → W4 → W5+。W3a 错值收口不触碰 01:00 巡检，W3b 别名归一唯一触碰；原 W3 拆为两个独立 commit 段（工时按 §6 分解 2.0d + 1.5d = 3.5d——较基线 W3 ≈3.0d 多出的是 C15 一致性断言 0.5d；W2 加 graph_query 渲染 0.5d；W1–W3 总量 10.5d→11.5d，非「不变」）；每段结束即验收、即单独收益，不等全做完才见效。业务签核不占序列位（并行阻塞项，见下）。

| 阶段 | 交付物 | 可判真假验收 | 阶段末单独收益（不依赖后续段） | 角色 | 工时 |
|---|---|---|---|---|---|
| W1 坐实 + 四类 bug（G1，期间禁止新增无人消费的新类与平行台账文档；`registry-items` 的 13 键形状确认与 platform 映射（@context 不建，`ad:` 前缀名维持不可解引用；见 §3.1）起草属 W1 范围，复用 `docs/workflows/templates/` 已跑通工件） | D1 两张实测记录；D2–3 `check_provenance_refs.py` + 四清单基线；D4–5 §4.1/§4.2 标 W1 的 8 行 | ① 删 `graph/instances/` 后 `python -m kb_ops graph-export` exit 1；② `kb_stats` 的 `graph_nodes` 与 D1 记录的 `dist/graph.json` 的 `stats.nodes=1393` 差值为 0，或差值非 0 时该数值写入 §11 并触发 G1 重测；③ Bot 面同问返回的引用 chunk 列表不含 `cards/fundamentals/momcozy-internal-metrics.md`，与 Web 面结果一致；④ `unresolved` 有明确数值且 ≤ 基线 | 四类 bug 与两张实测记录，与立项无关（§2 价值分层 1）；G1 / V4 / V7 / V2 基线当场可判 | 工程师（全） | ≈3.5d |
| W2 门禁接线 | CI provenance 断言 + mutate 自检 + 派生 diff；validate.py 四项；棘轮基线；graph_query 前缀/标签/props 渲染修复（§4.1） | AD-Agent 分支改 `ad:rule:eq-primary` 或重排 C 编号 → CI 红且点名 ad_growth key（**G3，一次实验定生死**）；变异用例：`context_for` 输出含 props 数值与 C1 裁决注记 | 引用闭合可证伪；本体词表层第一次在消费端「生效」（V2/V5 之外新增：props 可渲染、冲突边可优先）；不红即按 K1 回滚 L4 接线，W3a/W3b 续做 | 工程师 | ≈4.5d |
| W3a 错值 + 派生收口（原 W3 前半） | TCPL 改名 + 单测；C15 一致性断言进棘轮（不改读取值）；1500.0 收口；MCP_STANDARD/README 派生 | grep 1500.0（非 tmp 非 tests）= 0；TCPL 断言可判定；止血线错值在 V3(b) `mismatch` 有明确数值；`python -m kb_ops --stats` + `git diff --exit-code` 绿 | V3 (a)(b)(c) 与 V5 互斥取值处数 3→1 | 工程师 | 2.0d |
| W3b 别名归一（原 W3 后半，唯一触碰 01:00 生产巡检） | `semantic_aliases.py` + 9 处替换 + 3 处删回落 | 回归测试绿（含 UK→VAT 话术）+ 单臂 dry_run 影子对比 | V3 静默回落消失、§6 信号 4 扫描有落点；出事只 revert 这 9 处替换点，不回滚 W1/W2/W3a | 工程师 | 1.5d |
| W4 G5 实验门（前置：owner 交 ≥120 广告-日导出；本仓现况 `meta_performance_ads=0`／`analyzed_ads=25`／样本 CSV 8 条数据，均 <120） | W4-a（无需外部语料）：用 `analyzed_ads` 25 条跑单臂 `dry_run` 影子基线，只出四清单与差集形状，不判 G5；W4-b：3-preset arms 各跑 `run_daily_patrol(dry_run=True)` + JSON 差集 | 工单差 ≥15% 且方向可被 CONFLICTS 解释 → 解锁 L5 公网投影；<15% 停止该形态（5%–15% 重跑并延长语料窗口，仍 <15% 停止）；语料未到位或下限不满足 → 记「G5 未跑」，不触发 K2 | L5 公网投影形态的判定，不是新功能，也不是本体存在性判定；不过按 K2 只撤该形态 | 工程师跑、owner 判读 | ≈1d + 语料等待（截止见 §11） |
| W5+ L5 生成物条件启用（生成物须 G3 过；公网投影另须 G5，见 §8 K2） | registry.json 生成器 + `--check` 逐字节 diff + platform_objects 表（带 asof） | 生成物 diff 非空即红；`registry_ref` 43/43 命中（或按 §7 起步切片的 22/22）；`hand_written_values == 0` 且口径限定词非空 | G3 过后的投影层；registry 形状与 lint 已在 W2/W3a 交付，不受本行开关影响 | 工程师 | 6–8d |

W1 尾 业务签核（并行，不等 W1，不占序列位）：27 张 hold 卡 status 定级 + VALID_STATUS 收编决议；验收 27/27 卡有合法枚举值且 `kb_audit --strict` 全绿；owner 签核 + 0.3 ops，代码侧 0.4d 工程师已备好（0.4d 代码 + 等待）。

**W1 逐日展开**
- D1（只读；两项出结果前任何建模讨论推迟）：(a) 带 token 调 `ad.sagegogo.com/mcp` 的 `kb_stats` 记 `graph_nodes`，或 docker build 后读容器内 `dist/graph.json` 的 `stats.nodes`，与磁盘累加 1394／dist 1393 两口径对照（判定用 1393，同 V7）；(b) 飞书 Bot 面问「Momcozy 内部 ROAS 和 CAC 考核口径是多少」，看是否命中 `momcozy-internal-metrics.md`，与 Web 面同问对照。token 由 owner 提供；2 个工作日内拿不到则改用 docker build 后读容器内 `dist/graph.json` 的 `stats.nodes`，并把「生产端点未实测」写进 §11。
- D2–D3：写 `check_provenance_refs.py`，先量破损再定形状。第一级 5 条编号 lint 的已知错配基线 ≥5 处（C2→C20、C3→C4、C1→C15、`:157`/`:232` 指向不含该值的 SKILL.md）；第二级 38 条按 25 种 distinct source 前缀落映射表。脚本输出四清单后，`registry_ref` 的目标语法按实际分布定，不预先假设。
- D4–D5：§4.1/§4.2 标 W1 的 8 行 + ci.yml 挂断言 + 一次手工变异 drill，并把「删 `graph/instances/`」变异固化为 AD-Agent 单仓 CI 常驻 step（§8.1 P2；不建常驻双仓 job）。验收备注：「写枚举外 status → `kb_audit --strict` exit 1」在改动前不成立（现状仅 WARN，实跑 `--strict` 亦 exit 0），须在 WARN→FAIL 改动合入后才生效；业务签核等待不计工时但阻塞该项。
- 每日收尾物：两张记录入本文 §11 对账区，不另建文档。

**依赖顺序铁律**：G1 未通过前禁止产出**无人消费**的契约产物（否则 vocabulary 快照会沿同一条「CI 绿、产线空」链路静默失效；`registry-items` 形状与 platform 映射（@context 不建，`ad:` 前缀名维持不可解引用；见 §3.1）有 W2 接线作消费者，不在此禁内）；W2 的 G3 不红 → 停在 L4 双仓接线（改做单仓 lint），W3a 错值收口与 W3b 别名归一照常执行，其验收只看 V3/V4，与 G3 无关；Market/Brand/platform_object 的 canonical 映射按 §3 L2 执行，但不新增 OWL 类；W4（G5）不过 → 只撤 L5 公网投影形态与「提升决策质量」措辞，W1–W3b 与 registry 形状照常交付。G1–G6 的唯一布尔判据见 §0 表。

**两套机制做同一件事的合并**：`registry_ref` 解引用（§2 V2 (a)/§4.2）、`registry --check` 的 `hand_written_values == 0`（§6 信号 1）、`--mutate-fixture` 自检（§6 信号 3 / K7）都只判「引用闭合」，统一由 `check_provenance_refs.py` 一个脚本 + 一处 CI step 出四清单与 exit code，不另建词表、字典、手工同步台账或第二套打分/概率口径；弃「值语义比对」与第二参数中心的理由在 §2 V2 / §3.1。回退口：`Dockerfile:18-27`、`graph_export.py:185-187` 两行守卫与 `kb.py:106` 复用 `visible_in` 均为可 revert 的独立 commit（上文 W1 验收②与 K6 覆盖两条承重推断），`semantic_aliases.py` 的 9 处替换点可单独 revert，不回滚 W1/W2 的 CI 门禁；`src/kb_audit.py:23,248` 的 `VALID_STATUS` 收编 + WARN→FAIL 属权限类改动，按 §4.1「代码与内容迁移解耦」与 §4.2 风险列的回归测试 + 单臂 dry_run 影子对比处理，不新增开关。

---

# 6 维护与防漂移

**投入封顶 ≤0.5h/周、单一 owner、下线线自动可判；超出即停。** 单一 owner：<owner>；该封顶取方法论 v3 §13.3 的「每周半天」按 1 owner 双仓现实折半（G6）。谁读谁：AD-Agent 读自己的 schema/CONFLICTS；AD-Growth 只读自己 parameter_schema 的 `registry_ref` 断言；引擎决策路径零跨仓调用。

**6 个机器可检测信号（全部 CI 可判）**
1. 派生产物（registry.json / `--stats` 段落 / vocabulary 快照）重生成后 git diff 非空 → 红；`registry --check` 内置 `hand_written_values == 0` **且口径限定词（`currency` / `attribution_window` / `cost_scope`）非空** 断言（限定词适用范围按 key 匹配正则 `roas|cac|cpa|acos|tacos|ltv`）→ 出现人写数值或空限定词即红并触发下线评估。
2. `check_provenance_refs` 的 mismatch / unresolved 清单只减不增（棘轮，存量 5 处逐月清零）；**不写成硬失败**——新键接入必然带来新发现错配，正确动作是可见化。范围界定（显式取舍）：硬失败＝registry 形状断言（§4.2 三字段非空且 ∈ 受控枚举、信号 1 的 `hand_written_values == 0`）；本行四清单走棘轮——两者对象不同，不互相覆盖。
3. 变异 fixture：`--mutate-fixture` 注入错配后 exit 1，否则门禁空转（防 `kb_audit` 无 `--strict` 恒 0 的先例复现）。起步工件已跑通此形态，见 §7；CI step 须断言变异前后调用的是同一真实脚本路径（§8.1 P5/K7），禁止 `sys.exit` fixture 替身。
4. `validate.py` 四项存量违规数单调下降（基线 = W2 首跑模板数）；别名扫描：`normalize_*` 的 raise 覆盖全部替换点，新增 market/channel/sku 字面量未落 canonical∪aliases 即红，且这些调用点的异常处理器不得吞掉 `ValueError`（§8.1 P4）。扫描范围限定已知 9 处调用点 + 新写点 + 其异常处理器，不做 AST 全仓穷举（全仓数百处字面量绝大多数是展示标签/CSV 表头，穷举会退化成噪声白名单游戏）；副本漂移：tmp/outputs 下 4 份副本与 `ad_growth/` 同名文件行数 diff = 0。
5. 自动下线线（**使用证据判据，不用提交 churn**）：`last_verified` 超期（易腐 platform_objects 30 天 / 长效 calibers 180 天）进 0.5h/周 清单；在用 ＝ 过去 90 天内本层 CI 断言至少红过一次，**或** `registry_ref` 命中数 ≥ 当前切片条目数的 50%；两者皆零 → L5 生成物下线，lint 与 W1–W3b 存量保留。提交占比（历史基线实测 AD-Agent `graph/schema` 5/127 ＝ 3.94%）只作观察指标，不作下线判据——把线设在历史值下沿，会让一条健康的门禁在无人改它的月份被判「无人使用」而自杀。
6. 传播延迟：跨仓断言落 AD-Agent private 侧 CI，等价于「owner 下一次在 AD-Agent 提交时会知道」，不等价于「AD-Growth 会知道」；安静期延迟随 push 频率退化，已写入 §8 风险，不宣称修掉。

**工时对账**：W2 按 W5 同口径 2 倍重估为 4d，另加 graph_query 渲染修复 0.5d＝4.5d；W1/W2/W3a/W3b 逐项分解（每项 0.2–0.5d）。

| 周 | 分解 | 合计 |
|---|---|---|
| W1 ≈3.5d | D1 两项实测 0.5；`check_provenance_refs.py` 两级 lint 1.0；Dockerfile + graph_export 0.4；kb_bot 可见性 0.4；trigger_hub 旁路 0.3；kb_bridge 前缀名/键名/版本戳 0.4；mcp_catalog_meta 一个字符串 0.2；ci.yml 断言 + 手工变异 drill 0.3 | 3.5d |
| W2 4.5d | `validate.py` 四项各 0.5＝2.0；graph_query 前缀/标签/props 渲染 0.5；双仓 CI 接线 0.8；棘轮基线 0.4；派生 diff 断言 0.5；G3 变异实验 0.3 | 4.5d |
| W3a 2.0d | TCPL 改名 + 单测 0.5；C15 一致性断言 0.5；1500.0 收口 0.5；MCP_STANDARD/README 派生 0.5 | 2.0d |
| W3b 1.5d | `semantic_aliases.py` + 9 处替换 1.0；回归与影子对比 0.5 | 1.5d |

W5 生成器、43 键字段判定、双仓 CI 各按 2 倍重估，排 6–8d。签核等待不计工程工时但阻塞 WARN→FAIL（同 §5 W1 尾行）。[事实] 两仓作者数与提交数已实测（`git rev-list --count HEAD`＋`git shortlog -sne HEAD`）：AD-Agent 127 提交 / 1 作者，AD-Growth 94 提交 / 同一邮箱两种署名（82＋12），故「1 owner 双仓」成立；[事实] 无任何工时或事件台账（AD-Growth kanban 目录仅 archived/1 项，`docs/TICKETS.md` grep Pending/Open/Blocked 为 0 行）。

---

# 7 起步工件（索引）

[事实] `docs/workflows/templates/` 下 4 份真实文件（草稿区分析工件，未向两仓写入、不新增运行时依赖）：
- `check_registry.py` — 起步切片完整性 + 常量引用一致性 lint；实跑 `python3 -I check_registry.py` → PASS，`--mutate-fixture` → RED（已核实）。
- `registry-items.md` — `registry-items.yaml` 起步输入，22 条真实键名 / 45 处 `TODO-confirm`。
- `platform-objects.md` — 46 行平台对象映射记录。
- `integration-example.diff` — 两处接入示例；`trigger_hub` 侧写的是 `runtime_config.get_params()["ceo_roas_green_min"]`，`trigger_hub.py:7` 已 `from ad_growth.runtime_config import runtime_config`，故 `runtime_config` 单例可用。

W1 以它为形状基线：`registry-items.md` 22 条（真实键名、45 处 `TODO-confirm`）的 13 键形状落进 `parameter_schema`，`check_registry.py` 实跑 PASS / `--mutate-fixture` RED 即 lint 形态基线；接线（跨仓 CI 断言）在 W2。`integration-example.diff` 的两条 `TODO-confirm`（`Chunk.source` 改动是否破坏 42 题 `expect_sources`；`trigger_hub.py:371` 的 4.0 是否属 CEO 考核口径）列入 §11，与 `registry-items.md` 的 45 处是两回事。

---

# 8 风险与 kill criteria

**结论：K1–K7 任一触发即执行，不留愿景化尾巴；G3/G5 双 kill 与裁决等级不变，但各管一段——K1 管跨仓接线是否接通、K2 管 L5 公网投影形态，二者都不判本体是否存在（差别动作见 §0 双 kill 条款）。**

**Kill criteria**
- **K1（G3 失败）**：W2 变异测试不红（改 `ad:rule:eq-primary` / 重排 C 编号后 CI 仍绿）→ 判「**跨仓引用门禁未接通**」，只回滚 L4 的双仓断言与 L5 接线；W3a 错值收口与 W3b 别名归一降级为单仓 lint 继续执行。本体的存在性由 §1.2 已核实烧钱破损与 §1.2.1 复核补充、§2 V2–V5 判，不受 K1 影响。
- **K2（G5 失败）**：工单差 <15%（5%–15% 重跑并延长语料窗口，仍 <15%）→ 只撤 L5 公网投影形态与「提升决策质量」措辞；「轻量本体」一名保留——本体内容在 schema 与 registry，不在 L5 生成物。语料未交付或 V6 下限不满足记「G5 未跑」，不触发本条。
- **K3**：首次 CI 出现悬空或指标名不匹配的 `registry_ref`（§2 V2 (a) 的 `check_provenance_refs.py` 清单）→ 立即把 L5 启用开关锁为 off，修复后须由 G3 变异复验才解锁；`registry_ref` 命中数低于切片条目数持续 2 周 → 停 L5（二次确认）。
- **K4**：生成器出现 `hand_written_values > 0` 或有人直改 `registry.json` → 本层立即下线，不允许改回人写；判定不依赖重生成：每次 push 必跑 `registry --check` 与「生成物 vs 上次 commit」hash diff，非空即红并执行下线（见 P6），避免手改被下一次重生成擦掉后 K4 无痕可判。
- **K5**：契约文件（`check_provenance_refs.py`、`semantic_aliases.py`、registry 生成物）在下一次 owner push 的 CI 中未被执行到，或 §6 信号 3 的 `--mutate-fixture` 任一 CI 漏跑 → 按 K1 假绿处理；90 天窗口内既无 CI 变红、`registry_ref` 命中又 < 当前切片条目数的 50% → 按 §6 信号 5 的使用证据判据下线 L5 生成物（lint 与 W1–W3b 存量保留）；提交占比 3.94% 只作观察指标。
- **K6**：AD-Agent 本地 2 个未推送提交推上去后若改变 W1 验收基线 → 重测后修订 §4.1 对应条目；推送后 D1 (b) 的 Bot/Web 引用差集若不再可复现，重测完成前 W2 不得开工（§5 依赖顺序铁律），`b1a8a3a` 相关验收项不得标绿。
- **K7（门禁假绿，K1 的防伪条款）**：G3 变异红来自 fixture 自建 `sys.exit` 替身、或 CI step 未调用 `check_provenance_refs.py` / `graph/tools/validate.py` 真实脚本 → 判 K1 假绿，立即停 W3b 之后全部动作并回滚 L4/L5，禁止以「变异已红」记录过关。机器检测：CI step 的脚本路径断言 + 被检脚本调用记录。

## 8.1 六个月后失败的因果链与防线

**结论：失败不是「维护跟不上」，而是 6 条链条各自绕过一处已有改动。** [推断] 假设 6 个月后本层失败：每条指名本文真实存在的改动或文件、给出防线，并判定防线可否机器检测。停止信号一律取「首次出现即锁/停」，观察窗口只作二次确认——0.5h/周 封顶下，等满窗口期间 01:00 巡检已多轮读过坏引用。

| 死因链条（时点 → 绕过点 → 死法） | 防线（写回哪节） | 防线机器可检测？ |
|---|---|---|
| **P1 签核倒置**（W1 尾）：27 张 hold 卡定级排队 4–8 周，为让 `kb_audit --strict` 全绿先在 `src/kb_audit.py:23` 收编 `hold_pending_signoff`，`:248` WARN→FAIL 反把未签卡判合法；`kb.py:106` 只堵 Bot 面，`momcozy-internal-metrics.md` 仍从 Web/MCP 面流出，V4 的 0/4 变纸面数字 | CI 序约束：27/27 卡 status 变更提交早于 `VALID_STATUS` 收编提交；V4 四面探测按 §6 信号 3 进 CI | 是：git 历史顺序 + 四面探测。owner 是否真签不可检测，留作 [组织] 风险 |
| **P2 守卫被绕过**（W1 后 build）：`graph_export.py:185-187` 的 `nodes==0 → sys.exit(1)` 只覆盖 3 处 `write_text`；`service.py:174-178` 见 `dist/graph.json` 即不重建，dist 被打进镜像或新增第四处输出即守卫不响，`graph_nodes` 与 `--stats` 长期不一致，若只留 D4–D5 那次手工 drill | 「删 `graph/instances/`」变异升为 AD-Agent 单仓 CI 常驻 step，与 §6 信号 1 派生 diff 同一步，G1 每次 push 复验；不建 §3 L4 已排除的常驻双仓 job | 是：CI 红 |
| **P3 第 4 个真相源**（新键接入）：为压 `unresolved` 棘轮，新品牌键的 `registry_ref` 直接填已存在 `CONFLICTS#C*`；`check_provenance_refs.py` 第一级只校验编号存在 + 指标名匹配、38 条前缀命中即 hit，台账并无该裁决；G3 只保证编号存在性，§1.4 C 漂移根因复发 | 指标名匹配覆盖 43/43 落点；`--mutate-fixture` 增「编号存在但指标名错」变异（不只 `CONFLICTS#C999`）；新键允许 `unresolved` 上升并登记，禁止填旧编号消数 | 是：exit 1 + `unresolved` 趋势 |
| **P4 归一回归**（W3b 后 01:00）：`semantic_aliases.py` 未知值 `raise ValueError`、删 `economics.py:72` / `budget_constitution.py:260` / `kb_bridge.py:303` 三处回落；`daily_patrol.yml` cron `0 1 * * *` 且 `dry_run` 默认 false，新增字面量未落 canonical∪aliases 时巡检抛错中断，运维加 `try/except ValueError`，回落以新形态回归，§6 信号 4 扫不到 except | 信号 4 扫描含 `normalize_*` 调用点异常处理器（仍不做 AST 全仓穷举）；W3b 影子对比加「未知值」臂 | 是：raise 未被吞断言 + 影子对比 diff |
| **P5 门禁假绿**（W2，最贵）：`tests/test_step9_cross_repo_kb_bridge.py` 的 `_create_mock_ad_agent_repo()` 已用 3 行 `sys.exit(audit_exit_code)` 替身；W2 沿用同类替身则 `--mutate-fixture` 的红来自 fake，G3 假绿、K1 不触发、L5 在 W5 启用，真实 C 漂移两仓 CI 都绿 | G3 被检对象必须是 `check_provenance_refs.py` 与 `graph/tools/validate.py` 真实脚本，变异只作用于 `CONFLICTS.md` / `rules.json`，CI 断言同一脚本路径；另立 K7 即时停 | 是：命令路径断言 + 调用记录 + exit 1 |
| **P6 手改被擦除**（W5+）：§6 信号 1 的 `registry --check` 只在重生成时比对；直改 `registry.json` 后被下一次重生成覆盖，diff 为空，K4 无痕可判，L5 带人写数值跑到 K5 的 90 天使用证据窗口 | `hand_written_values == 0` 进每次 push 必跑 CI，断言生成物与上次 commit hash 一致，不一致即红并执行 K4；不得借修复恢复 §4.2 已弃的公网 resource | 是：hash diff + L5 开关回 off |

**防线共性**：6 条防线全部落在已有 CI/脚本/工件上（`check_provenance_refs.py`、`--mutate-fixture`、`registry --check`、`graph/tools/validate.py`、W3b 的 dry_run 影子对比），不新增真相源、不新增常驻双仓 job、不改 `decision_engine` 判定控制流、不新增跨仓运行时调用（§2.0、§3 L4）。唯一不可机器检测的是 P1 的「owner 是否真签」，保留为下方 [组织] 风险。本层仍是手段，目标只有 §3 的 [第一性原理锚点]。

**主要风险**
- 业务签核是单点：27 张卡定级 + VALID_STATUS 扩展无第二承担人，0.5h/周 封顶下排队 4–8 周；期间 W1 修 `kb_bot` 过滤可先把泄漏面关掉，不依赖签核。这是 §1.4 表中唯一整条动作都落在组织侧、机器完全代劳不了的 [组织] 根因（止血线那条至少有只读一致性断言可机器化），保留为风险与 W1 尾阻塞项，由 owner 显式承担；§8.1 P1 的机器序约束只约束提交顺序，不替代签核。
- 止血线 0.70 → 派生 1.25 会改变哪些广告被关（§1.4），按 §2.0 铁律（本层不改判定控制流：阈值语义、分支、动作类型不动）不进本层；§4.2 只做一致性断言与棘轮可见化，改值交 owner，C15 声明值业务正确性列 §11。注意与本层另一条铁律的边界：值**从哪读**必须单点化到注册表（W1/W3a 改读点），阈值**是多少**归 owner。
- 别名归一触碰每日 01:00 生产巡检路径（`daily_patrol.yml` 的 `dry_run` 默认 false，推飞书/钉钉）：验收必须含 UK/VAT 话术回归测试，上线走一次 dry_run 影子对比。
- 传播延迟真实值 = AD-Growth 下一次 push 的 CI（无 schedule 触发）：安静期破损可挂数周，private 侧断言的等价范围见 §6 信号 6。接受此限制而非引 repository_dispatch（单 owner 双仓下收益不抵复杂度）。
- 安全面：W1 收紧 Bot 过滤的同时，**不得**把口径表做成公网可一次抓取的 resource。既有暴露（AD-Growth 为 public 且 parameter_schema 已含 CEO ROAS 4.0 / CAC 150 / 止血线，`data/` 下 git 跟踪 CSV 是否真实数据未核实）在 W1 之前单独评估一次。
- 统计污染：tmp/outputs 4 份副本使 grep 放大 4–5 倍，所有量化必须先排除。
- [推测] 多品牌扩展（1 品牌 → 10 品牌）时 G2 不变量可能失效。实测基数 [事实]：自有品牌 1 个，`analyzed_ads` 的 5 个 brand 取值（Momcozy 6 / Eufy 5 / Medela 5 / Elvie 5 / Spectra 4）中 4 个是 `category_registry.py` 的 `COMPETITOR_REGISTRY` 竞品品牌，故品牌维度按现有 `brand_id` 字段建模，不预设第 2 个自有品牌。风险本身：parameter_schema 是扁平 list、渠道靠键名前缀编码、无品牌维度，新键接入时要么枚举组合爆炸要么新增 id 段。本方案用「registry_ref 只引用不抄数值 + 别名扫描纳入 brand」把压力推迟，不声称消除。
- 跨仓知识回流仍写进黑洞（staging 无读取方、`source_version` 过期）、`kb_audit` 副作用写 `REVIEW-PRECHECK.md`：本层修版本戳与键名，投递落点不修（理由见 §4.2），避免扩权到 ingest 状态机。
- `registry_ref` 是否成为第 4 个真相源：[推断] 它不承载数值/枚举/计数，只承载可解引用指针，失效形态是「指针悬空 → CI 红」而非数值静默漂移；尚无运行证据。

**最有力反例**：[推断]「这一切都是数据清洗和 bug 修复，不需要任何语义层的名义」。§1.3 已正面处理「已有图谱已够用」的成立范围；收益无统一分母，不能核算百分比，且 G5 实验今天跑不起来，超出第一周修复的产出至今无证据。本方案接受该反例的前提（四类 bug 确实不需要语义层即可修），但反例不覆盖 §1.2.1：契约声明存在而消费端不执行，不是「数据清洗」能修的，它需要一份可被代码消费的形状与一处会失败的断言。成立条件仍做成机器判据：L5 生成物须 G3、公网投影须 G3+G5，K1 只回滚接线、K2 只撤投影形态，不预支任何收益。

---

# 9 硬约束清单（不可动）

[事实] 生产端点硬隔离（`MCP_STANDARD_v1.md:31`）；AI 不直接入库的人审门禁（`AD-Agent/README.md:30`「AI 不直接入库，人审门禁不可绕过」，另 :48 摄入治理条；:33 是「59 卡·313 QA·996n/2039e」ASCII 统计行）；git 唯一事实源（`docs/kb-mcp-setup.md:21`）；DuckDB 串行写（`SPEC.md:47` 的 `DB_WRITE_LOCK`）；工具注册数由测试钉死（19 行 `== 60` 工具数断言，口径见 §1.3）；`graph/README.md` 约定「schema 变更需用户评审」「无 ref 的边不入图」。本体不得引入新的写入口或新权威源，只能以「引用 + 派生 + 人审」方式叠加。

---

# 10 对用户方法论理解的判定

| 方法论 v3 论断 | 判定 |
|---|---|
| 「轻量 vs 重型是两条范式在工程侧的投影，按复杂度匹配升档」（§四/§九第三步） | **本场景不适用**：[事实] 轻量层已建成并进 CI、重型层被用户两处明文否决且两仓零 RDF 依赖，升档条件（跨域复杂推理、强合规）不成立；证据与推论见 §1.1 末段 |
| 「企业真正要回答的是选对 profile、用对方法论、配好工具链」 | **不适用**：正确答案是 [推断] 不选任何 OWL2 profile（已建 SKOS-lite 模式层；用户两处明文否决 RDF/OWL；两仓零 RDF 依赖） |
| 「判断要不要建本体 = 判断四件事卡在哪一件」 | **仍有效，但答案改写**：[推断] 统一语义各自做了一半，打通关系/执行规则/驱动联动已由确定性代码解决；缺的是「让两套已有的互相可校验」——即本方案要建的轻量本体（graph/schema 四件套 + parameter_schema 43 键 + decision_engine/trigger_hub/daily_patrol 之间的绑定、契约与门禁） |
| 「只是词表和对齐需求用 SKOS；数据校验用 SHACL；推理用 OWL2 EL+ELK」 | **只保留第一句的一半**：[事实] terms.json 已是 `skos:Concept` 字段形状；[推断] SHACL 在已有 CI 门禁的仓库里是换 DSL；EL+ELK 无推理需求（`validate.py` 98 行 + ci.yml 独立 step；两仓 py/toml/yml 对 pyshacl/elk 命中 0） |
| 「用 SAMOD 方式起步」/「把 10–20 个核心问题列出来反推结构」 | **起点后移**：[推断] 第一步是「盘点已有 + 量破损」（已有 28 类 / 43 键 / SCN-011 契约——其条目数自述 16、实测 17–18 三处互斥，正文不引用计数，见 §11）；能力问题清单改用 `tests/eval_questions.json` 42 题，28 题集不卫生须弃用 |
| 「哪怕只指定一个人每周花半天」 | **折半为 0.5h/周 并配自动下线线**（[事实] 1 owner 双仓、127／94 提交（`git shortlog -sne HEAD` 实测）；[事实] 无工时台账；G6） |
| 13.2 四条警惕 | **有实证**：缺出处（43/43 source 自由文本 + ≥5 处已指错）；SOP 只到替代手段层（`UPDATING.md` 145 行未覆盖跨仓回填）；隐性维护成本（生命周期四字段图谱侧 0 消费者、`graph/schema` 仅 5/127 提交）；作者立场（标准栈当默认选项，本项目两条已否决路线） |
| 13.3「先做四件事自检」 | **执行了，结论是「不做第四次平行建模，做把已有三层接成一层的复用」**（§1–§3） |

---

# 11 待核实清单（不作假定）

- 生产 `kb_stats graph_nodes` 实测值（D1；token 由 owner 提供，2 工作日内拿不到则记「生产端点未实测」）；Bot 面 `hold` 卡泄漏是否复现。
- 38 条自由文本 source 按 25 种 distinct 前缀的完整映射（`unresolved` 基线数值）；43 键 × CONFLICTS C 编号完整映射（仅抽样 5 处）；60 工具中 4 个 toolset 的默认值重复度。
- DuckDB `runtime_config` 表是否已覆盖默认值；`b1a8a3a` 推远端后 W1 验收 delta；`service.stats()` 的 88 与 cards/ 115 个 .md 的差额构成是否恰为 27 张 hold；6 值 status 分布（review 101 / rejected 12 / stable 5 / draft 3 / promoted 2）在何处复现；README「59 卡 / 313 QA」的计数方式；`dist/graph.json` 由谁何时重建；`raw/` 层 21MB / 95 条目中多少已蒸馏进卡片与图谱；`brain/skills` 6 个 SKILL.md 是否在别处有结构化副本被程序消费；`REVIEW.md`/`SOURCES.md`/`INDEX.md` 与 CONFLICTS 是否存在第四处口径重复登记。
- `integration-example.diff` 两条 TODO-confirm：`Chunk.source` 改 C 编号是否破坏 42 题 `expect_sources`；`trigger_hub.py:371` 的 4.0 是否属 CEO 考核口径 4.0 还是外部诊断线 2.2–4.5x（C19 双口径）。
- CONFLICTS C15 的「盈亏平衡×0.7」派生值业务正确性未复核（§1.4 止血线行的剩余缺口）；§4.2 一致性断言只保证代码与台账的偏差可见，不保证台账本身正确，0.70 是否改回 1.25 待 owner 裁决。
- G5 实验所需 ≥120 广告-日真实导出由 owner 提供，**带截止**：owner 于 W4 起始 +10 个工作日未交付 → 本节记「G5 未跑」，W1–W3b 与本体外壳（registry 形状 + 单仓 lint + ADR）照常交付；G5 未跑前工单集合是否改变一律写「G5 未跑」，不作否定结论；两仓作者数与提交数已实测（127／94、同一作者，见 §6）；第三仓 21 份 SEMANTIC-CONTRACT 已实测，`SEMANTIC-CONTRACT-SCN-011.md` 自述「2026-11-24 评审通过」属实，但其条目数**三处互斥**＝自述 16 条／分节声明区间（第 1–4、5–8、12–16、25–29 句）合计 18 条／正文实数 17 条编号行（类7 少一条）——该仓自身即本文「自述数字腐坏」论断的第 4 个实例，本文只引用其「已否决 RDF/OWL」与契约份数，不引用其条目计数。
- 外部/网络类论断本次只沿用事实包，未联网复核，标 [待核实]：Fivetran `dbt_ad_reporting` 最新版本与 DuckDB 覆盖、unified.to Ads OpenAPI 3.0 的 `goal/status` 枚举与「ratio 形状」、Apache Ossie 0.1.1 许可、IAB Content Taxonomy 3.0、Morph-KGC 关系源列表、Re-SHACL 12 天 / rdflib 30s 数字、HICSS 47.9%、Meta/Google/TikTok/Amazon 官方 API 字段与归因窗口日期（平台对象粒度与归因窗口差异＝不建 AdSet/Creative 的外部理由，见 §3.1）、schema.org / GS1 GPC / Amazon browse nodes 类型细节。

---

# 12 判断变更记录与未验证假设

**本节作用**：留下相对第一轮调研真正改掉的判断，免得后来者以为结论一路顺延；并点出最该先用真实数据打掉的两个假设。取证：第一轮原文＝`archive/docs/ontology-plan-synthesis.md`，早期中间态＝同目录 html（§12.3），过程标 [打磨记录]。

## 12.1 相对第一轮结论改掉的判断

| 判断 | 第一轮 → 现在 | 为什么改 |
|---|---|---|
| kill 判据编号 | C3／C5 → **G3／G5**（C1–C30 留给 `CONFLICTS.md`，§0 注） | C 编号本身是研究对象（§1.2 的 15 天漂移），同号歧义 |
| 止血线 0.70 | 待修错值 → **只断言不改值**：只做 C15 一致性断言＋棘轮可见化，读取点单点化到注册表，改值交 owner（§1.4、§4.2、§11） | [打磨记录] 曾改回派生 1.25 写进 §4.2／§5，随即撤回：它改变哪些广告被关，与 §2.0「本层不改判定控制流」冲突，且把组织裁决偷偷技术化 |
| 两个自述数字 | 「28 个 py 文件消费」→ **27 个直接 import**；「43/43 带 8 字段」→ **13 字段** | 亲自 grep 复核推翻（两口径算式见 §0）；8 是手挑子集不是字段总数 |
| 用什么定路线 | 「三视角总分 73.5 选 min-registry」；[打磨记录] 曾加 A/B/C 加权 8.25／2.30／5.40 → **打分层整节删除**，只留 §3.1 排除表＋§5 顺序 | 打分不产生新判据、与 §3.1 重复，权重是 [推断]，留着只给虚假精密度 |
| 阶段顺序 | W3 整段做 → 拆 **W3a／W3b**、签核改并行阻塞项（§5） | 合并会让「只 revert W3b 那 9 处替换点」失效 |
| 定位与命名（2026-12-18 修订） | 「有条件建、建的不是本体」＋「对外停用『轻量本体』」→ **建，建的是复用两仓已有资产的可运行轻量本体（口径注册表 + 引用门禁）** | 按用户决定修订定位。变的：§0 必要性等级、§1.1 标题、对外名称、G3／G5 的后果边界（K1 只回滚 L4 接线、K2 只撤 L5 公网投影）、三字段的取舍、1 周降级版补最小可运行本体切片。不变的：全部实测证据——§1.2 十类破损、§1.2.1 复核补充、43 键 × 13 字段、1394／1393／1418 节点口径、TCPL $67.50 vs $103.50、止血线 0.70、`1500.0` 19 处、两仓 127／94 提交与 CI 现状 |

**没改、仍站得住**：G3／G5 双 kill（各管一段，见 §8 K1／K2 修订）；§3.1 不建清单全表（OWL2 profile、RDF/三元组库、SPARQL、pySHACL、R2RML、新类型类一律不建）；≤0.5h/周 配自动下线线；四类 bug 与派生单点化的确定收益。推翻这些要的是新证据，不是新框架。[事实] 命名不承载判据，改名不改变任何一条 G 判据与验收。

## 12.2 最薄弱、最该先用真实数据打掉的两个假设

两个都在 D1 一天内可判（不需新依赖、不需 owner 交语料），且都是 §5.0 三件②的收益来源，故决定 §2 价值分层 1「确定可得 ≈1 sprint」的真实含金量。

| 编号 | 假设 | 承重位置 | 怎么一次打掉 | 若为假，本文必须改什么 |
|---|---|---|---|---|
| **A1** | 生产端点图谱确实不可达（`kb_stats` 的 `graph_nodes` 为 0 或过期）；机制链已核实、数值未实测，四段链条（COPY 白名单、零输入守卫、见 dist 即不重建、`.dockerignore`）见 §1.2「产线可达性破损」 | §2.0 行 3、V7、价值分层 1、W1 验收②、§1.4 推定 0/1394 行 | D1(a)：带 token 调 `ad.sagegogo.com/mcp` 的 `kb_stats`，或 build 后读容器 `graph/dist/graph.json` 的 `stats.nodes`，与 1394／1393 两口径对照（判定口径见 V7） | 若已是 1393 且 dist 为新：「投递破损」只在自建镜像路径成立 → V7 基线作废、§2.0 行 3 改「已可达」、三件②缩到 `graph_export.py` 零输入守卫一条 |
| **A2** | 飞书 Bot 面此刻仍在泄漏 `momcozy-internal-metrics.md`（`kb.py:106` 无 `visible_in`） | §2.0 行 1、V4（自述全案最高优先级）、§1.4 末行、§5 W1 验收③、§8 风险第一条 | D1(b)：Bot／Web 同问一次比对引用 chunk 差集；先推未推送的 b1a8a3a（自述「27 张阻塞卡隔离」）再测 | 若差集为空：V4 由「待修」变「已修＋补 CI 复验」→ §4.1 `kb.py` 行移出 W1、`kb_bot 可见性 0.4` 撤，W1 ≈3.5d 与降级版 2.6d 重算 |

[推断] 为什么是这两个：它们不是数字待补，而是**为假就删掉一个交付项**的假设；其余 §11 条目为假只改文字、不改动作。第三弱假设「口径是真实决策变量」（§1.3：`meta_performance_ads=0`、`analyzed_ads=25`）要 owner 先交 ≥120 广告-日导出才谈得上打；证伪归 W4／G5，而 G5 只判先接哪些口径与 L5 公网投影形态，不判本层是否存在（见 §8 K2、§11 的「G5 未跑」出口）。

## 12.3 交付一致性（html 已于 2026-12-18 重建）

**【已处置 2026-12-18】** 方案已转正：本文（`docs/architecture/` stable）与同名 html 为交付正本；`archive/docs/ontology-solution-ad-lightweight-landing-draft-20261218.{md,html}` 保留作过程记录。本节以下为早期草稿态登记，保留作历史。

**【2026-12-18 二次修订】** 本文按用户决定修订定位（见 §12.1「定位与命名」行）：md 已改；本 html 同日按该修订同步（标题、摘要卡、目录、§0–§12 措辞与新增 §1.2.1），同步前属上一版快照；本次修订未改任何实测数字与证据标注。

**【已处置 2026-12-18】** html 已按修订后终稿全量重建：`W3a`／`W3b`／`K7`／`1−Jaccard`／「术语与行话锚点」五串均命中，§3.1 三段恢复证据、§5.0 工时算式、§11 待核实清单已入 html；正文内「43/43 带 8 字段」「被 28 个 py 文件消费」各保留一处——即 §12.1/§12.3 的引文本身，非旧口径残留。以下为原快照问题登记（保留作历史）：早期渲染快照（同目录 `.html` 的重建前版本，已被覆盖、不可复测）曾缺 `W3a`／`W3b`／`K7`／`1−Jaccard`／「术语与行话锚点」五串，且含「43/43 带 8 字段」旧口径；已于 2026-12-18 全量重建并随二次修订同步（见上）。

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

**【渲染层变更 2026-12-18，仅 html，正文 0 改动】** 摘要卡去掉 sticky 悬浮（修遮挡）与过程元数据；`scroll-margin` 22→24px、`h2` 段前 46→40px、摘要卡紧凑化；footer 指向转正文件名。正文文字、证据标注、数值一字未动。
