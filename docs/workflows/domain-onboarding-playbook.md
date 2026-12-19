---
title: 30 分钟新业务场景复制与 Agent 接线作战手册
doc_type: workflow
module: ontology
topic: domain-onboarding-playbook
status: stable
created: 2026-12-19
updated: 2026-12-19
owner: self
source: human+ai
---

# 30 分钟新业务场景复制与 Agent 接线作战手册

> 面向跨境电商品牌出海研发与业务负责人的一页式执行手册。完整规范见 [`lightweight-ontology-sop-v4.md`](lightweight-ontology-sop-v4.md)，微内核契约见 [`ontokit-microkernel-spec.md`](../architecture/ontokit-microkernel-spec.md)。

---

## 1. 适用判断：5 分钟 S0/S1 立项快筛

| 决策结论 | 命中特征（满足任一即接入 `ontokit`；均不满足则直接写普通配置） |
|---|---|
| **必须接入 `ontokit`** | ① **真钱阈值**：自动调价、预算关停、佣金拒付、优惠券叠加等错配一处即烧钱；<br>② **多平台/多法域口径打架**：如 CEO 全口径 RMB ROAS vs 平台 7d1d USD ROAS、北美税前毛利 vs 欧盟 VAT-OSS 剥离毛利；<br>③ **合规一票否决**：FDA/FTC/CE 医疗禁令词、SKU 硬件实测参数锁、SSRF 外链安全锁；<br>④ **跨消费面可见性隔离**：同一批卡片/规则同时供给内部工作台、飞书 Bot 与外部/Guest MCP，须防未签核条目泄漏。 |
| **直接写普通配置** | 纯 UI 展示文案、单一服务内部超时/重试参数、无跨系统歧义且无审计留痕诉求的静态开关（用 `.env` / Pydantic Settings 即可，严禁为建模而建模）。 |

---

## 2. 四步极速建域流水线（15 分钟 S2/S3/S5）

### 2.1 `scaffold` Profile 选型对照

| 内置 Profile | 适用跨境业务场景 | 强制校验限定词 (`qualifiers`) |
|---|---|---|
| `ad_performance_attribution` | 广告投放、预算宪法、跨渠道归因与停损诊断 | `currency`, `cost_scope`, `tax_included`, `attribution_window` |
| `compliance_sku_qualification` | 营销素材合规、多语种医疗禁词、SKU 硬件参数与资质锁 | `market_regime`, `claim_class`, `disclosure_required` |
| `affiliate_brand_guard` | 联盟营销防劫持、付费搜索品牌词巡检与 Clawback 拒付证据包 | `country_market`, `keyword_tier`, `evidence_grade` |
| `omnichannel_margin_inventory` | 全渠道税费剥离净贡献底线、库存水位切款与达人挖角反制报价 | `sales_channel`, `tax_regime`, `margin_basis` |
| `custom` | 客服退换货裁决、物流赔付等尚未沉淀固定枚举的新兴场景 | 自定义非空限定词键值对（后续稳定后可升级为专属 Profile） |

### 2.2 填写五元组 `domain.yaml` 的 5 条黄金准则
1. **SSSOM 非等价必写差集**：`match_precision` 只要不是 `exact`（即 `narrow | broad | derived | unmapped`），必填非空 `difference_note` 声明口径差集。
2. **`fact` vs `supplied_policy` 权责分明**：客观法规/税率/硬件事实标 `fact`；管理假设（目标 ROAS、毛利底线、预算 cap）标 `supplied_policy` 且**必填 `owner` 与正整数 `review_cycle_days`**。
3. **未拍板必标 `TODO-confirm:` 并锁 `shadow_audit`**：严禁研发猜测业务阈值；未决项写 `"TODO-confirm: 请 <owner> 确认..."`，此时 `governance_state` 最高只能为 `shadow_audit` 或 `hold_pending_signoff`（标 `enforced` 必被编译器与独立校验器双双阻断）。
4. **AST 符号绑定优于行号**：优先用 `ast_dict_key`、`ast_assign`、`ast_func`、`json_pointer`、`markdown_table_row` 绑定目标仓权威符号，`pinned_line` 仅作可选漂移提示。
5. **存量硬编码用 `forbidden_bypasses` 棘轮封顶**：对历史散落的魔法值（如 `1500.0`），先把 `max_allowed_occurrences` 设为当前实测值 `N`（`tracked_debt`），立即封死第 `N+1` 处新增。

### 2.3 本地一键脚手架、编译、严格校验与 6 算子变异自证

```bash
# 1) 在临时目录或 domains/ 生成新场景骨架（以退货质保裁决域 warranty_claims_guard 为例）
python3 -I ./bin/ontokit scaffold warranty_claims_guard --profile custom --out-dir /tmp/ontokit_demo

# 2) 单向编译产出 dist/{ontology.lock.json, contracts.py, mcp_resources.json, DICTIONARY.md} 并防手改验签
python3 -I ./bin/ontokit compile /tmp/ontokit_demo/warranty_claims_guard
python3 -I ./bin/ontokit compile /tmp/ontokit_demo/warranty_claims_guard --check-diff

# 3) 零共享独立校验 + 三消费面投影蕴含保持检查 + 6 类变异算子反假绿自检（预期 6/6 CAUGHT）
python3 -I ./bin/ontokit check /tmp/ontokit_demo/warranty_claims_guard --strict
python3 -I ./bin/ontokit loss-report /tmp/ontokit_demo/warranty_claims_guard --projection bot_prompt --strict
python3 -I ./bin/ontokit mutate-test /tmp/ontokit_demo/warranty_claims_guard

# 4) 若正式落入 domains/<new_domain>，刷新全域联邦资产矩阵并跑通总控门禁
python3 -I ./bin/ontokit portfolio domains --strict
python3 -I scripts/verify_all.py
```

---

## 3. 零依赖消费端接线模式（10 分钟 S4）

目标业务仓（如 MCP Server 或飞书 Bot 容器）**无需安装 `ontokit`、`PyYAML` 或 `pydantic`**，直接加载 `<domain>/dist/contracts.py`（100% Python 标准库）完成启动期 `bundle_sha256` 验签、三态门禁裁决与 `_provenance` 回执挂载：

```python
import importlib.util
from pathlib import Path

def load_domain_contracts(dist_dir: Path):
    spec = importlib.util.spec_from_file_location("domain_contracts", dist_dir / "contracts.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, mod.load_locked_ontology(dist_dir / "ontology.lock.json")  # 启动期 SHA-256 握手，篡改即抛 OntologyContractError

CONTRACTS, LOCK = load_domain_contracts(Path("domains/ad_performance_attribution/dist"))

def gated_mcp_or_bot_handler(sku_code: str, candidate_cards: list[dict]) -> dict:
    sku_whitelist = {s.upper() for s in CONTRACTS.get_policy(LOCK, "policy_unknown_sku_fail_closed")["value"]}
    # 1) VIOLATION：未知枚举或 P0 红线触发 Fail-Closed，严禁静默回落默认 SKU
    if sku_code.strip().upper() not in sku_whitelist:
        return {
            "ok": False,
            "_provenance": CONTRACTS.build_provenance_receipt(
                applied_caliber_ids=["tcpl_anchor_usd"],
                evaluated_policy_ids=["policy_unknown_sku_fail_closed"],
                gate_verdict="VIOLATION",
                error_code="VIOLATION_UNKNOWN_SKU_OR_UNSIGNED_TCPL",
                lock=LOCK,
            ),
        }

    # 2) FILTERED vs ALLOWED：隔离 hold_pending_signoff 条目并记录投影损耗队列
    visible, filtered = [], []
    for card in candidate_cards:
        if card.get("status") == "hold_pending_signoff":
            filtered.append({"card_path": card["path"], "reason": "hold_pending_signoff isolated"})
        else:
            visible.append(card)

    verdict = "FILTERED" if filtered else "ALLOWED"
    err_code = "FILTERED_HOLD_PENDING_SIGNOFF_CARD" if filtered else None
    return {
        "ok": True,
        "items": visible,
        "_provenance": CONTRACTS.build_provenance_receipt(
            applied_caliber_ids=["ceo_roas_green_min"],
            evaluated_policy_ids=["policy_kb_hold_card_isolation"],
            gate_verdict=verdict,
            filtered_items=filtered,
            error_code=err_code,
            lock=LOCK,
        ),
    }
```

---

## 4. 上线后持续运营与无损退出（S6 · `≤0.5h/周`）

1. **检索-引用健康度（RCR）清理僵尸规则**：按滚动 30 天消费端日志统计 `RCR = cited_count / retrieved_count`（以响应体 `_provenance.evaluated_policy_ids` / `applied_caliber_ids` 真实命中为准，拒绝用 CI 次数冒充）。`RCR` 长期偏低说明上下文注入被噪声稀释，优先用 `ontokit loss-report --projection mcp_compact` 裁剪冗余字段；连续 **90 天零 `_provenance` 消费**触发 **K5** 自动下线派生投影。
2. **棘轮水位递减清债（`N → 0`）**：业务仓每清理一批硬编码，运行 `ontokit check domains/<domain> --sage-hub "$SAGE_HUB"` 会输出 `[INFO:RATCHET_CAN_TIGHTEN] actual=M < max_allowed=N`；随 PR 将 `max_allowed_occurrences` 下调至 `M`，直至归 `0` 并改标 `debt_status: clean`。
3. **触发 K1–K7 退出条款时的无损回滚铁律**（**只撤外部锁文件接线层，严禁回滚单仓已修复的安全/白名单/可见性 bug**）：

```bash
# 仅撤回外部 ontology_runtime 锁文件加载与 MCP 资源挂载，保留单仓自身白名单与 visible_in 过滤修复
git -C "$SAGE_HUB/AD-Growth" checkout -- ad_growth/mcp_catalog_bindings.py ad_growth/mcp_core_ops_tools.py
rm -f "$SAGE_HUB/AD-Growth/ad_growth/ontology_runtime.py"
git -C "$SAGE_HUB/AD-Agent" checkout -- src/kb_audit.py
```
