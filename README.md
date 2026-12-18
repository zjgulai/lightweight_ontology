# lightweight_ontology

跨境电商广告投放场景的**轻量级本体（Lightweight Ontology）落地案例** + 一套**可迁移到其他业务场景**的建模与执行 SOP。

> 依据一个真实企业场景写成：把已有「知识大脑」（AD-Agent：词表 / 图谱 / 冲突裁决台账）与「决策引擎」（AD-Growth：43 键口径注册表 / 60 个 MCP 工具）接成一层可被代码消费、可校验、可回退的本体。文中 `[事实]` / `[推断]` / `[待核实]` 等证据标注按原文保留。

## 仓库导航

| 路径 | 是什么 | 什么时候读 |
| --- | --- | --- |
| [`docs/workflows/lightweight-ontology-sop-stable.md`](docs/workflows/lightweight-ontology-sop-stable.md) | **跨场景落地 SOP**：7 步（盘点 → 切片 → 形状 → 唯一权威 → 消费端 → 门禁 → 运营退出） | 换新业务场景时的起点 |
| [`docs/workflows/templates/`](docs/workflows/templates/) | 可复用起步工件：`registry-items.md`（13 键 registry 形状 + 22 条真实条目）、`platform-objects.md`（平台对象映射）、`check_registry.py`（完整性 lint + `--mutate-fixture` 自检）、`integration-example.diff`（接入示例） | 动手做新场景时照抄 |
| [`docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md`](docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md) | 广告投放场景**完整正式方案**（md）：必要性 / 价值 / 目标架构 / 逐文件改动 / 路线图 / 风险与 kill criteria | 想看一个完整推演的证据链 |
| [`docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.html`](docs/architecture/ontology-ad-landing-registry-and-provenance-gate-stable.html) | 同上，自包含 HTML 版（内联 SVG 架构图，零外部依赖） | 浏览器阅读 / 分享 |
| [`docs/knowledge/methodology-lightweight-ontology-v3.md`](docs/knowledge/methodology-lightweight-ontology-v3.md) | 输入方法论：《轻量级本体企业落地方法论与 SOP 总纲（v3·标准与学术溯源版）》（专家配总裁，2026-12-17） | 理解坐标系与标准栈 |
| [`docs/knowledge/research/ontology-polish-log-20261218.md`](docs/knowledge/research/ontology-polish-log-20261218.md) | 10 轮多方法论打磨日志（48 → 54/60）：逐轮 lens、改动、回退与教训 | 想知道结论怎么被反复打出来的 |
| [`docs/knowledge/research/ontology-scope-audit.json`](docs/knowledge/research/ontology-scope-audit.json) | 独立审计记录：两仓语义资产 21 条 + 与目标冲突条款 14 条 + 交叉质疑 10 条 | 看事实核查与反证的原始记录 |
| [`archive/`](archive/) | 旧草稿、pre-polish 快照、第一轮综合稿、打磨工作流脚本 | 追溯历史，不当结论引用 |

## 30 秒摘要

- **建，但建的是「复用层」而不是从零新本体**：两仓已有 28 类 / 27 关系 / 18 术语 / 17 规则 + 1394 节点·2540 边 + 43 键口径注册表，但「契约在消费端生效」这一层未建（`rules.json` 零代码消费者、`validate.py` 不读 `classes.properties`、`graph_query` props 零读取）。
- **不引入重型标准栈**：OWL2 profile / RDF / SPARQL / SHACL / R2RML 一个都不引入（零 RDF 依赖、数据已在 JSON 与单个 DuckDB 内）。
- **四处已核实的真钱破损**：TCPL 双公式差 53%、止血线 0.70 vs 派生 1.25、`trigger_hub.py:371` 硬编码 4.0、`1500.0` 散落 19 处；另有投递 / 门禁 / 可见性三类缺陷。
- **判据与退出**：G1–G6 布尔判据、K1–K7 kill criteria。G3 变异测试只判门禁是否接通（不判本体存废）；G5 只判 L5 公网投影形态与先接哪些口径。
- **路线**：W1 坐实与修复 → W2 门禁接线 + `graph_query` 消费端修复 → W3a 错值收口 → W3b 别名归一 → W4 实验门 → W5+ 条件启用（W1–W3b ≈ 11.5d）。
- **第一周**：先做两项只读实测（产线 `kb_stats.graph_nodes`、Bot 面 hold 卡泄漏），再写 lint 基线，不动模型。

> 这些数字（节点数、阈值、工时、15%、0.5h/周等）都是广告投放场景的特例，**迁移到其他场景必须重做**，见 SOP §7。

## 新场景怎么用

1. 读 [`docs/workflows/lightweight-ontology-sop-stable.md`](docs/workflows/lightweight-ontology-sop-stable.md)，按 S0–S6 走。
2. 复制 [`docs/workflows/templates/`](docs/workflows/templates/) 四件套，按新场景改 `registry-items` / `platform-objects` 的条目与引用。
3. 跑一次门禁自证（需要本机有 AD-Agent / AD-Growth 两个代码仓，用 `SAGE_HUB` 指向它们所在的工作区根）：

   ```bash
   SAGE_HUB=/path/to/workspace python3 -I docs/workflows/templates/check_registry.py
   SAGE_HUB=/path/to/workspace python3 -I docs/workflows/templates/check_registry.py --mutate-fixture
   ```

   预期：前者 `CHECK: PASS`，后者 `MUTATE-FIXTURE: RED (expected)` 并 exit 1。
4. 不要复用案例的阈值/工时/数字；只复用 **结构、判据写法、不选清单、证据分级**。

## 约定

- **证据分级**：`[事实]`（代码可核对）、`[推断]`、`[推测]`、`[待核实]`、`[组织]`（组织层根因）、`[待 D1 实测]`。不要把构建期 lint 当成运行时生效，不要把 dry-run 当生产效果。
- **路径约定**：仓库内以 `AD-Agent/...`、`AD-Growth/...`、`AI组织变革/...` 指代两个相邻代码仓与第三仓（不出现在本仓内）；`SAGE_HUB` 指包含这些仓的工作区根。原文中的本机绝对路径已脱敏。
- **外部论断**：Fivetran / unified.to / Apache Ossie / IAB / Morph-KGC / HICSS 等外部标准类论断保留原文的 `[待核实，未联网复核]` 标记，未在成文时联网核验。
- **模板占位符**：`TODO-confirm` 表示待业务确认，不是缺失数据；不得用猜测值填。

## 来源与许可

- 案例公司背景：跨境电商品牌 Momcozy 的投放知识治理与决策引擎仓库（AD-Agent / AD-Growth）。
- 方法论 v3 原文由「专家配总裁」整理（来自得到大脑，2026-12-17），本仓按用户授权收录原文。
- 许可证：MIT，见 [LICENSE](LICENSE)。
