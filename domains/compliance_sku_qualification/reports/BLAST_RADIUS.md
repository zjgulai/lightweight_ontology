<!-- AUTO-GENERATED VIA ./bin/ontokit blast-radius — DO NOT EDIT MANUALLY -->
# Domain Static Blast-Radius Report (`compliance_sku_qualification`)

# Blast Radius Report: `caliber_hardware_spec_exact_tolerance` (caliber)

- **Domain**: `compliance_sku_qualification`
- **Risk Level**: `CRITICAL`
- **Direct Impact (3)**: gate_creative_four_stage_veto, gate_trust_content_pack_generator, policy_sku_trust_facts_physical_spec_lock
- **Transitive Impact (3)**: gate_creative_four_stage_veto, gate_trust_content_pack_generator, policy_sku_trust_facts_physical_spec_lock
- **Affected Action Gates**: gate_creative_four_stage_veto, gate_trust_content_pack_generator
- **Affected Surfaces**: mcp_tool:mcp_intel_admin_tools.audit_creative_four_stage_veto_gate, mcp_tool:mcp_intel_admin_tools.generate_na_eu_trust_content_pack
- **Affected Conflict Bindings**: None

## Affected Code Bindings
- `AD-Growth/ad_growth/compliance_gate.py:164 (ast_func=_fact_numeric_violations)`
- `AD-Growth/ad_growth/compliance_gate.py:244 (ast_func=audit_creative_compliance)`
- `AD-Growth/ad_growth/content_factory.py:25 (ast_dict_key=SKU_TRUST_FACTS["M5"])`
- `AD-Growth/ad_growth/content_factory.py:503 (ast_func=generate_trust_content_pack)`
- `AD-Growth/ad_growth/content_factory.py:7 (ast_assign=SKU_TRUST_FACTS)`
- `AD-Growth/ad_growth/content_factory.py:8 (ast_dict_key=SKU_TRUST_FACTS["M9"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:82 (ast_dict_key=TOOL_METADATA["generate_na_eu_trust_content_pack"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:84 (ast_dict_key=TOOL_METADATA["audit_creative_four_stage_veto_gate"])`
- `AD-Growth/ad_growth/mcp_intel_admin_tools.py:63 (ast_func=register_intel_admin_tools)`

---

# Blast Radius Report: `policy_p0_medical_veto_lexicon_lock` (policy)

- **Domain**: `compliance_sku_qualification`
- **Risk Level**: `CRITICAL`
- **Direct Impact (3)**: caliber_p0_medical_veto_hits, gate_compliant_influencer_brief_generator, gate_creative_four_stage_veto
- **Transitive Impact (3)**: caliber_p0_medical_veto_hits, gate_compliant_influencer_brief_generator, gate_creative_four_stage_veto
- **Affected Action Gates**: gate_compliant_influencer_brief_generator, gate_creative_four_stage_veto
- **Affected Surfaces**: mcp_tool:mcp_intel_admin_tools.audit_creative_four_stage_veto_gate, mcp_tool:mcp_intel_admin_tools.generate_compliant_influencer_brief
- **Affected Conflict Bindings**: CONFLICTS#C1

## Affected Code Bindings
- `AD-Growth/ad_growth/compliance_gate.py:19 (ast_assign=_FDA_APPROVAL_TERMS)`
- `AD-Growth/ad_growth/compliance_gate.py:244 (ast_func=audit_creative_compliance)`
- `AD-Growth/ad_growth/compliance_gate.py:86 (ast_assign=_MEDICAL_VETO_TERMS)`
- `AD-Growth/ad_growth/creator_affiliate.py:210 (ast_func=build_compliant_influencer_brief)`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:84 (ast_dict_key=TOOL_METADATA["audit_creative_four_stage_veto_gate"])`
- `AD-Growth/ad_growth/mcp_catalog_meta.py:93 (ast_dict_key=TOOL_METADATA["generate_compliant_influencer_brief"])`
- `AD-Growth/ad_growth/mcp_intel_admin_tools.py:63 (ast_func=register_intel_admin_tools)`

---
