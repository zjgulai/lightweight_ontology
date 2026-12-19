<!-- AUTO-GENERATED VIA ./bin/ontokit blast-radius — DO NOT EDIT MANUALLY -->
# MVP Domain Static Blast-Radius Report (`ad_performance_attribution`)

# Blast Radius Report: `ceo_roas_green_min` (caliber)

- **Domain**: `ad_performance_attribution`
- **Risk Level**: `CRITICAL`
- **Direct Impact (4)**: gate_feishu_bot_kb_retriever, gate_trigger_hub_roas_check, policy_aggregate_roas_ratio_of_sums, policy_ceo_roas_green_min
- **Transitive Impact (4)**: gate_feishu_bot_kb_retriever, gate_trigger_hub_roas_check, policy_aggregate_roas_ratio_of_sums, policy_ceo_roas_green_min
- **Affected Action Gates**: gate_feishu_bot_kb_retriever, gate_trigger_hub_roas_check
- **Affected Surfaces**: bot_retriever:kb_bot.kb.KnowledgeBase._load_card_sections, patrol_cli:ad_growth.trigger_hub.synthesize_cross_domain_trigger_hub
- **Affected Conflict Bindings**: CONFLICTS#C19

## Affected Code Bindings
- `AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:41 (markdown_table_row=CONFLICTS#C19)`
- `AD-Agent/src/kb_bot/domain.py:41 (ast_func=StagePolicy.visible_in)`
- `AD-Agent/src/kb_bot/kb.py:101 (ast_func=_load_card_sections)`
- `AD-Growth/ad_growth/economics.py:45 (ast_func=compute_aggregate_roas)`
- `AD-Growth/ad_growth/parameter_schema.py:39 (ast_dict_key=PARAMETER_SCHEMA[key=ceo_roas_green_min])`
- `AD-Growth/ad_growth/trigger_hub.py:27 (ast_func=synthesize_cross_domain_trigger_hub)`

---

# Blast Radius Report: `tcpl_anchor_usd` (caliber)

- **Domain**: `ad_performance_attribution`
- **Risk Level**: `CRITICAL`
- **Direct Impact (4)**: gate_meta_preflight_campaign_guard, policy_tcpl_c24_formula_signoff, tcpl_constitution_step1_real_usd, tcpl_economics_target_roas_usd
- **Transitive Impact (5)**: gate_meta_preflight_campaign_guard, policy_tcpl_c24_formula_signoff, policy_unknown_sku_fail_closed, tcpl_constitution_step1_real_usd, tcpl_economics_target_roas_usd
- **Affected Action Gates**: gate_meta_preflight_campaign_guard
- **Affected Surfaces**: mcp_tool:mcp_core_ops_tools.compile_meta_preflight_and_rules
- **Affected Conflict Bindings**: CONFLICTS#C24

## Affected Code Bindings
- `AD-Agent/docs/knowledge/ad-agent-qa/CONFLICTS.md:46 (markdown_table_row=CONFLICTS#C24)`
- `AD-Growth/ad_growth/budget_constitution.py:223 (ast_func=calibrate_tcpl_three_step)`
- `AD-Growth/ad_growth/economics.py:65 (ast_func=evaluate_sku_economics_gate)`
- `AD-Growth/ad_growth/kb_bridge.py:295 (ast_func=_counter_sku_code)`
- `AD-Growth/ad_growth/mcp_core_ops_tools.py:65 (ast_func=register_core_ops_tools)`
- `AD-Growth/ad_growth/meta_preflight.py:148 (ast_func=build_and_validate_meta_preflight)`
- `AD-Growth/ad_growth/runtime_config.py:27 (ast_dict_key=DEFAULT_SKU_PROFILES["M9"])`

---

# Blast Radius Report: `policy_kb_hold_card_isolation` (policy)

- **Domain**: `ad_performance_attribution`
- **Risk Level**: `CRITICAL`
- **Direct Impact (1)**: gate_feishu_bot_kb_retriever
- **Transitive Impact (1)**: gate_feishu_bot_kb_retriever
- **Affected Action Gates**: gate_feishu_bot_kb_retriever
- **Affected Surfaces**: bot_retriever:kb_bot.kb.KnowledgeBase._load_card_sections
- **Affected Conflict Bindings**: ad:rule:hitl-gate

## Affected Code Bindings
- `AD-Agent/src/kb_bot/domain.py:41 (ast_func=StagePolicy.visible_in)`
- `AD-Agent/src/kb_bot/kb.py:101 (ast_func=_load_card_sections)`
- `AD-Agent/src/kb_ops/web/service.py:67 (ast_func=list_cards)`

---
