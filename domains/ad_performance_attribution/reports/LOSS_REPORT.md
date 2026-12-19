<!-- AUTO-GENERATED VIA ./bin/ontokit loss-report --strict — DO NOT EDIT MANUALLY -->
# MVP Domain Projection Loss & Entailment Report (`ad_performance_attribution`)

# Projection Loss Report: `ad_performance_attribution` -> `guest_public`

- **Items**: retained=68 / total=70 (dropped=2)
- **Field Retention Ratio**: `0.8783` (671/764)
- **Entailment Preserved**: `True`

## Held / Filtered Queue
- `sgcs_offsite_roas_unverified` (caliber, state=`hold_pending_signoff`): excluded from guest_public projection
- `policy_tcpl_c24_formula_signoff` (policy, state=`hold_pending_signoff`): excluded from guest_public projection

---

# Projection Loss Report: `ad_performance_attribution` -> `bot_prompt`

- **Items**: retained=67 / total=70 (dropped=3)
- **Field Retention Ratio**: `0.8953` (684/764)
- **Entailment Preserved**: `True`

## Held / Filtered Queue
- `sgcs_offsite_roas_unverified` (caliber, state=`hold_pending_signoff`): FILTERED: hold_pending_signoff blocked from bot_prompt
- `policy_safe_5d_scale_step_pct` (policy, state=`shadow_audit`): FILTERED: pending conflict blocked from bot_prompt
- `policy_tcpl_c24_formula_signoff` (policy, state=`hold_pending_signoff`): FILTERED: pending conflict blocked from bot_prompt

---

# Projection Loss Report: `ad_performance_attribution` -> `mcp_compact`

- **Items**: retained=70 / total=70 (dropped=0)
- **Field Retention Ratio**: `0.712` (544/764)
- **Entailment Preserved**: `True`

---
