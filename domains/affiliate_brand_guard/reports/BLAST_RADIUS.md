<!-- AUTO-GENERATED VIA ./bin/ontokit blast-radius — DO NOT EDIT MANUALLY -->
# Domain Static Blast-Radius Report (`affiliate_brand_guard`)

# Blast Radius Report: `policy_official_whitelist_domains_lock` (policy)

- **Domain**: `affiliate_brand_guard`
- **Risk Level**: `CRITICAL`
- **Direct Impact (2)**: gate_scan_offsite_brand_bidding, gate_v6_clawback_enforcement_evidence_pack
- **Transitive Impact (2)**: gate_scan_offsite_brand_bidding, gate_v6_clawback_enforcement_evidence_pack
- **Affected Action Gates**: gate_scan_offsite_brand_bidding, gate_v6_clawback_enforcement_evidence_pack
- **Affected Surfaces**: mcp_tool:brand_aff_mcp_tools.scan_offsite_brand_bidding_violations, mcp_tool:brand_bidding_guard.build_enforcement_document
- **Affected Conflict Bindings**: CONFLICTS#C14

## Affected Code Bindings
- `AD-Growth/ad_growth/brand_aff_mcp_tools.py:79 (ast_func=register_brand_aff_mcp_tools)`
- `AD-Growth/ad_growth/brand_bidding_guard.py (ast_func=export_v6_clawback_evidence_bundle)`
- `AD-Growth/ad_growth/brand_bidding_guard.py:172 (ast_func=build_enforcement_document)`
- `AD-Growth/ad_growth/brand_bidding_guard.py:29 (ast_dict_key=OFFICIAL_WHITELIST_DOMAINS["SELF_OFFICIAL"])`
- `AD-Growth/ad_growth/brand_bidding_guard.py:30 (ast_dict_key=OFFICIAL_WHITELIST_DOMAINS["AUTHORIZED_PARTNER"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:96 (ast_dict_key=TOOL_METADATA["scan_offsite_brand_bidding_violations"])`

---

# Blast Radius Report: `policy_default_zero_cost_safety_lock` (policy)

- **Domain**: `affiliate_brand_guard`
- **Risk Level**: `CRITICAL`
- **Direct Impact (2)**: gate_monid_live_brand_bidding_serp_sweep, gate_scan_offsite_brand_bidding
- **Transitive Impact (2)**: gate_monid_live_brand_bidding_serp_sweep, gate_scan_offsite_brand_bidding
- **Affected Action Gates**: gate_monid_live_brand_bidding_serp_sweep, gate_scan_offsite_brand_bidding
- **Affected Surfaces**: mcp_tool:autopilot_mcp_tools.monid_live_brand_bidding_serp_sweep, mcp_tool:brand_aff_mcp_tools.scan_offsite_brand_bidding_violations
- **Affected Conflict Bindings**: ad:rule:breaker

## Affected Code Bindings
- `AD-Growth/ad_growth/autopilot_mcp_tools.py:39 (ast_func=register_autopilot_mcp_tools)`
- `AD-Growth/ad_growth/brand_aff_mcp_tools.py:79 (ast_func=register_brand_aff_mcp_tools)`
- `AD-Growth/ad_growth/data_hub_store.py:22 (ast_dict_key=DEFAULT_POLICY["allow_monid_paid_wallet"])`
- `AD-Growth/ad_growth/live_autopilot_service.py:97 (ast_func=execute_monid_brand_guard_serp)`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:89 (ast_dict_key=TOOL_METADATA["monid_live_brand_bidding_serp_sweep"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:96 (ast_dict_key=TOOL_METADATA["scan_offsite_brand_bidding_violations"])`

---
