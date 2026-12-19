<!-- AUTO-GENERATED VIA ./bin/ontokit blast-radius — DO NOT EDIT MANUALLY -->
# Domain Static Blast-Radius Report (`omnichannel_margin_inventory`)

# Blast Radius Report: `policy_inventory_90pct_sku_reroute_to_m5` (policy)

- **Domain**: `omnichannel_margin_inventory`
- **Risk Level**: `CRITICAL`
- **Direct Impact (9)**: caliber_available_inventory_watermark_pct, caliber_eu_vat_stripped_effective_margin_pct, caliber_poaching_raw_commission_capacity_pct, gate_analyze_competitor_affiliate_landscape, gate_omnichannel_sku_profit_and_inventory, gate_poaching_counter_offer_approval, policy_eu_19pct_vat_stripping_rule, policy_net_contribution_20pct_hard_floor, policy_raw_capacity_5pct_commission_hard_reject
- **Transitive Impact (12)**: caliber_available_inventory_watermark_pct, caliber_creator_retained_net_contribution_pct, caliber_eu_vat_stripped_effective_margin_pct, caliber_na_pre_tax_gross_margin_pct, caliber_poaching_raw_commission_capacity_pct, gate_analyze_competitor_affiliate_landscape, gate_omnichannel_sku_profit_and_inventory, gate_poaching_counter_offer_approval, policy_c24_target_roas_margin_unification_hold, policy_eu_19pct_vat_stripping_rule, policy_net_contribution_20pct_hard_floor, policy_raw_capacity_5pct_commission_hard_reject
- **Affected Action Gates**: gate_analyze_competitor_affiliate_landscape, gate_omnichannel_sku_profit_and_inventory, gate_poaching_counter_offer_approval
- **Affected Surfaces**: mcp_tool:brand_aff_mcp_tools.analyze_competitor_affiliate_landscape, mcp_tool:brand_aff_mcp_tools.plan_momcozy_affiliate_poaching_counter_offer, mcp_tool:mcp_intel_admin_tools.check_sku_profit_and_inventory_gate
- **Affected Conflict Bindings**: CONFLICTS#C21, CONFLICTS#C24

## Affected Code Bindings
- `AD-Growth/ad_growth/brand_aff_mcp_tools.py:79 (ast_func=register_brand_aff_mcp_tools)`
- `AD-Growth/ad_growth/competitor_affiliate_intel.py:166 (ast_func=build_poaching_watchlist)`
- `AD-Growth/ad_growth/competitor_affiliate_intel.py:197 (ast_func=analyze_competitor_touchpoints)`
- `AD-Growth/ad_growth/competitor_affiliate_intel.py:256 (ast_func=plan_momcozy_affiliate_poaching_counter_offer)`
- `AD-Growth/ad_growth/creator_affiliate.py:99 (ast_func=evaluate_creator_affiliate_rows)`
- `AD-Growth/ad_growth/economics.py:65 (ast_func=evaluate_sku_economics_gate)`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:87 (ast_dict_key=TOOL_METADATA["analyze_competitor_affiliate_landscape"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:91 (ast_dict_key=TOOL_METADATA["plan_momcozy_affiliate_poaching_counter_offer"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:95 (ast_dict_key=TOOL_METADATA["check_sku_profit_and_inventory_gate"])`
- `AD-Growth/ad_growth/mcp_intel_admin_tools.py:63 (ast_func=register_intel_admin_tools)`
- `AD-Growth/ad_growth/parameter_schema.py:147 (ast_dict_key=PARAMETER_SCHEMA[key=shopify_min_margin_pct])`
- `AD-Growth/ad_growth/parameter_schema.py:192 (ast_dict_key=PARAMETER_SCHEMA[key=tiktok_min_margin_pct])`
- `AD-Growth/ad_growth/parameter_schema.py:252 (ast_dict_key=PARAMETER_SCHEMA[key=min_inventory_safe_pct])`
- `AD-Growth/ad_growth/poach_offer_inputs.py:26 (ast_func=sku_route)`

---

# Blast Radius Report: `caliber_poaching_raw_commission_capacity_pct` (caliber)

- **Domain**: `omnichannel_margin_inventory`
- **Risk Level**: `CRITICAL`
- **Direct Impact (7)**: caliber_eu_vat_stripped_effective_margin_pct, gate_analyze_competitor_affiliate_landscape, gate_poaching_counter_offer_approval, policy_eu_19pct_vat_stripping_rule, policy_inventory_90pct_sku_reroute_to_m5, policy_net_contribution_20pct_hard_floor, policy_raw_capacity_5pct_commission_hard_reject
- **Transitive Impact (12)**: caliber_available_inventory_watermark_pct, caliber_creator_retained_net_contribution_pct, caliber_eu_vat_stripped_effective_margin_pct, caliber_na_pre_tax_gross_margin_pct, gate_analyze_competitor_affiliate_landscape, gate_omnichannel_sku_profit_and_inventory, gate_poaching_counter_offer_approval, policy_c24_target_roas_margin_unification_hold, policy_eu_19pct_vat_stripping_rule, policy_inventory_90pct_sku_reroute_to_m5, policy_net_contribution_20pct_hard_floor, policy_raw_capacity_5pct_commission_hard_reject
- **Affected Action Gates**: gate_analyze_competitor_affiliate_landscape, gate_omnichannel_sku_profit_and_inventory, gate_poaching_counter_offer_approval
- **Affected Surfaces**: mcp_tool:brand_aff_mcp_tools.analyze_competitor_affiliate_landscape, mcp_tool:brand_aff_mcp_tools.plan_momcozy_affiliate_poaching_counter_offer, mcp_tool:mcp_intel_admin_tools.check_sku_profit_and_inventory_gate
- **Affected Conflict Bindings**: CONFLICTS#C21, CONFLICTS#C24

## Affected Code Bindings
- `AD-Growth/ad_growth/brand_aff_mcp_tools.py:79 (ast_func=register_brand_aff_mcp_tools)`
- `AD-Growth/ad_growth/competitor_affiliate_intel.py:166 (ast_func=build_poaching_watchlist)`
- `AD-Growth/ad_growth/competitor_affiliate_intel.py:197 (ast_func=analyze_competitor_touchpoints)`
- `AD-Growth/ad_growth/competitor_affiliate_intel.py:256 (ast_func=plan_momcozy_affiliate_poaching_counter_offer)`
- `AD-Growth/ad_growth/creator_affiliate.py:99 (ast_func=evaluate_creator_affiliate_rows)`
- `AD-Growth/ad_growth/economics.py:65 (ast_func=evaluate_sku_economics_gate)`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:87 (ast_dict_key=TOOL_METADATA["analyze_competitor_affiliate_landscape"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:91 (ast_dict_key=TOOL_METADATA["plan_momcozy_affiliate_poaching_counter_offer"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:95 (ast_dict_key=TOOL_METADATA["check_sku_profit_and_inventory_gate"])`
- `AD-Growth/ad_growth/mcp_intel_admin_tools.py:63 (ast_func=register_intel_admin_tools)`
- `AD-Growth/ad_growth/parameter_schema.py:147 (ast_dict_key=PARAMETER_SCHEMA[key=shopify_min_margin_pct])`
- `AD-Growth/ad_growth/parameter_schema.py:192 (ast_dict_key=PARAMETER_SCHEMA[key=tiktok_min_margin_pct])`
- `AD-Growth/ad_growth/parameter_schema.py:252 (ast_dict_key=PARAMETER_SCHEMA[key=min_inventory_safe_pct])`
- `AD-Growth/ad_growth/poach_offer_inputs.py:26 (ast_func=sku_route)`

---
