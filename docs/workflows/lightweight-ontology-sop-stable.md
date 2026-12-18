---
title: 轻量本体跨场景落地 SOP
doc_type: workflow
module: ontology
topic: lightweight-ontology-cross-scenario-sop
status: stable
created: 2026-12-18
updated: 2026-12-18
owner: self
source: human+ai
---

# 轻量本体跨场景落地 SOP

## 1. 目标与边界

本 SOP 用于把企业已有的词表、指标、规则、数据表和 Agent 工具接成一层**可被代码消费、可校验、可追溯、可回退**的轻量本体。

不默认引入 RDF、OWL、SPARQL、三元组库或推理机。先复用已有运行时、配置中心和 CI；只有出现明确消费者与收益时才升档。

## 2. 完成定义

一个场景只有同时满足以下条件，才能称为「可运行轻量本体」：

1. **权威来源明确**：同一数值、枚举或规则只有一个权威落点。
2. **形状可读**：概念、指标、限定词、引用和生命周期有机器可读结构。
3. **消费端生效**：至少一个真实运行时消费者读取该结构，而不只是 CI lint。
4. **错误会失败**：悬空引用、缺限定词、未知枚举和失效规则能使测试或运行时明确失败。
5. **证据分级**：代码事实、离线演练、生产只读观察和真实业务效果不混写。
6. **退出可执行**：实验不成立时能撤投影或接线，而不回滚已验证的单仓修复。

## 3. 七步实施流程

| 步骤 | 动作 | 交付物 | 验收 |
|---|---|---|---|
| S0 盘点 | 列出已有词表、指标、规则、数据表、工具和运行时消费者 | 资产矩阵、事实/推断/待核实清单 | 每条事实有路径或取证命令；消费者为 0 的层标「无生效点」 |
| S1 选择切片 | 从一个烧钱或高风险场景选 10–30 个概念/指标 | 能力问题、场景边界、不做清单 | 不覆盖全域；每个条目对应真实决策或查询 |
| S2 定义形状 | 定义 ID、定义、公式、单位、币种、费用范围、归因窗口、来源、owner、生命周期 | registry / mapping 模板 | 必填字段完整；值派生或 `TODO-confirm`，禁止猜测 |
| S3 建唯一权威 | 指定数值、文本规则、别名分别由谁持有 | 权威来源表、引用关系 | 不复制第二份阈值；引用能定位权威来源 |
| S4 接入消费者 | 在真实运行路径读取形状，并保留确定性执行代码 | 解析器、归一函数、运行时调用点 | 未知值失败；新增字段被消费；离线影子结果可比较 |
| S5 加门禁 | 在 CI 检查引用、形状、派生输出和变异用例 | lint、测试、变异自检 | 故意破坏一处后真实脚本失败并点名原因；禁止 fixture 自造退出码 |
| S6 运营与退出 | 规定 owner、更新触发、使用证据、过期和下线 | 维护表、ADR、kill criteria | 使用率看消费侧调用或解析日志，不用提交次数/CI 红灯冒充 |

## 4. 判据设计规则

每条判据在写入方案前必须回答：

- 它测的是**本体存在、接线质量、数据质量、运行时消费，还是业务效果**？
- 什么情况下它会平凡通过？
- 失败时只回滚哪一层？
- 缺数据时结论是「未运行」还是「失败」？

### 禁止混用

- CI 变异测试只能证明门禁会响，不能证明业务价值。
- registry 引用命中率只能证明静态完成度，不能证明被消费。
- 两个预设产生不同结果，不能证明本体带来收益。
- dry-run 是离线证据；生产只读观察不是上线授权；真实业务改善需要独立效果证据。

## 5. 最小可运行切片

最小切片建议包含：

- 10–30 个高频指标或业务概念；
- 一份 registry 形状；
- 一份对象/平台映射；
- 一个运行时读取点；
- 一个未知值 fail-closed 路径；
- 一个真实 lint 与一个变异自检；
- 一篇 ADR 记录选型与不选清单。

只交付「形状 + lint + ADR」仍是构建期契约，不足以称为可运行本体；必须补运行时消费者。

## 6. 单一权威与字段建议

### 指标类

至少考虑：

- `id`
- `definition`
- `numerator`
- `denominator`
- `unit`
- `currency`
- `cost_scope`
- `tax_included`
- `attribution_window`
- `owner`
- `definition_ref`
- `source_ref`
- `registry_ref`
- `status`
- `last_verified`

### 对象类

至少考虑：

- canonical ID
- 平台原词
- 内部统一词
- 粒度
- alias
- 适用市场/渠道
- 来源与 `asof`

## 7. 跨场景迁移时必须重做

迁移到 VOC、供应链、客服、财务等场景时，不得直接复用案例数字。必须重新确认：

1. 权威数据源与真实消费者；
2. 指标限定词与业务 owner；
3. 外部动作和权限等级；
4. 可运行切片的能力问题；
5. 业务效果实验及样本量；
6. 维护投入与下线条件。

广告案例中的节点数、指标阈值、工时、提交比例、工具数量和 A/B 阈值都不是通用参数。

## 8. 证据等级

| 等级 | 可声称内容 |
|---|---|
| L0 未验证 | 假设、计划、待确认 |
| L1 本地只读 | 代码路径、静态结构、本地查询结果 |
| L2 fixture / dry-run | 门禁有效、离线行为可重复 |
| L3 生产只读 | 生产端点当前状态，不含写入授权 |
| L4 授权实跑 | 经批准的生产动作与真实业务结果 |

文档必须保留 `[事实]`、`[推断]`、`[待核实]` 等标记，不得把 L1/L2 写成生产效果。

## 9. 仓库内参考

- 广告场景正式方案：[`../architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md`](../architecture/ontology-ad-landing-registry-and-provenance-gate-stable.md)
- 广告场景 HTML：[`../architecture/ontology-ad-landing-registry-and-provenance-gate-stable.html`](../architecture/ontology-ad-landing-registry-and-provenance-gate-stable.html)
- 起步模板：[`templates/`](templates/)
- 方法论源材料：[`../knowledge/methodology-lightweight-ontology-v3.md`](../knowledge/methodology-lightweight-ontology-v3.md)
- 研究过程与反例：[`../knowledge/research/`](../knowledge/research/)
