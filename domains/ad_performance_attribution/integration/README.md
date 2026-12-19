# `ad_performance_attribution` 双仓无侵入热接线指南

本目录交付针对 **`AD-Growth` (`4029f0f`)** 与 **`AD-Agent` (`b1a8a3a`)** 的零第三方依赖契约接线补丁及只读影子回放套件。Wave 4 阶段保持相邻双仓 **100% 零文件改动**，所有补丁均通过只读 `git apply --check` 与影子回放验证。

---

## 1. 交付物清单

| 文件 | 作用 |
|---|---|
| `ad_growth_wiring.diff` | `AD-Growth` 接线补丁：新增纯标准库适配器 `ad_growth/ontology_runtime.py`，验签加载 `ontology.lock.json` / `contracts.py`；消除 `trigger_hub.py:371` 硬编码 `4.0`；将 `meta_preflight.py:194` 未知 SKU 静默回落 `"M5"` 改为 Fail-Closed；在 FastMCP 挂载 `ontology://ad_performance_attribution/*` 只读资源并附带 `_provenance` 回执。 |
| `ad_agent_wiring.diff` | `AD-Agent` 接线补丁：在 `src/kb_bot/kb.py:_load_card_sections` 接入 `StagePolicy.visible_in`（对齐 `gate_feishu_bot_kb_retriever` `FILTERED` 契约，拦截 27 张 `hold_pending_signoff` 卡并写入 `filtered_cards` 隔离队列）；将 `_load_conflicts` 升级为逐行精确 `CONFLICTS#C*` 指针；在 `src/kb_audit.py --strict` 下将 Bot 面 hold 卡泄漏升级为 `FAIL`（`exit 1`）。 |
| `shadow_replay.py` | 100% 只读影子契约回放脚本：不修改双仓、不写 `.pyc` 或 `.duckdb`，对实盘 115 张知识卡、M9 TCPL 双公式（`$67.50` vs `$103.50`）与未知 SKU Fail-Closed 进行离线验签对账。 |

---

## 2. 双仓热接线步骤（维护窗口执行）

```bash
export SAGE_HUB="${SAGE_HUB:-$(cd .. && pwd)}"

# Step 0: 在 lightweight_ontology 确认编译产物与跨仓探针全绿
python3 -I ./bin/ontokit compile domains/ad_performance_attribution
python3 -I ./bin/ontokit check domains/ad_performance_attribution --sage-hub "$SAGE_HUB" --strict

# Step 1: 预检补丁兼容性（只读，不落盘）
git -C "$SAGE_HUB/AD-Growth" apply --check \
  "$(pwd)/domains/ad_performance_attribution/integration/ad_growth_wiring.diff"
git -C "$SAGE_HUB/AD-Agent" apply --check \
  "$(pwd)/domains/ad_performance_attribution/integration/ad_agent_wiring.diff"

# Step 2: 正式应用补丁并指定只读产物目录（容器部署可挂载只读卷）
export ONTOLOGY_DIST_DIR="$(pwd)/domains/ad_performance_attribution/dist"
git -C "$SAGE_HUB/AD-Growth" apply \
  "$(pwd)/domains/ad_performance_attribution/integration/ad_growth_wiring.diff"
git -C "$SAGE_HUB/AD-Agent" apply \
  "$(pwd)/domains/ad_performance_attribution/integration/ad_agent_wiring.diff"
```

---

## 3. 安全回滚规程（遵循 SOP「只撤契约接线、不撤单仓自身修复」）

若跨容器锁文件路径挂载异常需紧急回滚，**严禁回退单仓自身安全修复**（即保留 `AD-Agent` 对 27 张 `hold_pending_signoff` 卡的 `visible_in` 过滤，以及 `AD-Growth` 对未知 SKU 的白名单校验），仅撤回外部锁文件绑定层：

```bash
# AD-Growth：仅撤回 ontology_runtime 外部锁依赖与 MCP 资源挂载，保留 SKU 白名单校验
git -C "$SAGE_HUB/AD-Growth" checkout -- ad_growth/mcp_catalog_bindings.py ad_growth/mcp_core_ops_tools.py
rm -f "$SAGE_HUB/AD-Growth/ad_growth/ontology_runtime.py"

# AD-Agent：ad_agent_wiring.diff 本身复用仓内既有 StagePolicy.visible_in，零外部依赖；
# 若仅需撤回 kb_audit 严格门禁新增断言：
git -C "$SAGE_HUB/AD-Agent" checkout -- src/kb_audit.py
```

---

## 4. 接线后债务棘轮（`max_allowed_occurrences`）收紧预期

双仓合入补丁后，在 `domains/ad_performance_attribution/domain.yaml` 中同步收紧 `forbidden_bypasses` 棘轮（由 `ontokit check` 的 `[INFO:RATCHET_CAN_TIGHTEN]` 自动提示）：

| 旁路 ID | 当前实盘基线 | 合入本接线包后 | 后续演进目标 |
|---|---:|---:|---|
| `bypass_trigger_hub_hardcoded_roas_4` | `1` (`tracked_debt`) | **`0` (`clean`)** | 已彻底由 `resolve_roas_green_threshold()` 接管 |
| `bypass_ad_agent_kb_bot_unfiltered_rglob` | `1` (`tracked_debt`) | **`0` (`clean`)** | 已彻底由 `_iter_visible_card_paths` + `StagePolicy.visible_in` 接管 |
| `bypass_ad_growth_unknown_sku_fallback` | `3` (`tracked_debt`) | **`2` (`tracked_debt`)** | `meta_preflight.py:194` 清零；下一步清理 `kb_bridge.py:303,607` 后归 `0` (`clean`) |
| `bypass_meta_preflight_step1_real_tcpl` | `1` (`tracked_debt`) | `1` (`tracked_debt`) | 待财务/投放一号位完成 `CONFLICTS#C24` 拍板后归 `0` (`clean`) |
| `bypass_ad_growth_daily_budget_1500` | `19` (`tracked_debt`) | `19` (`tracked_debt`) | 阻止新增第 20 处；分批收口至 `runtime_config` 后递减归 `0` |
