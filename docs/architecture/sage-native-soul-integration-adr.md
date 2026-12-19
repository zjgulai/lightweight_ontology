---
title: ADR：OntoKit L2 经营语义底座接入灵魂仓 Sage-Native-soul 架构决策记录
doc_type: architecture
module: ontology
topic: sage-native-soul-integration-adr
status: stable
created: 2026-12-20
updated: 2026-12-20
owner: self
source: human+ai
---

# ADR：OntoKit 接入灵魂仓 `Sage-Native-soul`（L2 语义底座 & D07 红线门）

- **状态**：`[L2 标准桥接产物 · 待下游双产品按发版列车消费]`（对齐 `Sage-Native-soul@73ff7e1`、`D-01～D-86`、18 份 `contracts-pin.json`）
- **决策边界**：本 ADR 仅定义跨仓只读契约桥接与接口映射，**不修改** `Sage-Native-soul`、`Sage-2.0`、`Sanbao`、`AD-Growth`、`AD-Agent` 任何源码，不代表下游双产品已解封生产扣费或外部 `L2–L4` 写穿透。

---

## 1. 背景与在 `Sage-Native-soul` L1–L6 中的精确坐标

`Sage-Native-soul` 六仓 MECE 审计报告（10 域 · 108 原子能力）显式暴露了三类仍处于 `GAP` / `DESIGN` 的关键缺口，恰好是本仓 `ontokit` 已在 `AD-Growth × AD-Agent` 实装验证的能力强项：

| 灵魂仓锚点 | 灵魂仓现状 | OntoKit 对应闭环机制 | 产出机器工件 |
| :--- | :--- | :--- | :--- |
| **L2 权威指标口径字典**<br>`D-22 / D-54` · `D06-01~03` | `D06-01 DESIGN`、`D06-02 SPEC-ONLY`、`D06-03 GAP`（缺运行时语义一致性校验与防漂移回放） | 五元组 `calibers` + `disambiguation_group` 双口径身份证 + `TODO-confirm` 晋升硬锁 + Canonical SHA-256 锁 | `domains/*/dist/ontology.lock.json` + `contracts.py` |
| **口径确认卡治理闭环**<br>`W-6.1-01`（PRD 详案 §925） | 缺轻量模板、签署、生效范围与过期停用机制 | `executive_caliber_signoff` 一号位签认卡（二选一拍板、`30 天`复审到期自动降级为仅观察提醒） | `artifacts/soul_bridge/sage-app-seller-cards.json` |
| **独立复核与红线硬拒**<br>`D-46 / D-47` · `D07-01~07` | `D07-02/04/05/06/07` 为 `GAP`（防自审、不可改写保障结论、外部红线硬拒） | 编译核 `{compiler, schema}` ∩ 校验核 `{independent_checker, ast_probes}` == `∅` + 24/24 变异反假绿 + `VIOLATION` 一票否决 | `tests/test_zero_shared_logic.py` + `ActionDock` 高危拦停卡 |
| **Store 供给准入与商品化**<br>`D-12 / D-61 / D-74` · `Store Gate 4` | `paper_to_skills` 99.88% 为 LLM 打标；`Sanbao` 仅 1 个确定性核算器；急需 Gate 4 确定性验真 | 4 款标准行业风控语义包 + `/internal/store-official/` `producer != verifier != publisher` Gate 4 证明 + 协同 4 大确定性核算器 | `artifacts/soul_bridge/sage-store-semantic-packs.json` |

---

## 2. 本仓五元组与灵魂仓 25 个核心领域实体对接表

OntoKit 不另建平行经营状态机，严格作为 `L2` 只读真源与 `L5` 控制面规则校验器对接灵魂仓 25 实体：

| 本仓五元组 / 桥接对象 | 对接灵魂仓标准实体（25 实体） | 职责边界与核心字段映射 |
| :--- | :--- | :--- |
| `entities` + `crosswalks`（SSSOM + `difference_note`） | **`OperatingObjectArchive`** (`archive_id`) | 提供 `SKU (sku_code)` 全域主键归一、`external_id_map` 与非等价映射差集警告，供多平台对账与归档引用。 |
| `calibers` + `policies` + `bundle_sha256` | **`EffectiveOperatingConfig`** (`config_snapshot_id`) | 编译产出的不可变 `bundle_sha256` 与 `item_sha256` 映射为配置快照 `hash`，确保事后重放与原口径逐字节一致。 |
| `action_gates`（`ALLOWED / FILTERED / VIOLATION`） | **`PolicyDecision`** (`policy_dec_id`) | 作为模型外 `Policy Gate` 的确定性语义判据源：输出 `verdict`、`error_code` 与 `_provenance` 审计回执（不直接执行外部写）。 |
| `independent_checker` + `epistemic_kind` (`fact` vs `supplied_policy`) | **`AssuranceDecision`** (`assurance_id`) | 为 `STG-06` 四维独立复核提供「零共享独立重算」与 `fact` 外部红线硬拒依据，保障结论永久不可覆写。 |
| `supplied_policy` (`owner`, `review_cycle_days`) + `TODO-confirm` | **`RuleException`** (`exception_id`) | 严格区分不可豁免 `fact` 红线与限期可复审 `supplied_policy`；超期未复审自动触发降级提醒，绝不静默沿用。 |
| `sage-app-seller-cards.json`（D04-05 + A3 零黑话 DTO） | **`ReviewPacket`** (`packet_id`) | 驱动 `Sage.app` 屏 `48 收件 / A07c ActionDock`（轨①红线拦停 & 轨②审批）与 `W-6.1-01` 口径签认单；底层工程字段隔离于 `diagnostic_bundle_only`（屏 `73/83`）。 |
| `sage-store-semantic-packs.json`（Gate 4 证明） | **`CapabilityCandidate`** (`candidate_id`) | 仅代表云端 `M2` 供给就绪离线确定性验证，严格遵守双层台账物理隔离铁律，绝不越权写入企业控制面 `CompetencyEvidence`（`M3/M4`）。 |

---

## 3. 卖家脱敏铁律与精确数值规范

1. **零工程黑话防线（`D04-05` + `SageOS 2.7 C9/A3`）**：`src/ontokit/soul_bridge.py` 合并了灵魂仓 `D04-05` 全部 18 条禁词正则、`SageOS 2.7 A3` 卖家禁词（`MCP / DSH / BVS / Playbook / Host / Harness / Provider / requestId / connectionId / Apify` 等）及本体内部工程词（`AST / SSSOM / SHA-256 / YAML / epistemic / ratchet`）。导出期自动递归扫描除 `diagnostic_bundle_only` 外的全部卖家字段，命中任意 1 条即硬失败退出（`SellerSanitizationError`）。
2. **精确十进制与缺失项铁律**：对齐 `sage-deterministic-calculators-v1.schema.json`，所有金额与比率强制使用精确十进制字符串（如 `"19.00%"`、`"$67.50"`、`"+53.33%"`），严禁 JSON 浮点近似；缺失项严格输出 `"-"`（严禁写 `"0"`），并附三态裁决 `PASS | FAIL | INDETERMINATE_MISSING_INPUT`。
3. **不可变专家席位主键**：所有语义包严格使用 `^(MGT-00[1-3]|AGT-0(0[1-9]|[1-4][0-9]|50))$` 不可变 ID（核自灵魂仓 Part D 与 `seat-bindings.v1.json`），禁用易错位序号 `specialist-seat-*`。

---

## 4. 遵循 `D-84` 三仓锁步发版列车的分阶段接入 SOP

任何面向灵魂仓与双产品的正式集成必须遵守 **「宪法先行 → Pin 锁对齐 → 云端扩列滚动 → 桌面公证切流」** 四步锁步规程：

1. **Step 1（本仓产出校验工件）**：执行 `python3 -I ./bin/ontokit export-soul-bridge` 生成 `artifacts/soul_bridge/{sage-store-semantic-packs.json, sage-app-seller-cards.json, soul-contracts-pin.fragment.json}`，并由 `scripts/verify_all.py` Gate 2 锁定字节级零漂移。
2. **Step 2（灵魂仓 `D-68` 立宪钉扎）**：由 Sage 侧与 Store 侧双端接口 owner 共签新 `D-NN` 决策，将 `schemas/sage-l2-semantic-pack-v1.schema.json` 与 `soul-contracts-pin.fragment.json` 中的 7 项 SHA-256 合入 `Sage-Native-soul/docs/contracts/contracts-pin.json`（18 → 20+ 受锁契约）。
3. **Step 3（`Sage-2.0` Store 云端接入）**：`Sage-2.0` 同步最新 `contracts-pin.json`，在 `/internal/store-official/` Gate 4 接入纯标准库验签器；4 款语义包经三名互异 `is_staff`（`producer != verifier != publisher`）评审签发 `ORV-*` 后方可在 Store 开放 `AccessPlan` 下发。
4. **Step 4（`Sanbao` `Sage.app` 桌面端消费）**：`Sage.app >= 0.2.11` 按 `D-74` 将语义包挂载至 `知识中心 / 工作流 / 自动化`（其中 `自动化` 默认 `enabled: false`），并在屏 `48 / A07c / A08c / 55b / 39 / 42` 消费 `sage-app-seller-cards.json` 同构 DTO，全链路通过 `D04-05` 零泄漏单测与 `GATE-RUN-7D` 七维校验。
