---
title: 术语与口径注册表（起步工件，从两仓 grep 提取）
doc_type: analysis
module: lightweight-ontology
topic: caliber-registry-starter
status: stable
created: 2026-12-18
updated: 2026-12-18
owner: self
source: ai
---

# 口径注册表 · registry-items.yaml

对外名「口径注册表 + 引用门禁」；本工件是 L5 registry.json 的起步输入，**不是**生成物、不是新真相源。
格式约定（方案主干 min-registry + agent-contract 收窄版）：

- `id`: 使用两仓真实存在的键名或节点 id，不自造词。
- `definition` / `numerator` / `denominator` / `unit` / `currency` / `tax_included` / `attribution_window` / `owner` / `definition_ref` / `source_ref` / `registry_ref` / `conflict_flags` 为必填键形状；值不可核对时填 `TODO-confirm: <要谁确认什么>`，不编造。
- `definition_ref`: 当前定义位置，格式 `绝对路径:行号`（真实 grep 结果）。
- `registry_ref`: 限 `ad:term:*` / `ad:rule:*` / `CONFLICTS#C*` 三类（方案 §3 L1），只引用不抄数值。
- `real_items_count`: 本文件 `items` 下真实条目数（人工核对：见 grounding_note）。
- `conflict_flags` 只写在代码/文档中能被指出的重复、双公式、指针错配；无证据写 `[]`。

```yaml
# 文件: registry-items.yaml（本注释块即文件内容；落盘时从下一个 ``` 之后复制到文件末尾）
schema: caliber-registry-items/v0
asof: 2026-12-18
grounding_note: >-
  [事实] 全部条目来自 AD-Growth/ad_growth/parameter_schema.py
  (43 键 AST 提取，每键带 key/unit/default/source/formula/caliber)、
  AD-Growth/ad_growth/economics.py、
  budget_constitution.py、trigger_hub.py、meta_preflight.py、meta_csv_parser.py、
  AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md、
  CONFLICTS.md (C1–C30 实测)、graph/schema/terms.json、graph/schema/rules.json 的 grep。
  [事实] unit/source/formula/caliber 逐字取自 parameter_schema.py；numerator/denominator 由 formula 与
  momcozy-internal-metrics.md 的表格文本切分，不是运行时字段。currency/tax_included/attribution_window/owner
  在两仓中多数没有逐指标声明，凡未直接 grep 到者标 TODO-confirm，未按市场/渠道推断。
real_items_count: 22
real_items_count_note: >-
  [事实] 22 = items 数组条目数（校验脚本 check_registry.py 以 len(items) 断言）：其中 21 条 id 为
  parameter_schema.py 的真实键名，1 条为 tcpl_anchor_usd（economics.py / meta_preflight.py 的真实字段名，
  双公式承载点）。另外 22 个 parameter_schema 键属于技术默认值/流程阈值而非投放指标，按方案
  「不把技术默认值收进业务口径」不纳入。
  [事实] 43 键中 43/43 带 formula+caliber+source+unit；22 条全部有 definition_ref。
items:
  - id: ceo_roas_green_min
    name: 广告支出回报率 ROAS（CEO 驾驶舱全口径绿灯线）
    definition: "Aggregate_ROAS = SUM(sales_amount) / SUM(ABS(total_ad_cost)) >= ceo_roas_green_min；全域及主力渠道健康绿灯门槛；严禁对单条 ROAS 求算术平均"
    numerator: "SUM(sales_amount)（销售额）"
    denominator: "SUM(ABS(total_ad_cost))（广告费绝对值；预算系统内广告费为负数支出，ETL 取绝对值）"
    unit: "x"
    currency: "RMB"
    tax_included: "TODO-confirm: 请 CEO 口径 owner 确认 SUM(sales_amount) 是否为含税销售额"
    attribution_window: "TODO-confirm: 请 CEO 口径 owner 确认 ROAS 考核的归因窗口；代码侧仅见日监控频率（频率=日，非窗口）"
    owner: "TODO-confirm: 请 CEO 口径 owner 确认责任方；两仓无逐指标责任部门字段（CONFLICTS C20 仅写『分子范围+币种+统计窗口不同』）"
    threshold: 4.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:39"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C19"
    conflict_flags:
      - "双口径并列：内部考核 4.0 vs 外部诊断参考 2.2–4.5x，C19 已裁决 2026-12-03 维持双口径，引用带限定词（AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:41）"
      - "同键不同口径：AD-Growth/ad_growth/trigger_hub.py:371 硬编码 platform_roas >= 4.0 未经 runtime_config"
      - "分母币种差一个数量级：AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:44 (C22)"
    extra_definition_refs:
      - "AD-Growth/ad_growth/economics.py:45"
      - "AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:35"
      - "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json:11"

  - id: ceo_roas_yellow_min
    name: ROAS 黄灯警戒线
    definition: "ROAS < ceo_roas_yellow_min -> RED_CRITICAL；介于黄灯线与绿灯线之间为黄色观察区"
    numerator: "SUM(sales_amount)"
    denominator: "SUM(ABS(total_ad_cost))"
    unit: "x"
    currency: "RMB"
    tax_included: "TODO-confirm: 同 ceo_roas_green_min，请 CEO 口径 owner 确认"
    attribution_window: "TODO-confirm: 请 CEO 口径 owner 确认"
    owner: "TODO-confirm: 请 CEO 口径 owner 确认"
    threshold: 3.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:54"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C19"
    conflict_flags: []

  - id: ceo_cac_ceiling_rmb
    name: 全口径新客 CAC 天花板
    definition: "CAC_RMB = (Ad_Spend + GTM_Spend) / New_Customers <= ceo_cac_ceiling_rmb；公司级新客获取成本上限（含广告费 + GTM 推广费）"
    numerator: "Ad_Spend + GTM_Spend（广告费 + GTM 推广费；达人寄样、素材制作与代理分摊）"
    denominator: "New_Customers（新客成交数）"
    unit: "RMB"
    currency: "RMB"
    tax_included: "TODO-confirm: 请 CEO 口径 owner 确认 GTM_Spend 是否含税"
    attribution_window: "TODO-confirm: 请 CEO 口径 owner 确认；内部卡标注监控频率=周（AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:38），非归因窗口"
    owner: "TODO-confirm: 请 CEO 口径 owner 确认责任部门"
    threshold: 150.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:69"
    source_ref: "momcozy-internal-metrics / C2"
    registry_ref: "CONFLICTS#C20"
    conflict_flags:
      - "指针错配：source 指向 C2，C2 实为『L4 细分诊断数据门槛』；CAC 口径裁决在 CONFLICTS.md:42 的 C20"
      - "与外部 USD CPA/CAC 分子范围+币种+统计窗口不同，不可直接换算比较（CONFLICTS.md:42）"
    extra_definition_refs:
      - "AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:38"
      - "AD-Growth/ad_growth/economics.py:96"

  - id: gtm_overhead_ratio
    name: CEO 全口径 GTM 推广附加费率
    definition: "Full_CAC_RMB = (Media_Spend_USD × (1 + gtm_overhead_ratio) × FX) / New_Customers；区分外部纯广告费 CPA 与 CEO 全口径 CAC"
    numerator: "GTM_Spend（达人寄样、素材制作与代理分摊等的加总，作为分子加项）"
    denominator: "Media_Spend_USD（加项基准）；CAC 分母为 New_Customers"
    unit: "比例(0-1)"
    currency: "USD→RMB（经 usd_to_rmb_fx）"
    tax_included: "TODO-confirm: 请 CEO 口径 owner 确认 GTM 费用是否含税"
    attribution_window: "TODO-confirm: 请数据/BI owner 确认"
    owner: "TODO-confirm: 请 CEO 口径 owner 确认"
    threshold: 0.12
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:24"
    source_ref: "momcozy-internal-metrics / C18"
    registry_ref: "CONFLICTS#C18"
    conflict_flags:
      - "C18 是『营销预算占营收%』口径，与 GTM 附加费率非同一比值（AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:40）"
    extra_definition_refs:
      - "AD-Growth/ad_growth/economics.py:77"

  - id: usd_to_rmb_fx
    name: 美元兑人民币结算汇率
    definition: "Spend_RMB = Spend_USD × usd_to_rmb_fx ; Spend_USD = Spend_CNY / usd_to_rmb_fx；用于 Meta 平台执行口径（USD 纯媒体费）与 CEO 驾驶舱全口径（RMB 含 GTM 费）跨币种对账"
    numerator: "RMB（Spend_RMB）"
    denominator: "USD（Spend_USD）"
    unit: "RMB/USD"
    currency: "CNY/USD"
    tax_included: "不适用（汇率）"
    attribution_window: "不适用（汇率）"
    owner: "TODO-confirm: 请财务 owner 确认 FX 责任方与结算日"
    threshold: 7.20
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:9"
    source_ref: "CONFLICTS.md (C2/C18)"
    registry_ref: "CONFLICTS#C22"
    conflict_flags:
      - "重复字面量：AD-Growth/ad_growth/economics.py:8 USD_TO_RMB_FX = 7.20（导出默认别名，非读取点）"
      - "C22 即 ROAS 分母推广费 vs 纯广告费 × 币种口径差（AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:44）"

  - id: ceo_ltv_min_rmb
    name: 180 天用户生命周期价值 LTV 基准
    definition: "SKU_180d_LTV_RMB >= ceo_ltv_min_rmb；简化=年均消费额×毛利率×平均年限，需 CRM 建模"
    numerator: "客单价×购买频次×毛利率×生命周期（年）"
    denominator: "不适用（乘积型）"
    unit: "RMB"
    currency: "RMB"
    tax_included: "TODO-confirm: 请 CRM/BP owner 确认客单价是否含税"
    attribution_window: "180 天（LTV 生命周期，非广告归因窗口）"
    owner: "TODO-confirm: 请 CRM/BP owner 确认；两仓仅写『LTV 需 CRM 建模，预算系统无此字段』"
    threshold: 600.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:84"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C20"
    conflict_flags: []
    extra_definition_refs:
      - "AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:39"

  - id: ceo_ltv_cac_min_ratio
    name: LTV / CAC 最低倍数
    definition: "LTV_to_CAC = Expected_180d_LTV_RMB / Full_CAC_RMB >= ceo_ltv_cac_min_ratio；仅当 LTV 达标且 LTV/CAC ≥ 此倍数时允许引流款执行低首单 ROAS 策略"
    numerator: "Expected_180d_LTV_RMB（含 amazon_halo_multiplier 的派生版本见 economics.py:100）"
    denominator: "Full_CAC_RMB"
    unit: "x"
    currency: "RMB/RMB"
    tax_included: "TODO-confirm: 随 LTV 与 CAC 各自口径，请 CEO 口径 owner 确认"
    attribution_window: "180 天（LTV 生命周期，非广告归因窗口）"
    owner: "TODO-confirm: 请 CEO 口径 owner 确认"
    threshold: 3.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:99"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C20"
    conflict_flags:
      - "LTV credit 另一处使用同一 3.0 阈值但独立实现：AD-Growth/ad_growth/budget_constitution.py:287"
    extra_definition_refs:
      - "AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:40"

  - id: shopify_target_roas
    name: Shopify DTC 目标考核 ROAS
    definition: "TCPL_USD = Effective_AOV_USD / shopify_target_roas；独立站 Meta 付费流量主力款的目标 ROAS，用于反推非引流 SKU 的目标获客成本锚点 TCPL"
    numerator: "销售额（同 ROAS 口径）"
    denominator: "广告花费（同 ROAS 口径）"
    unit: "x"
    currency: "USD（Effective_AOV_USD 口径，AD-Growth/ad_growth/economics.py:83）"
    tax_included: "TODO-confirm: 请 DTC 财务 owner 确认 AOV 是否含税；budget_constitution.py:9-10 仅说明 EU 剥 VAT、NA 保 pre-tax USD"
    attribution_window: "TODO-confirm: 请投放负责人确认；AD-Growth/ad_growth/meta_preflight.py:161 的 attribution_window 默认 7d1d 为命名 token，非本指标定义"
    owner: "独立站运营经理（AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:53）"
    threshold: 4.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:117"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C19"
    conflict_flags:
      - "渠道基准冲突：字典渠道基准 Shopify ROAS 3.0 vs 本目标 4.0（内部卡 :56 写渠道基准 3.0）"
      - "TCPL 双公式之一：AD-Growth/ad_growth/economics.py:91 用 effective_aov_usd / target_roas"

  - id: shopify_stop_loss_roas_2d
    name: Shopify 单广告执行止血 ROAS 线
    definition: "IF days >= 7 AND spend >= 1.5*TCPL AND ROAS < shopify_stop_loss_roas_2d -> P0_2D_ROAS_STOPLOSS；与内部 4.0 考核口径隔离"
    numerator: "广告收入"
    denominator: "广告花费"
    unit: "x"
    currency: "USD"
    tax_included: "TODO-confirm: 请 DTC 财务 owner 确认"
    attribution_window: "2D / 连续 2-3 天（CONFLICTS.md:37 C15；触发条件另含 days>=7）"
    owner: "TODO-confirm: 请投放负责人确认外部执行止血口径责任方"
    threshold: 0.70
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:132"
    source_ref: "CONFLICTS.md C1 (外部执行止血口径)"
    registry_ref: "CONFLICTS#C15"
    conflict_flags:
      - "指针错配：source 指向 C1（EQ P0 阈值），止血线实为 CONFLICTS.md:37 的 C15"
      - "已核实错值：C15 声明『<0.7x（盈亏平衡×0.7）』为派生量，代码取绝对常量 0.70；内部卡 :56 记 M9 盈亏平衡 ROAS 应≈1.25"
      - "消费点 AD-Growth/ad_growth/decision_engine.py:286 经 caliber_exec_usd.ad_stop_loss_roas_2d"
    extra_definition_refs:
      - "AD-Growth/ad_growth/economics.py:18"

  - id: shopify_min_margin_pct
    name: Shopify 渠道最低净毛利红线
    definition: "Effective_Margin% = Base_Margin% - Discount% >= shopify_min_margin_pct；独立站扣除折扣后允许的最低产品毛利率"
    numerator: "毛利（Base_Margin% - Discount% 的百分比口径）"
    denominator: "销售额（毛利率隐含分母）"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "TODO-confirm: 请 DTC 财务 owner 确认 Base_Margin% 是否含税"
    attribution_window: "不适用（毛利比率，非广告归因）"
    owner: "独立站运营经理（AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:53）"
    threshold: 40.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:147"
    source_ref: "paid-media-strategy"
    registry_ref: "CONFLICTS#C21"
    conflict_flags:
      - "source 指向 brain/skills/paid-media-strategy，其 35% 语境是受众渗透率而非毛利率（AD-Agent/brain/skills/paid-media-strategy/SKILL.md:20）"
      - "同类错配 AD-Growth/ad_growth/parameter_schema.py:227 amazon_min_margin_pct 同 source"

  - id: tiktok_target_roas
    name: TikTok Shop 整改目标 ROAS
    definition: "TCPL_TT_USD = Effective_AOV_USD / tiktok_target_roas；针对 TikTok 现状（ROAS 6.2 / 毛利 16.7%）设定的 OGSM 盈利整改目标"
    numerator: "销售额"
    denominator: "广告花费"
    unit: "x"
    currency: "USD（Effective_AOV_USD 口径）"
    tax_included: "TODO-confirm: 请 TikTok 渠道财务 owner 确认"
    attribution_window: "TODO-confirm: 请 TikTok 投放负责人确认；内部卡 :54 写监控频率=周，非归因窗口"
    owner: "TikTok 运营经理（AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:54）"
    threshold: 8.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:162"
    source_ref: "momcozy-internal-metrics (TT问题渠道OGSM)"
    registry_ref: "CONFLICTS#C21"
    conflict_flags:
      - "渠道双口径：字典渠道基准 TikTok ROAS 2.5（现状参考线）vs OGSM 整改目标 8.0，C21 已裁决维持双口径并列（AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:56）"
      - "与 S107 会议口径 ROS 8–10 不一致，见 CONFLICTS C28"

  - id: tiktok_stop_loss_roas_2d
    name: TikTok 单广告止血 ROAS 线
    definition: "IF channel=='tiktok_shop' AND spend >= 1.5*TCPL AND ROAS < tiktok_stop_loss_roas_2d -> Pause；TikTok 高佣金低毛利结构下的强制执行止血底线"
    numerator: "广告收入"
    denominator: "广告花费"
    unit: "x"
    currency: "USD"
    tax_included: "TODO-confirm: 请 TikTok 渠道财务 owner 确认"
    attribution_window: "TODO-confirm: 请 TikTok 投放负责人确认（键名含 2d，仓内无显式窗口声明）"
    owner: "TikTok 运营经理（内部卡 :54）"
    threshold: 1.20
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:177"
    source_ref: "TikTok OGSM Turnaround"
    registry_ref: "CONFLICTS#C21"
    conflict_flags: []

  - id: tiktok_min_margin_pct
    name: TikTok Shop 净毛利硬红线
    definition: "TT_Net_Margin% - Discount% < tiktok_min_margin_pct -> MARGIN_REDLINE_LOCK；扣除达人佣金与活动折扣后的净毛利红线"
    numerator: "净毛利（已扣达人佣金、活动折扣）"
    denominator: "销售额（净毛利率隐含分母）"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "TODO-confirm: 请 TikTok 渠道财务 owner 确认"
    attribution_window: "不适用（毛利比率，非广告归因）"
    owner: "TikTok 运营经理（内部卡 :54 写毛利率≥20%）"
    threshold: 20.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:192"
    source_ref: "momcozy-internal-metrics (16.7% -> >=20%)"
    registry_ref: "CONFLICTS#C21"
    conflict_flags: []
    extra_definition_refs:
      - "AD-Growth/ad_growth/economics.py:81"

  - id: amazon_stop_loss_roas_2d
    name: Amazon 单广告止血 ROAS 线
    definition: "IF channel=='amazon_halo' AND spend >= stoploss_spend_tcpl_mult*TCPL AND ROAS < amazon_stop_loss_roas_2d -> Pause；与 ACOS 考核口径分离"
    numerator: "广告收入"
    denominator: "广告花费"
    unit: "x"
    currency: "USD"
    tax_included: "TODO-confirm: 请 Amazon 渠道财务 owner 确认"
    attribution_window: "TODO-confirm: 请 Amazon 投放负责人确认；amazon_ppc.py:40-41 同时接受 7daytotalsales / 14daytotalsales 为 sales，未声明统一窗口"
    owner: "Amazon 运营经理（AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:52）"
    threshold: 1.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:207"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C21"
    conflict_flags: []

  - id: amazon_min_margin_pct
    name: Amazon 渠道最低毛利红线
    definition: "Amazon_Effective_Margin% >= amazon_min_margin_pct；扣除平台佣金、促销与物流分摊后的最低毛利率"
    numerator: "毛利（已扣平台佣金、促销、物流分摊）"
    denominator: "销售额（毛利率隐含分母）"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "TODO-confirm: 请 Amazon 渠道财务 owner 确认"
    attribution_window: "不适用（毛利比率，非广告归因）"
    owner: "Amazon 运营经理（内部卡 :52）"
    threshold: 35.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:222"
    source_ref: "paid-media-strategy"
    registry_ref: "CONFLICTS#C21"
    conflict_flags:
      - "source 指向 brain/skills/paid-media-strategy，其 35% 语境是受众渗透率而非毛利率（SKILL.md:20）"

  - id: amazon_target_roas
    name: Amazon 站内外考核 ROAS / ACOS 反向口径
    definition: "ACOS = 1 / ROAS <= 25% <=> ROAS >= amazon_target_roas（1 / 0.25 = 4.0）；ACOS 原定义 广告费 / 销售额 ×100%"
    numerator: "销售额（ROAS）；广告费（ACOS）"
    denominator: "广告花费（ROAS）；销售额（ACOS）"
    unit: "x"
    currency: "TODO-confirm: 请 Amazon 渠道财务 owner 确认 ACOS/ROAS 的结算币种"
    tax_included: "TODO-confirm: 请 Amazon 渠道财务 owner 确认销售额是否含税"
    attribution_window: "TODO-confirm: 请 Amazon 投放负责人确认；字典渠道基准 Amazon ROAS 4.0 / ACOS 25%（内部卡 :56）"
    owner: "Amazon 运营经理（内部卡 :52）"
    threshold: 4.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:237"
    source_ref: "momcozy-internal-metrics"
    registry_ref: "CONFLICTS#C19"
    conflict_flags:
      - "同名反向重复口径：ACOS 与广告费率都是 广告费/销售额×100%，广告费率 Amazon 15–20% ≈ ROAS>5 与绿灯 4.0 并存，C21 已裁决刻意维持双口径（内部卡 :37, :45）"
    extra_definition_refs:
      - "AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:36"

  - id: tcpl_anchor_usd
    name: 目标获客成本锚点 TCPL（两公式并存）
    definition: "公式 A（economics.py:88-91）：引流款 min(effective_aov_usd × effective_margin_pct/100, max_cac_rmb_ceo/fx)，否则 effective_aov_usd / ch['target_roas']；公式 B（budget_constitution.py:277-279）：step1_real_tcpl = effective_aov × allowable_margin，allowable_margin = max(0.02, gm - net_m)"
    numerator: "Effective_AOV_USD × 毛利率允许份额（或 Effective_AOV_USD）"
    denominator: "1（公式 A/B 乘积型）或 target_roas（公式 A 的引流款分支）"
    unit: "USD"
    currency: "USD（公式 B 经 MARKET_PROFILES fx_from_usd 可转 EUR：budget_constitution.py:263）"
    tax_included: "EU 剥 VAT-OSS（budget_constitution.py:270-271 net_of_tax_aov），NA pre-tax USD（budget_constitution.py:9）"
    attribution_window: "公式 B 用 under_attribution_rate_pct 校正（budget_constitution.py:230-234, :281-284），不是归因窗口；TODO-confirm: 请投放负责人确认归因窗口"
    owner: "TODO-confirm: 请投放负责人与 DTC 财务 owner 确认 TCPL 唯一 owner"
    threshold: "TODO-confirm: 无单一默认值；两公式同 SKU/市场输入下取值不同，请业务裁决改名分流（方案 §4.2 TCPL 改名项）"
    definition_ref: "AD-Growth/ad_growth/economics.py:88"
    source_ref: "CONFLICTS.md C24 (目标 ROAS / TCPL 倒推公式)"
    registry_ref: "CONFLICTS#C24"
    conflict_flags:
      - "已核实双公式错值：economics.py:88-91 与 budget_constitution.py:277-279 对同 SKU/市场得不同值；meta_preflight.py:216 用后者写进 Meta Campaign 名与自动化规则"
      - "有效 AOV 定义不一致：内部卡 :35 附近用退款率/折扣率表述，economics.py:83 用 proposed_discount_pct，budget_constitution.py:274 用 refund_rate_pct"
      - "静默回落：economics.py:72 未知 SKU 回落 M9，budget_constitution.py:260 回落 M5，kb_bridge.py:303 亦回落 M5"
    extra_definition_refs:
      - "AD-Growth/ad_growth/budget_constitution.py:277"
      - "AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:46"
      - "AD-Agent/docs/knowledge/ad-agent-qa/glossary.md:39"

  - id: g5_link_ctr_min_pct
    name: G5 销售目标链接点击率（Link CTR）基准
    definition: "Link_CTR = (SUM(Link_Clicks) / SUM(Impressions)) × 100% >= g5_link_ctr_min_pct；严格链接点击率主口径（区别于包含点赞评论的 3%-7% 全点击率）"
    numerator: "SUM(Link_Clicks)"
    denominator: "SUM(Impressions)"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "不适用（比率）"
    attribution_window: "不适用（点击率，非转化归因窗口）"
    owner: "TODO-confirm: 请投放负责人确认 Link CTR 口径责任方"
    threshold: 0.8
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:513"
    source_ref: "meta-diagnosis-metrics / CONFLICTS C3"
    registry_ref: "CONFLICTS#C4"
    conflict_flags:
      - "指针错配：source 指向 C3（样本量/学习期分档），CTR 基准线裁决在 CONFLICTS.md:26 的 C4"
      - "双口径：S4 链接/素材级 ≥0.8% vs S7 账户级聚合 3–7%，C4 已裁决业务主口径为链接/素材级（CONFLICTS.md:26）"
    extra_definition_refs:
      - "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json:8"
      - "AD-Growth/ad_growth/meta_csv_parser.py:41"

  - id: l0_purchase_eq_halt_min
    name: G1 Purchase 事件质量 EQ 熔断底线
    definition: "IF purchase_eq < l0_purchase_eq_halt_min -> P0_HALT_FROZEN；CAPI/Pixel 购买事件匹配质量分（健康 ≥8.0）"
    numerator: "Pixel/CAPI 回传数据与广告归因匹配度（评分，非除法比值）"
    denominator: "不适用（评分）"
    unit: "分(0-10)"
    currency: "不适用"
    tax_included: "不适用"
    attribution_window: "不适用（事件质量分）"
    owner: "TODO-confirm: 请追踪/数据 owner 确认 EQ 责任方"
    threshold: 4.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:408"
    source_ref: "meta-diagnosis-metrics / eq-primary"
    registry_ref: "CONFLICTS#C1"
    conflict_flags:
      - "同一 C1 双阈值：S4/S7 EQ<4=P0 vs S6 G 树 EQ<6→P0（CONFLICTS.md:23）；terms.json:7 与 rules.json:13 均要求引用带口径"
      - "与 trigger_hub.py:371 的 4.0 是不同量（platform_roas），勿混"

  - id: g5_hook_3s_min_pct
    name: G5 视频前 3 秒播放率（Hook Rate）基准
    definition: "Hook_3s_Rate = (SUM(3s_Video_Plays) / SUM(Impressions)) × 100% >= g5_hook_3s_min_pct"
    numerator: "SUM(3s_Video_Plays)（CSV 列 plays_3s / hook_3s_rate，meta_csv_parser.py:41）"
    denominator: "SUM(Impressions)"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "不适用（比率）"
    attribution_window: "不适用（播放率）"
    owner: "TODO-confirm: 请素材/投放负责人确认"
    threshold: 25.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:498"
    source_ref: "meta-diagnosis-metrics (L3 Creative)"
    registry_ref: "ad:term:g0-g8"
    conflict_flags: []

  - id: g6_lpv_rate_min_pct
    name: G6 落地页到达率（LPV / Link Click）底线
    definition: "LPV_Rate = (SUM(Landing_Page_Views) / SUM(Link_Clicks)) × 100% >= g6_lpv_rate_min_pct"
    numerator: "SUM(Landing_Page_Views)（CSV 列 lpv）"
    denominator: "SUM(Link_Clicks)"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "不适用（比率）"
    attribution_window: "不适用（到达率）"
    owner: "TODO-confirm: 请落地页/技术 owner 确认"
    threshold: 70.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:573"
    source_ref: "meta-diagnosis-metrics (L4 Landing Page)"
    registry_ref: "ad:term:arrv-rate"
    conflict_flags: []

  - id: g6_atc_rate_min_pct
    name: G6 加购率（ATC / LPV）意向底线
    definition: "ATC_Rate = SUM(Adds_To_Cart)/SUM(Landing_Page_Views) × 100% >= g6_atc_rate_min_pct"
    numerator: "SUM(Adds_To_Cart)（CSV 列 atc）"
    denominator: "SUM(Landing_Page_Views)（CSV 列 lpv）"
    unit: "%"
    currency: "不适用（比率）"
    tax_included: "不适用（比率）"
    attribution_window: "不适用（漏斗比率）"
    owner: "TODO-confirm: 请落地页/技术 owner 确认"
    threshold: 3.0
    definition_ref: "AD-Growth/ad_growth/parameter_schema.py:588"
    source_ref: "meta-diagnosis-metrics"
    registry_ref: "ad:term:l0-l4"
    conflict_flags: []

# TODO-confirm: 请 CEO 口径 owner 确认 currency/tax_included/attribution_window/owner 四个字段的逐指标取值；
# 本工件只接受可核对事实，未 grep 到的字段一律留 TODO，不按市场/渠道推断。
# TODO-confirm: 请工程师确认是否把另外 22 个技术默认值/流程阈值键（parameter_schema.py 中
# scaling_budget_ratio / tcpl_slot_window_days / graduation_* / cooldown_min_hours / stream_pace_ms 等）纳入 L5；
# 方案 §7 不建清单明确「timeout/ttl/hop/limit 类技术默认值不收进业务口径」。
```

## 落盘说明（不是注册表内容）

- [事实] 上代码块内是完整可落盘的 YAML；本文件同时保留 Markdown 元信息头。
- [事实] `registry_ref` 的 C 编号全部经 CONFLICTS.md C1–C30 实测存在；`ad:term:*` 引用经 terms.json 实测存在。
- [推断] `real_items_count: 22` 是起步切片，不是两仓指标全集；43 键中另外 19 个键按方案属技术默认值，未纳入。
- [事实] 本工件未向两仓写入任何内容，未新增运行时依赖。
