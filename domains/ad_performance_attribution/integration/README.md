# `ad_performance_attribution` 双仓容器自包含热接线指南

本目录交付针对 **`AD-Growth` (`4029f0f`)** 与 **`AD-Agent` (`b1a8a3a`)** 的零第三方依赖契约接线套件及只读影子回放脚本。

- **未接线基线分支**：`scripts/verify_all.py` Gate 7 自动对 `ad_growth_wiring.diff` / `ad_agent_wiring.diff` 执行只读 `git apply --check`；
- **已热接线分支（Phase 2 · Wave A1 `feat/ontokit-hotwire-v1`）**：双仓已各自内嵌纯标准库自包含只读子包 `ontokit_ad_attribution/`（含 `contracts.py` + `ontology.lock.json`，满足生产独立 Docker 容器零跨目录依赖要求），Gate 7 自动升级为 **Cross-Repo Lockfile SHA-256 Parity Check**，逐字节校验三仓锁文件与契约代码 `100%` 一致。

---

## 1. 交付物清单

| 文件 / 子包 | 作用 |
|---|---|
| `AD-Growth/ad_growth/ontokit_ad_attribution/` *(Wave A1 实装)* | 自包含纯标准库契约包（内嵌 `contracts.py` + `ontology.lock.json`）：消除 `trigger_hub.py` 硬编码 `4.0`（动态单点读取 `ceo_roas_green_min`）；将 `meta_preflight.py` 与 `kb_bridge.py` 共 3 处未知 SKU 静默回落 `"M5"` 升级为 `VIOLATION_UNKNOWN_SKU` Fail-Closed；无侵入挂载 `_provenance` 回执与 `CONFLICTS#C24` 双口径影子提示。 |
| `AD-Agent/src/ontokit_ad_attribution/` *(Wave A1 实装)* | 自包含纯标准库契约包：在 `src/kb_bot/kb.py:_load_card_sections` 接入 `StagePolicy.visible_in`（拦截 27 张 `hold_pending_signoff` 卡进入 `filtered_hold_cards` 并生成 `FILTERED` 回执）；将 `_load_conflicts` 升级为 `CONFLICTS#C<N>` 精确指针；在 `src/kb_audit.py --strict` 下将 Bot 索引泄漏升级为 `FAIL`（`exit 1`）。 |
| `ad_growth_wiring.diff` / `ad_agent_wiring.diff` | 面向未接线基线分支（`AD-Growth@4029f0f` / `AD-Agent@b1a8a3a`）的参考补丁快照。 |
| `shadow_replay.py` | 100% 只读影子契约回放与三仓锁一致性对账脚本：不执行目标仓代码、不写 `.pyc` 或 `.duckdb`，对实盘 115 张知识卡、M9 TCPL 双公式（`$67.50` vs `$103.50`）、未知 SKU Fail-Closed 与内嵌锁哈希进行离线验签。 |

---

## 2. 三仓编译同步与一致性校验（维护窗口执行）

```bash
export SAGE_HUB="${SAGE_HUB:-$(cd .. && pwd)}"

# Step 1: 在 lightweight_ontology 重编译并同步自包含锁包至双仓容器目录
python3 -I ./bin/ontokit compile domains/ad_performance_attribution
cp domains/ad_performance_attribution/dist/{ontology.lock.json,contracts.py} \
  "$SAGE_HUB/AD-Growth/ad_growth/ontokit_ad_attribution/"
cp domains/ad_performance_attribution/dist/{ontology.lock.json,contracts.py} \
  "$SAGE_HUB/AD-Agent/src/ontokit_ad_attribution/"

# Step 2: 运行跨仓严格探针、全域矩阵刷新与 7 道总控门禁（含三仓 SHA-256 一致性验签）
python3 -I ./bin/ontokit check domains/ad_performance_attribution --sage-hub "$SAGE_HUB" --strict
python3 -I scripts/verify_all.py --sage-hub "$SAGE_HUB" --require-sage-hub
```

---

## 3. 安全回滚规程（遵循 SOP「只撤契约接线、不撤单仓自身修复」）

若需在紧急窗口解除本体锁校验，**严禁回退单仓自身安全修复**（保留 `AD-Agent` 对 27 张 `hold_pending_signoff` 卡的 `StagePolicy.visible_in` 过滤，以及 `AD-Growth` 对未知 SKU 的白名单校验），仅撤回 `_provenance` 回执与 `ontokit_ad_attribution` 锁包导入。

---

## 4. Wave A1 接线后债务棘轮（`max_allowed_occurrences`）实证水位

双仓在 `feat/ontokit-hotwire-v1` 完成热接线后，`domains/ad_performance_attribution/domain.yaml` 已将 3 项已消灭旁路正式锁死为 `0`（`clean`），MVP 域旁路债务从 `25/25` 降至 **`20/20`**（全域从 `42/42` 降至 **`37/37`**）：

| 旁路 ID | Wave 6 基线 | Wave A1 实装后 | 当前状态与后续演进目标 |
|---|---:|---:|---|
| `bypass_trigger_hub_hardcoded_roas_4` | `1` (`tracked_debt`) | **`0` (`clean`)** | 已收口至 `runtime_config.get_params()["ceo_roas_green_min"]`，回归即 CI 红灯 |
| `bypass_ad_growth_unknown_sku_fallback` | `3` (`tracked_debt`) | **`0` (`clean`)** | `meta_preflight.py` 与 `kb_bridge.py` 全部 3 处回落已升级 `VIOLATION_UNKNOWN_SKU` Fail-Closed |
| `bypass_ad_agent_kb_bot_unfiltered_rglob` | `1` (`tracked_debt`) | **`0` (`clean`)** | `kb.py:_load_card_sections` 已由 `_filter_visible_cards(..., visible_in)` 接管，27 张 hold 卡零泄漏 |
| `bypass_meta_preflight_step1_real_tcpl` | `1` (`tracked_debt`) | `1` (`tracked_debt`) | 已挂载 `tcpl_caliber_shadow_note` 双口径影子提示；待 `CONFLICTS#C24` 拍板后归 `0` |
| `bypass_ad_growth_daily_budget_1500` | `19` (`tracked_debt`) | `19` (`tracked_debt`) | 阻止新增第 20 处；后续分批收口至 `runtime_config` 后递减归 `0` |
