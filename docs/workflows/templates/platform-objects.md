---
title: 平台对象映射表（起步工件，来自两仓真实词与字段名）
doc_type: analysis
module: lightweight-ontology
topic: platform-object-mapping-starter
status: stable
created: 2026-12-18
updated: 2026-12-18
owner: self
source: ai
---

# 平台对象映射表 · platform-objects.yaml

- [事实] `platform_term` 与 `internal_term` 全部是两仓 grep 到的原词/字段名，未自造 canonical 名。`ref` 为绝对路径:行号。
- [事实] 方案 §3 L2 的 canonical/alias 表要求「未知值 raise」；本表只做**记录**，不是归一函数、不改运行时行为。
- [推断] AD-Growth 的 `meta_csv_parser.py` 是唯一已实现的跨平台 CSV 字段归一实现（Meta 侧），其 canonical 列名单可作内部统一词候选；Amazon 侧 `amazon_ppc.py` 有自己的 `_COLUMN_ALIASES`，两者未合并。
- [事实] Google 与 TikTok 在两仓中**没有**广告对象层级（campaign/ad group/ad）的字段名，只有 SERP/素材/渠道层词；这些行按「对象粒度=待核实」显式留 TODO，不编造 `ad_group_id` 之类。

```yaml
# 文件: platform-objects.yaml
schema: platform-objects/v0
asof: 2026-12-18
grounding_note: >-
  [事实] grep 来源：AD-Growth/ad_growth/meta_csv_parser.py (COLUMN_PATTERNS 33 个 canonical 列名)、
  amazon_ppc.py (_COLUMN_ALIASES)、meta_preflight.py、budget_constitution.py、causal_incrementality.py、
  runtime_config.py、provider_clients.py、data_catalog.py、economics.py、decision_engine.py、kb_bridge.py、
  schema.py、AD-Agent/docs/knowledge/ad-agent-qa/glossary.md、
  graph/schema/terms.json、graph/schema/rules.json、cards/fundamentals/momcozy-internal-metrics.md。
  [事实] 未引入任何平台 API 文档或外部字段；ref 行号均经 grep 核对。
real_items_count: 46
mapping:
  # ---- Meta：三层对象 + 命名/UTM 宏 ----
  - platform: Meta
    granularity: Campaign
    platform_term: "campaign.name / campaign_name"
    internal_term: "campaign_name"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:62"
    note: "meta_preflight.py:223 生成 campaign_name；glossary.md:38 三层命名规范用 _ 分隔"
  - platform: Meta
    granularity: AdSet
    platform_term: "adset.name / adset_name"
    internal_term: "adset_name"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:56"
    note: "meta_preflight.py:22 ADSET_RE 约束 [BROAD|INT|LAL|RT]_..._(7d1d|1dClick)_B##；预算层 ABO→AdSet（meta_preflight.py:502）"
  - platform: Meta
    granularity: Ad
    platform_term: "ad.name / ad.id / ad_id"
    internal_term: "ad_id"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:41"
    note: "glossary.md:42 记 ad.id 为改名不变的防篡改主键；schema.py:103 AdRawRecord.ad_id"
  - platform: Meta
    granularity: Ad
    platform_term: "{{ad.id}} / {{campaign.name}} / {{adset.name}} / {{ad.name}}"
    internal_term: "dynamic_utm_params"
    ref: "AD-Growth/ad_growth/meta_preflight.py:235"
    note: "glossary.md:41 动态 UTM 参数；utm_medium=paid_social 固定（meta_preflight.py:236）"
  - platform: Meta
    granularity: 资金池标签
    platform_term: "[TEST] / [SCALE] / [RETARGET]"
    internal_term: "pool"
    ref: "AD-Growth/ad_growth/meta_preflight.py:152"
    note: "glossary.md:37 命名隔离（TEST/SCALE）"
  - platform: Meta
    granularity: 广告状态标签
    platform_term: "[TESTING] / [WINNER] / [HOLD]"
    internal_term: "ad_status"
    ref: "AD-Growth/ad_growth/meta_preflight.py:153"
    note: "glossary.md:40 [HOLD] 豁免标签"
  - platform: Meta
    granularity: 预算类型
    platform_term: "CBO / ABO / ASC"
    internal_term: "budget_type"
    ref: "AD-Growth/ad_growth/meta_preflight.py:158"
    note: "terms.json:18 ad:term:cbo；meta_preflight.py:502 CBO/ASC 预算在 Campaign 层"
  - platform: Meta
    granularity: 素材格式
    platform_term: "VID / IMG / CAR / DPA"
    internal_term: "creative_format"
    ref: "AD-Growth/ad_growth/meta_preflight.py:36"
    note: "schema.py:14 CreativeFormat；schema.py:121 AdLLMJudgement.creative_format"
  - platform: Meta
    granularity: 归因窗口 token
    platform_term: "7d1d / 1dClick"
    internal_term: "attribution_window"
    ref: "AD-Growth/ad_growth/meta_preflight.py:161"
    note: "写入 adset_name 的 attr_token（meta_preflight.py:191），不是指标口径声明"
  - platform: Meta
    granularity: 转化追踪
    platform_term: "Pixel / CAPI"
    internal_term: "purchase_eq"
    ref: "AD-Growth/ad_growth/parameter_schema.py:408"
    note: "glossary.md:63 CAPI；terms.json:7 ad:term:eq"
  - platform: Meta
    granularity: 人群/版位/自动化
    platform_term: "Lookalike / LAL / Advantage+ / Adv+ Audience / Spark Ads(跨平台)"
    internal_term: "audience_type"
    ref: "AD-Growth/ad_growth/meta_preflight.py:159"
    note: "glossary.md:49-51；方案 §7 明写平台定向词表保留原样、不可互换"
  - platform: Meta
    granularity: 指标列
    platform_term: "amount spent / spend / 花费"
    internal_term: "spend"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:74"
    note: "COLUMN_PATTERNS 的中英正则别名归一"
  - platform: Meta
    granularity: 指标列
    platform_term: "currency / 币种 / 货币 / 幣別"
    internal_term: "currency"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:68"
    note: "SUPPORTED_CURRENCIES = {USD, CNY, RMB, HKD, EUR, GBP, CAD, AUD}（meta_csv_parser.py:35）"
  - platform: Meta
    granularity: 指标列
    platform_term: "link_ctr / lpv / atc / ic / purchases / revenue"
    internal_term: "link_ctr, lpv, atc, ic, purchases, revenue"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:133"
    note: "其余列行号：lpv:145 / atc:152 / ic:160 / purchases:169 / revenue:189；parameter_schema.py 的对应阈值用 SUM(...) 口径"
  - platform: Meta
    granularity: SKU/渠道归属
    platform_term: "sku_code / channel"
    internal_term: "sku_code, channel"
    ref: "AD-Growth/ad_growth/meta_csv_parser.py:231"
    note: "channel 列行号 :237；sku_code 从 naming_blob 推断（meta_csv_parser.py:567-570）"

  # ---- Amazon：广告对象 + 搜索词报表 ----
  - platform: Amazon
    granularity: Campaign
    platform_term: "campaignname / 广告活动名称"
    internal_term: "campaign_name"
    ref: "AD-Growth/ad_growth/amazon_ppc.py:28"
  - platform: Amazon
    granularity: AdGroup
    platform_term: "adgroupname / 广告组名称"
    internal_term: "ad_group_name"
    ref: "AD-Growth/ad_growth/amazon_ppc.py:29"
    note: "与 Meta 的 adset_name 是不同内部词，amazon_ppc.py:143 单独取 row.get('ad_group_name')"
  - platform: Amazon
    granularity: Keyword/SearchTerm
    platform_term: "customersearchterm / searchterm / 客户搜索词 / 搜索词"
    internal_term: "search_term"
    ref: "AD-Growth/ad_growth/amazon_ppc.py:22"
  - platform: Amazon
    granularity: 匹配类型
    platform_term: "matchtype / 匹配类型"
    internal_term: "match_type"
    ref: "AD-Growth/ad_growth/amazon_ppc.py:31"
  - platform: Amazon
    granularity: 归因窗口列
    platform_term: "7daytotalsales / 14daytotalsales / 7daytotalorders / 14daytotalorders"
    internal_term: "sales, orders"
    ref: "AD-Growth/ad_growth/amazon_ppc.py:40"
    note: "7d 与 14d 两套列被折叠进同一内部词，口径未区分；TODO-confirm: 请数据 owner 确认应保留哪个窗口"
  - platform: Amazon
    granularity: 商品标识
    platform_term: "asin / sku / ASIN such as B0756FCPPN"
    internal_term: "sku_code, asin"
    ref: "AD-Growth/ad_growth/amazon_ppc.py:62"
    note: "provider_clients.py:363-368 的 DataForSEO Amazon ASIN endpoint；order_reconciler.py:140 亦按 asin 识别 Amazon 报表"
  - platform: Amazon
    granularity: 渠道键
    platform_term: "amazon_halo / amazon_ppc / Amazon_PPC"
    internal_term: "channel"
    ref: "AD-Growth/ad_growth/economics.py:33"
    note: "causal_incrementality.py:39 用 amazon_ppc；budget_constitution.py:139 用 Amazon_PPC；三处互不校验"
  - platform: Amazon
    granularity: 财务口径
    platform_term: "ACOS / 广告费率"
    internal_term: "amazon_target_roas"
    ref: "AD-Growth/ad_growth/parameter_schema.py:237"
    note: "ACOS≤25% <=> ROAS≥4.0；内部卡 :52 责任人为 Amazon 运营经理"
  - platform: Amazon
    granularity: 报告周期
    platform_term: "sample_amazon_search_terms_14d.csv / NEGATIVE_FREEZE_WINDOW_DAYS = 14"
    internal_term: "days"
    ref: "AD-Growth/ad_growth/omnichannel_service.py:69"
    note: "amazon_ppc.py:10 冻结窗口 14 天；不是广告归因窗口"

  # ---- TikTok：素材/渠道层，无广告对象层级字段 ----
  - platform: TikTok
    granularity: 广告素材（非投放层级）
    platform_term: "id / aweme_id / ad_archive_id"
    internal_term: "ad_id"
    ref: "AD-Growth/ad_growth/provider_clients.py:91"
    note: "provider_clients.py:66 的 Meta 侧则取 ad_archive_id；Creative Center 的 id 不是投放平台 ad id；TODO-confirm: 请数据 owner 确认是否可当作 ad_id"
  - platform: TikTok
    granularity: 素材授权格式
    platform_term: "Spark Ads / is_spark_ads / spark_ads"
    internal_term: "provider_raw_kind, creator_type"
    ref: "AD-Growth/ad_growth/provider_clients.py:89"
    note: "glossary.md:52 与 terms.json:20 ad:term:spark-ads"
  - platform: TikTok
    granularity: 素材来源
    platform_term: "tikhub_tiktok_creative_center / tikhub_creative_center_ad"
    internal_term: "provider_raw_kind"
    ref: "AD-Growth/ad_growth/provider_clients.py:102"
    note: "category_live_sources.py:199-215 同来源；days_active_basis 注明只是 material_create_time 代理、未核实活跃时长"
  - platform: TikTok
    granularity: 渠道/预算键
    platform_term: "tiktok_shop / TikTok_Shop / TikTok_UK_EU"
    internal_term: "channel"
    ref: "AD-Growth/ad_growth/causal_incrementality.py:38"
    note: "economics.py:24 用 tiktok_shop；budget_constitution.py:139,141 用 TikTok_Shop / TikTok_UK_EU"
  - platform: TikTok
    granularity: 全托管投放产品
    platform_term: "SPC / 放量投放"
    internal_term: "TODO-confirm: 请投放负责人确认是否需内部词（glossary.md:93 仅将 PMax/SPC/ASC 并列，无字段名）"
    ref: "AD-Agent/docs/knowledge/ad-agent-qa/glossary.md:93"
  - platform: TikTok
    granularity: 广告对象层级（Campaign/AdGroup/Ad）
    platform_term: "TODO-confirm: 两仓未 grep 到 TikTok 投放对象字段名，请投放负责人确认是否有导出源"
    internal_term: "TODO-confirm: 不编造映射"
    ref: "AD-Growth/ad_growth/provider_clients.py:91"

  # ---- Google：只有 SERP/搜索词层，无广告对象层级字段 ----
  - platform: Google
    granularity: Paid SERP 广告位
    platform_term: "monid_paid_google_serp / litescrape_serp / /google/ads"
    internal_term: "connector_id"
    ref: "AD-Growth/ad_growth/data_catalog.py:81"
    note: "provider_clients.py:291-297 的 Google paid ads helper；category_live_sources.py:27 MONID_CONTRACT='serpapi/google/ads/queryParams-v2'"
  - platform: Google
    granularity: 搜索词
    platform_term: "keyword / query / target_query"
    internal_term: "keyword, target_query"
    ref: "AD-Growth/ad_growth/provider_clients.py:346"
    note: "brand_bidding_guard.py:23 MOMCOZY_KEYWORD_TIERS；glossary.md:90 广泛匹配/智能匹配为 Google/百度专属"
  - platform: Google
    granularity: 免费数据源
    platform_term: "google_search_console"
    internal_term: "connector_id"
    ref: "AD-Growth/ad_growth/data_catalog.py:85"
  - platform: Google
    granularity: 预算键
    platform_term: "Google_Shopping / Google_EU"
    internal_term: "channel"
    ref: "AD-Growth/ad_growth/budget_constitution.py:139"
  - platform: Google
    granularity: 全托管投放产品
    platform_term: "PMax"
    internal_term: "TODO-confirm: 请投放负责人确认是否需内部词（glossary.md:93 仅并列标注）"
    ref: "AD-Agent/docs/knowledge/ad-agent-qa/glossary.md:93"
  - platform: Google
    granularity: 广告对象层级（Campaign/AdGroup/Ad）
    platform_term: "TODO-confirm: 两仓未 grep 到 Google Ads 导出字段名，请投放负责人确认"
    internal_term: "TODO-confirm: 不编造映射"
    ref: "AD-Growth/ad_growth/data_catalog.py:81"

  # ---- 跨仓内部统一词候选（不是平台对象） ----
  - platform: internal
    granularity: 渠道
    platform_term: "shopify_dtc / tiktok_shop / amazon_halo"
    internal_term: "channel"
    ref: "AD-Growth/ad_growth/economics.py:14"
    note: "economics.py:15-41 _get_channel_rules 三键；与 causal_incrementality.py:37-39 的 meta_scaling/amazon_ppc 及 meta_preflight.py:152 TEST/SCALE/RETARGET 是不同枚举，方案 §1.2 计为 3 套"
  - platform: internal
    granularity: 市场
    platform_term: "NA / EU"
    internal_term: "market"
    ref: "AD-Growth/ad_growth/budget_constitution.py:21"
    note: "compliance_gate.py:257 硬 raise；MARKET_PROFILES 含 currency/vat_included_pct/compliance_regime/default_sites"
  - platform: internal
    granularity: SKU 主键
    platform_term: "M9 / M5 / S12_PRO / AIR_1 / V2 / JELLY_BRA"
    internal_term: "sku_code"
    ref: "AD-Growth/ad_growth/runtime_config.py:28"
    note: "行号 28/41/54/66/80/92；economics.py:72、budget_constitution.py:260、kb_bridge.py:303 三处未知 SKU 静默回落不一致"
  - platform: internal
    granularity: 广告主键
    platform_term: "MC-002 / MC-001 / MC-008-TT"
    internal_term: "ad_id"
    ref: "AD-Growth/ad_growth/decision_engine.py:56"
    note: "与 Meta CSV 的 ad_id 同一内部词，取值域不同；decision_engine.py:28 dataclass 字段 ad_id"
  - platform: internal
    granularity: 渠道单元
    platform_term: "channel_id / 渠道单元"
    internal_term: "channel_id"
    ref: "AD-Growth/ad_growth/budget_constitution.py:511"
  - platform: internal
    granularity: 归因成熟度
    platform_term: "attribution_maturity_pct / attribution_maturity_hold"
    internal_term: "attribution_maturity_hold"
    ref: "AD-Growth/ad_growth/decision_engine.py:23"
    note: "rules.json:10 ad:rule:attribution-maturity；parameter_schema.py:453 g0_attribution_maturity_min_pct"
  - platform: internal
    granularity: 图谱类型词（AD-Agent 侧）
    platform_term: "ad:Competitor / ad:Product / ad:Symptom / ad:Action / ad:KnowledgeAsset"
    internal_term: "@type"
    ref: "AD-Growth/ad_growth/kb_bridge.py:442"
    note: "kb_bridge.py 节点用键 id；graph/tools/validate.py 读 n['@id']，键名不兼容（方案 §4.2）"
  - platform: internal
    granularity: 诊断层坐标系
    platform_term: "L0–L4 / G0–G8 / T0–T5"
    internal_term: "TODO-confirm: 三套坐标系不互换，请 knowledge owner 确认是否需要内部统一词"
    ref: "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json:14"
    note: "terms.json:14 disambiguation 明写勿混用；terms.json:15 的 T0–T5 与 S17 出价分层同名不同物"
  - platform: internal
    granularity: 口径指针
    platform_term: "ad:term:* / ad:rule:* / CONFLICTS#C*"
    internal_term: "registry_ref"
    ref: "AD-Agent/docs/knowledge/ad-agent-qa/graph/schema/terms.json:7"
    note: "terms.json 的 conflict_ref 字段（如 C1/C4/C5）；rules.json:7-23 共 17 条 ad:rule:*；方案 §3 L1 限定 registry_ref 三类语法"
  - platform: internal
    granularity: 责任方（仅渠道级，非逐指标）
    platform_term: "Amazon 运营经理 / 独立站运营经理 / TikTok 运营经理"
    internal_term: "负责人"
    ref: "AD-Agent/docs/knowledge/ad-agent-qa/cards/fundamentals/momcozy-internal-metrics.md:52"
    note: "行号 52/53/54；两仓无逐指标责任部门字段"

# TODO-confirm: 请投放负责人确认 TikTok / Google 是否真有广告对象层导出；无导出源就不建映射，
# 按方案 §7「平台对象粒度无法用单一三层模型覆盖、保留平台原样并列注不可互换」处理。
# TODO-confirm: 请数据 owner 确认 Amazon 7d/14d 两套 sales/orders 列折叠成一个内部词是否有意设计。
```

## 落盘说明（不是映射表内容）

- [事实] 代码块内为完整可落盘 YAML；`real_items_count: 46` 是 mapping 数组行数，由校验脚本核对。
- [事实] 所有 `ref` 指向两仓真实文件路径与行号，未引用外部平台文档。
