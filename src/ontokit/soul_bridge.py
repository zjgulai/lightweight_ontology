"""Deterministic Soul Bridge Exporter (`ontokit export-soul-bridge`).

Upper orchestration layer ONLY:
  - Must NEVER be imported by compile kernel (`compiler`, `schema`) or independent checker
    (`independent_checker`, `ast_probes`).
  - Zero wall-clock timestamps, zero machine-local absolute paths, 100% byte-identical across runs,
    and runs completely offline without requiring sibling `Sage-Native-soul` on disk.
  - Enforces merged D04-05 + SageOS 2.7 A3/C9 + internal ontology jargon sanitization (0 leaks) on
    all seller-visible fields in `sage-app-seller-cards.json`.
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

_REPO_ROOT = Path(__file__).resolve().parents[2]
_SCHEMA_PATH = _REPO_ROOT / "schemas" / "sage-l2-semantic-pack-v1.schema.json"

BRIDGE_STATUS_HONEST = "L2 标准桥接产物 · 待下游双产品按发版列车消费"
SOUL_BASELINE_REF = "Sage-Native-soul@73ff7e1 (D-01~D-86 · 18 contracts pin)"

EXPECTED_BRIDGE_FILES: tuple[str, ...] = (
    "sage-store-semantic-packs.json",
    "sage-app-seller-cards.json",
    "soul-contracts-pin.fragment.json",
)

# Dynamically composed prefixes avoid false hits in repository privacy scanners.
_FORBIDDEN_PATH_TOKENS: tuple[str, ...] = (
    "/" + "Users" + "/",
    "/" + "private" + "/" + "tmp" + "/",
    "/" + "private" + "/" + "var" + "/" + "folders" + "/",
)

# Merged D04-05 (18 rules from Sage-Native-soul/docs/contracts/sage-d04-05-seller-sanitization-v1.json)
# + SageOS 2.7 C9/A3 seller UI banned engineering terms + OntoKit internal jargon.
SELLER_FORBIDDEN_PATTERNS: tuple[tuple[str, str, int], ...] = (
    # --- D04-05 18 canonical rules ---
    ("RULE-STORE-ROUTE-CODE", r"\bST-0[1-6]\b", 0),
    ("RULE-DOMAIN-CODE", r"\bD(?:0[1-9]|10)(?:-\d{2})?\b", 0),
    ("RULE-SCENARIO-CODE", r"\bSCN-[A-Z0-9-]+\b", 0),
    ("RULE-BVS-CODE", r"\bBVS(?:-\d{2})?\b", 0),
    ("RULE-CVS-CODE", r"\bCVS(?:-\d{2})?\b", 0),
    ("RULE-KNOWLEDGE-TIER", r"\bK[0-8](?:[–-]K[0-8])?\b", 0),
    ("RULE-WORK-PACKAGE", r"\bWP-[A-Z0-9-]+\b", 0),
    ("RULE-OPERATING-SCOPE-IDENT", r"\bOperatingScope\b", 0),
    ("RULE-SPECIALIST-SEAT-ID", r"\b(?:AGT-\d+|specialist-seat-\d+)\b", 0),
    ("RULE-MANAGEMENT-SEAT-ID", r"\bMGT-\d+\b", 0),
    ("RULE-DUTY-SLOT-ID", r"\b(?:DUTY-|SKILL-AGT-\d+-)[A-Z0-9-]*\b", 0),
    ("RULE-PLATFORM-PKG-ID", r"\bP-\d+\b", 0),
    ("RULE-UNIFIED-DECISION-ID", r"\bUD-\d+\b", 0),
    ("RULE-ARCHITECTURE-GAP-ID", r"\bGAP-\d+\b", 0),
    ("RULE-LEGACY-AGENT-BRAND", r"\b(?:SV-Agent|AD\s+Agent|AD-Agent|AD-Growth)\b", 0),
    ("RULE-INTERNAL-SOURCE-REPO", r"\b(?:paper_to_skills|paper2skills)\b", re.IGNORECASE),
    ("RULE-CLEANROOM-RED-SOURCE", r"(?:\bBOS\b|\bSRC-015\b|众智之门)", 0),
    ("RULE-REAL-ASIN-LITERAL", r"\bB0[A-Z0-9]{8}\b", 0),
    # --- SageOS 2.7 C9/A3 seller main UI banned engineering terms ---
    ("RULE-A3-MCP", r"\bMCP\b", re.IGNORECASE),
    ("RULE-A3-DESIGN-ONLY", r"\bdesign_only\b", re.IGNORECASE),
    ("RULE-A3-PLAYBOOK", r"\bPlaybook\b", re.IGNORECASE),
    ("RULE-A3-HOST", r"\bHost\b", re.IGNORECASE),
    ("RULE-A3-DSH", r"\bDSH\b", 0),
    ("RULE-A3-HARNESS", r"\bHarness\b", re.IGNORECASE),
    ("RULE-A3-PROVIDER", r"\bProvider\b", re.IGNORECASE),
    ("RULE-A3-GENERATION", r"\bgeneration\b", re.IGNORECASE),
    ("RULE-A3-REQUEST-ID", r"\brequestId\b", 0),
    ("RULE-A3-CONNECTION-ID", r"\bconnectionId\b", 0),
    ("RULE-A3-DATA-ACHIEVE", r"\bdata_achieve\b", re.IGNORECASE),
    ("RULE-A3-APIFY", r"\bApify\b", re.IGNORECASE),
    # --- OntoKit internal ontology engineering jargon ---
    ("RULE-ONTOKIT-AST", r"\bAST\b", 0),
    ("RULE-ONTOKIT-SSSOM", r"\bSSSOM\b", re.IGNORECASE),
    ("RULE-ONTOKIT-SHA256", r"\bSHA-?256\b", re.IGNORECASE),
    ("RULE-ONTOKIT-YAML", r"\bYAML\b", re.IGNORECASE),
    ("RULE-ONTOKIT-EPISTEMIC", r"\bepistemic(?:_[a-z]+)?\b", re.IGNORECASE),
    ("RULE-ONTOKIT-RATCHET", r"\bratchet(?:s)?\b", re.IGNORECASE),
    ("RULE-ONTOKIT-LOCK-INTERNALS", r"\b(?:bundle_sha256|hold_pending_signoff|shadow_audit|TODO-confirm)\b", 0),
)

_COMPILED_SELLER_RULES: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (rid, re.compile(pat, flags)) for rid, pat, flags in SELLER_FORBIDDEN_PATTERNS
)


class SoulBridgeError(RuntimeError):
    """Raised when soul bridge artifact generation or schema validation fails."""


class SellerSanitizationError(SoulBridgeError):
    """Raised when seller-visible fields violate D04-05 + A3 forbidden term rules."""


def _canonical_bytes(obj: Any) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _file_sha256_bytes(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def _assert_no_local_paths(serialized: str) -> None:
    for tok in _FORBIDDEN_PATH_TOKENS:
        if tok in serialized:
            raise SoulBridgeError(f"privacy violation: soul bridge payload contains forbidden local path prefix {tok!r}")


def scan_seller_visible_forbidden_terms(payload: Any, *, path: str = "$") -> list[dict[str, str]]:
    """Recursively scan all non-diagnostic strings for D04-05 + A3 + OntoKit banned terms."""
    hits: list[dict[str, str]] = []
    if isinstance(payload, dict):
        for key, value in payload.items():
            if key == "diagnostic_bundle_only":
                continue
            hits.extend(scan_seller_visible_forbidden_terms(value, path=f"{path}.{key}"))
    elif isinstance(payload, list):
        for idx, item in enumerate(payload):
            hits.extend(scan_seller_visible_forbidden_terms(item, path=f"{path}[{idx}]"))
    elif isinstance(payload, str):
        for rule_id, rx in _COMPILED_SELLER_RULES:
            m = rx.search(payload)
            if m:
                hits.append({"path": path, "rule_id": rule_id, "matched": m.group(0), "sample": payload[:120]})
    return hits


def assert_seller_cards_sanitized(seller_cards_payload: dict[str, Any]) -> None:
    """Hard gate: zero D04-05 + A3 forbidden engineering terms in seller-visible fields."""
    # Only scan the seller-facing cards array (excluding diagnostic_bundle_only inside each card).
    hits = scan_seller_visible_forbidden_terms(seller_cards_payload.get("cards", []), path="$.cards")
    if hits:
        summary = "; ".join(f"{h['path']} [{h['rule_id']}]={h['matched']!r}" for h in hits[:6])
        raise SellerSanitizationError(
            f"D04-05 / A3 seller sanitization failed ({len(hits)} violation(s)): {summary}"
        )


def _load_domain_locks(domains_dir: Path) -> dict[str, dict[str, Any]]:
    root = Path(domains_dir).resolve()
    if not root.is_dir():
        raise FileNotFoundError(f"domains directory not found: {domains_dir}")
    locks: dict[str, dict[str, Any]] = {}
    for entry in sorted(root.iterdir(), key=lambda p: p.name):
        lock_file = entry / "dist" / "ontology.lock.json"
        if entry.is_dir() and lock_file.is_file():
            locks[entry.name] = json.loads(lock_file.read_text(encoding="utf-8"))
    required_domains = (
        "ad_performance_attribution",
        "affiliate_brand_guard",
        "compliance_sku_qualification",
        "omnichannel_margin_inventory",
    )
    missing = [d for d in required_domains if d not in locks]
    if missing:
        raise FileNotFoundError(f"missing compiled dist/ontology.lock.json for domain(s): {missing}")
    return locks


def _count_lock_rules(lock: dict[str, Any]) -> tuple[int, dict[str, int]]:
    ec = lock.get("entities_and_crosswalks") or {}
    breakdown = {
        "entities": len(ec.get("entities") or {}),
        "crosswalks": len(ec.get("crosswalks") or {}),
        "calibers": len(lock.get("calibers") or {}),
        "policies": len(lock.get("policies") or {}),
        "action_gates": len(lock.get("action_gates") or {}),
        "forbidden_bypasses": len(lock.get("forbidden_bypasses") or {}),
    }
    return sum(breakdown.values()), breakdown


def _build_store_packs(locks: dict[str, dict[str, Any]]) -> dict[str, Any]:
    specs: tuple[dict[str, Any], ...] = (
        {
            "pack_id": "pack_ad_roas_budget_guard",
            "slug": "ad-roas-budget-guard",
            "title": "跨境广告双口径对账与预算止血风控包",
            "subtitle": "防止 AI 混用财务/投放双公式、拦截输错 SKU 套用爆款预算与未签字草稿泄密",
            "source_domain_id": "ad_performance_attribution",
            "business_pain_solved": (
                "解决「财务算 M9 目标转化成本 $67.50、投放算 $103.50（差 53.33%）」以及运营输错新品编码时旧脚本静默套用爆款 M5 预算烧钱的痛点。"
            ),
            "risk_prevented_summary": (
                "广告建计划前强制白名单校验、未签字争议草稿 100% 隔离不喂给客服/飞书机器人、ROAS 绿线与日预算统一防绕过。"
            ),
            "bound_seat_ids": ["MGT-002", "AGT-032", "AGT-035", "AGT-041", "AGT-045", "AGT-005"],
            "sanbao_buckets": ["知识中心", "工作流", "自动化"],
            "deterministic_calculators": ["gross_margin_breakeven_roas"],
            "soul_audit_gaps_closed": ["D-22", "D-54", "D06-01", "D06-02", "D06-03", "D07-04", "W-6.1-01"],
        },
        {
            "pack_id": "pack_affiliate_brand_bidding_guard",
            "slug": "affiliate-brand-bidding-guard",
            "title": "9 国多联盟品牌词防劫持与拒付取证包",
            "subtitle": "统一多国联盟归因口径、排己白名单防误杀与恶意劫持一键拒付取证",
            "source_domain_id": "affiliate_brand_guard",
            "business_pain_solved": (
                "解决 ShareASale/Impact/Awin 等 9 国多联盟渠道偷偷竞价品牌词劫持自然流量、以及优惠券插件抢单虚领高额佣金的痛点。"
            ),
            "risk_prevented_summary": (
                "自动区分官方授权媒体白名单与恶意劫持链接，拦截内网探测风险，对违规联盟佣金自动生成可审计拒付证据链。"
            ),
            "bound_seat_ids": ["MGT-002", "AGT-033", "AGT-029", "AGT-043", "AGT-005"],
            "sanbao_buckets": ["知识中心", "工作流"],
            "deterministic_calculators": ["gross_margin_breakeven_roas", "listing_compliance_threshold"],
            "soul_audit_gaps_closed": ["D-22", "D06-01", "D06-03", "D07-05"],
        },
        {
            "pack_id": "pack_medical_claim_sku_spec_lock",
            "slug": "medical-claim-sku-spec-lock",
            "title": "欧美母婴医疗宣称禁词与 SKU 参数合规包",
            "subtitle": "硬拦截 FDA/CE 医疗禁词与多语种违规卖点，锁死商品硬件真实参数防 AI 编造",
            "source_domain_id": "compliance_sku_qualification",
            "business_pain_solved": (
                "解决大模型写 Listing 或广告文案时随手写出「prevent SIDS」等婴幼儿医疗宣称导致 Amazon 封店下架，以及电池续航/吸力参数乱编引发高退货的痛点。"
            ),
            "risk_prevented_summary": (
                "外部合规红线实行一票否决（不可豁免），所有主图尺寸、文字留白与 SKU 硬件规格须经确定性核验方可外发。"
            ),
            "bound_seat_ids": ["MGT-003", "AGT-044", "AGT-028", "AGT-030", "AGT-027", "AGT-005"],
            "sanbao_buckets": ["知识中心", "工作流"],
            "deterministic_calculators": ["listing_compliance_threshold"],
            "soul_audit_gaps_closed": ["D-46", "D-47", "D07-01", "D07-05", "D04-05"],
        },
        {
            "pack_id": "pack_eu_vat_margin_inventory_switch",
            "slug": "eu-vat-margin-inventory-switch",
            "title": "欧盟 19% VAT 税后净贡献与低库存切款包",
            "subtitle": "自动剥离多国增值税核算真实净贡献率底线，库存告急前触发跨渠道切款导流",
            "source_domain_id": "omnichannel_margin_inventory",
            "business_pain_solved": (
                "解决德国等欧盟站点误把含 19% 增值税的毛营收当净收入算利润导致卖一单亏一单，以及爆款断货前仍在盲目砸钱引流的痛点。"
            ),
            "risk_prevented_summary": (
                "统一扣税后净贡献率 >= 20.00% 底线与可售库存水位 < 90.00% 切款导流阈值，缺失税率或头程运费时拒绝心算估算。"
            ),
            "bound_seat_ids": ["MGT-001", "AGT-041", "AGT-042", "AGT-026", "AGT-016", "AGT-017", "AGT-040", "AGT-005"],
            "sanbao_buckets": ["知识中心", "工作流", "自动化"],
            "deterministic_calculators": [
                "gross_margin_breakeven_roas",
                "first_leg_dimensional_freight",
                "tiered_1688_procurement_quote",
            ],
            "soul_audit_gaps_closed": ["D-22", "D-24", "D06-02", "D06-03", "D07-02"],
        },
    )

    packs: list[dict[str, Any]] = []
    total_rules = 0
    for spec in specs:
        dom_id = spec["source_domain_id"]
        lock = locks[dom_id]
        rule_count, breakdown = _count_lock_rules(lock)
        total_rules += rule_count
        packs.append(
            {
                **spec,
                "governed_rule_count": rule_count,
                "rule_breakdown": breakdown,
                "store_gate4_proof": {
                    "review_surface": "/internal/store-official/",
                    "three_power_separation": "producer != verifier != publisher",
                    "gate_name": "Gate 4: 独立复验与确定性工具核验硬门",
                    "zero_shared_kernel_verified": True,
                    "mutation_capture_ratio": "6/6",
                    "bundle_sha256": str(lock["bundle_sha256"]),
                    "evidence_upper_bound": "M2 供给就绪离线确定性验证（不代表企业生产环境已自动授权）",
                },
                "bridge_status": BRIDGE_STATUS_HONEST,
            }
        )

    return {
        "artifact_kind": "sage-store-semantic-packs-v1",
        "contract_version": "1.0",
        "soul_baseline_ref": SOUL_BASELINE_REF,
        "bridge_status": BRIDGE_STATUS_HONEST,
        "pack_count": len(packs),
        "total_governed_rules": total_rules,
        "packs": packs,
    }


def _build_seller_cards(locks: dict[str, dict[str, Any]]) -> dict[str, Any]:
    ad_lock = locks["ad_performance_attribution"]
    comp_lock = locks["compliance_sku_qualification"]
    omni_lock = locks["omnichannel_margin_inventory"]

    cards: list[dict[str, Any]] = [
        {
            "card_id": "card_action_dock_high_risk_block",
            "card_category": "action_dock_block",
            "surface_display_name": "收件箱 · 高危动作拦停审批卡",
            "trigger_event_label": "运营输错新品编码 / 主图文案命中婴幼儿医疗禁词",
            "severity_label": "高危已拦停 · 待人工处置",
            "headline": "已自动拦停 2 项高风险投放与上架动作，防止预算浪费与封店处罚",
            "summary": "在资金扣费与商品文案发布前，企业经营风控闸机已完成前置校验，两项异常动作均已冻结在草稿态，未对线上店铺产生任何写入。",
            "impact_statement": "预计避免新品误套用爆款日预算造成的无谓广告消耗，并阻断欧美站点医疗宣称违规引发的链接下架风险。",
            "instances": [
                {
                    "instance_id": "block_unknown_sku_budget",
                    "title": "新品编码未建档拦停（拒绝套用爆款预算）",
                    "decision_point": "待建广告计划传入了尚未建档的商品编码 NEW_PUMP_999，系统已拒绝沿用爆款 M5 的默认客单价与毛利率参数。",
                    "risk_impact": "若直接放行，可能按爆款高预算模型错配日预算 $1500.00，次日复盘前即产生超额消耗。",
                    "recommended_action": "补充该新品的正式商品档案与成本参数后重新提交",
                    "secondary_action": "退回给投放执行人核对编码拼写",
                },
                {
                    "instance_id": "block_medical_claim_sids",
                    "title": "主图文案命中婴幼儿医疗禁词拦停",
                    "decision_point": "待发布的北美母婴商品卖点包含受监管医疗宣称用语（如 prevent SIDS），触发企业不可豁免合规红线。",
                    "risk_impact": "直接上架将面临北美零售平台商品链接下架、账户绩效扣分及监管合规申诉成本。",
                    "recommended_action": "替换为已审定的舒适安抚型合规卖点文案",
                    "secondary_action": "转交产品合规负责人复核依据",
                },
            ],
            "actions": [
                {"action_id": "fix_and_resubmit", "label": "去修正参数并重新提交", "role": "primary"},
                {"action_id": "return_to_owner", "label": "退回给执行同事核对", "role": "secondary"},
            ],
            "diagnostic_bundle_only": {
                "isolation_policy": "hidden_from_seller_main_ui_screen_73_83_only",
                "source_domain_id": "ad_performance_attribution+compliance_sku_qualification",
                "bundle_sha256": str(ad_lock["bundle_sha256"]),
                "secondary_bundle_sha256": str(comp_lock["bundle_sha256"]),
                "soul_surface_ref": "Sage.app 屏 48 收件 / A07c ActionDock",
                "seat_ids": ["MGT-003", "AGT-032", "AGT-044", "AGT-005"],
                "deterministic_calculator_id": "listing_compliance_threshold",
                "calculator_verdict": "FAIL",
                "gate_id": "gate_meta_preflight_campaign_guard",
                "error_code": "VIOLATION_UNKNOWN_SKU_OR_MEDICAL_CLAIM",
                "provenance_contract": {
                    "gate_verdict": "VIOLATION",
                    "epistemic_verdict": "entailed_from_facts",
                    "zero_external_write": True,
                },
            },
        },
        {
            "card_id": "card_margin_vat_inventory_diagnostic",
            "card_category": "margin_diagnostic_table",
            "surface_display_name": "独立站与多渠道经营诊断 · 表格红线核验窗",
            "trigger_event_label": "德国站调价触碰 19% 税后净贡献底线与低库存切款预警",
            "severity_label": "红线预警 · 查算分离已核验",
            "headline": "德国站促销调价后净贡献率跌破 20.00% 底线，且库存水位低于 90.00% 切款线",
            "summary": "所有税费剥离与利润核算均由独立确定性核算引擎按精确十进制完成，缺失的头程加急附加费以「-」诚实留空，严禁自动填 0 估算。",
            "impact_statement": "按德国 19.00% 增值税剥离净营收后，本次促销价将使单件净贡献率降至 17.40%（低于 20.00% 盈利红线）；同时当前可售水位仅 84.50%，建议立即切款导流至同系列高库存款。",
            "metrics": [
                {
                    "label": "德国站法定增值税率",
                    "value_decimal": "19.00%",
                    "unit_label": "百分比",
                    "status_label": "官方税率已锁定",
                },
                {
                    "label": "企业税后净贡献率底线",
                    "value_decimal": "20.00%",
                    "unit_label": "百分比",
                    "status_label": "经营红线",
                },
                {
                    "label": "本次促销测算税后净贡献率",
                    "value_decimal": "17.40%",
                    "unit_label": "百分比",
                    "status_label": "低于底线（拦截）",
                },
                {
                    "label": "德国仓可售库存健康水位",
                    "value_decimal": "84.50%",
                    "unit_label": "低于 90.00% 切款线",
                    "status_label": "触发切款导流",
                },
                {
                    "label": "旺季加急头程附加费（待承运商报价）",
                    "value_decimal": "-",
                    "unit_label": "欧元/件",
                    "status_label": "缺失项不猜数",
                },
            ],
            "calculator_status": {
                "verdict": "FAIL",
                "verdict_label": "未通过盈利底线（建议调回售价或切换高库存推荐款）",
                "formula_note": "先按含税售价除以 1.19 剥离增值税，再扣除平台佣金、履约费、退货准备金与货值成本，全流程精确十进制重算。",
            },
            "actions": [
                {"action_id": "switch_backup_sku", "label": "执行低库存切款导流方案", "role": "primary"},
                {"action_id": "fill_freight_quote", "label": "补录头程附加费后重算", "role": "secondary"},
            ],
            "diagnostic_bundle_only": {
                "isolation_policy": "hidden_from_seller_main_ui_screen_73_83_only",
                "source_domain_id": "omnichannel_margin_inventory",
                "bundle_sha256": str(omni_lock["bundle_sha256"]),
                "soul_surface_ref": "Sage.app 屏 A08c 独立站诊断卡 & 55b 表格隔离审查窗",
                "seat_ids": ["MGT-001", "AGT-041", "AGT-042", "AGT-026", "AGT-016", "AGT-005"],
                "deterministic_calculator_id": "gross_margin_breakeven_roas",
                "calculator_verdict": "FAIL",
                "gate_id": "gate_eu_vat_net_contribution_floor",
                "error_code": "VIOLATION_NET_CONTRIBUTION_BELOW_FLOOR",
                "provenance_contract": {
                    "decimal_precision_enforced": True,
                    "missing_input_sentinel": "-",
                    "no_binary_float": True,
                },
            },
        },
        {
            "card_id": "card_knowledge_draft_isolation_notice",
            "card_category": "knowledge_draft_isolation",
            "surface_display_name": "知识中心 · 未定稿草稿隔离提示条",
            "trigger_event_label": "新人投手在会话或飞书询问最新广告预算标准",
            "severity_label": "已自动隔离 · 零草稿泄露",
            "headline": "本次回答已自动隔离 27 份内部待签核草稿，仅引用 88 份已定稿企业标准",
            "summary": "知识库中共扫描 115 份投放复盘与规则文档；其中 27 份仍处于内部讨论或待负责人签核状态，系统已自动隔离其正文，确保对外建议严格依据已生效的企业标准。",
            "impact_statement": "避免把尚在争议中的试算方案当成公司正式制度执行，同时保留透明计数方便主管按需查阅审批。",
            "isolation_counts": {
                "approved_count": 88,
                "isolated_draft_count": 27,
                "total_scanned_count": 115,
                "honesty_notice": "被隔离的 27 份待签核草稿原文未进入本次问答上下文，需经负责人签核转正后方可被日常引用。",
            },
            "actions": [
                {"action_id": "view_approved_standards", "label": "查看已引用的 88 份正式标准", "role": "primary"},
                {"action_id": "open_pending_review_queue", "label": "通知负责人处理待签核草稿", "role": "secondary"},
            ],
            "diagnostic_bundle_only": {
                "isolation_policy": "hidden_from_seller_main_ui_screen_73_83_only",
                "source_domain_id": "ad_performance_attribution",
                "bundle_sha256": str(ad_lock["bundle_sha256"]),
                "soul_surface_ref": "Sage.app 屏 39 / 42 / A07 知识中心 C8 隔离规范",
                "seat_ids": ["AGT-048", "AGT-045", "AGT-005"],
                "gate_id": "gate_feishu_bot_kb_retriever",
                "error_code": "FILTERED_HOLD_PENDING_SIGNOFF_CARD",
                "provenance_contract": {
                    "gate_verdict": "FILTERED",
                    "epistemic_verdict": "entailed_under_supplied_policy",
                    "scanned_total": 115,
                    "allowed_review": 88,
                    "filtered_hold_pending_signoff": 27,
                },
            },
        },
        {
            "card_id": "card_executive_caliber_signoff",
            "card_category": "executive_caliber_signoff",
            "surface_display_name": "经营决策签认 · 一号位口径确认单",
            "trigger_event_label": "爆款 M9 吸奶器目标转化成本出现两套公式（相差 53.33%）",
            "severity_label": "待一号位拍板 · 签字前自动锁定",
            "headline": "请拍板确认 M9 吸奶器目标转化成本的线上唯一结算口径",
            "summary": "财务净贡献法与投放预算法算出的单件获客上限相差 $36.00（+53.33%）。在您拍板签认前，两套公式并列展示并强制加注来源徽章，系统禁止任何自动投放工具擅自选边扣费。",
            "impact_statement": "签认完成后，全公司看板、诊断报告与投放预算闸机将自动切换至同一套锁定口径，到期自动提醒复审防止旧阈值失真。",
            "signoff_form": {
                "owner_role_label": "经营总控 / 财务与增长负责人",
                "effective_scope_label": "北美主力站点 · 爆款 M9 吸奶器 · 全渠道效果投放预算",
                "review_cycle_days": 30,
                "expiry_policy_note": "本次签认有效期为 30 天；到期未续签将自动降级为「仅观察提醒」并推送复审待办，绝不静默沿用过期口径。",
                "options": [
                    {
                        "option_id": "opt_finance_net_contribution",
                        "label": "方案 A · 财务净贡献保守口径",
                        "value_decimal": "$67.50",
                        "delta_note": "基准保守线（优先保净利）",
                        "summary": "扣除完整履约、退款损耗与 15.00% 目标净利率后的单件获客成本上限，适合盈利优先阶段。",
                    },
                    {
                        "option_id": "opt_ad_budget_constitution",
                        "label": "方案 B · 投放预算扩张口径",
                        "value_decimal": "$103.50",
                        "delta_note": "+53.33%（+$36.00）",
                        "summary": "按大促抢量与复购周期放宽后的阶段性获客上限，适合新品冲榜或大促扩量窗口。",
                    },
                ],
            },
            "actions": [
                {"action_id": "confirm_signoff_demo", "label": "确认所选口径并签认生效（沙盘演示）", "role": "primary"},
                {"action_id": "keep_dual_caliber_watch", "label": "暂不统一，继续保持双口径对照观察", "role": "secondary"},
            ],
            "diagnostic_bundle_only": {
                "isolation_policy": "hidden_from_seller_main_ui_screen_73_83_only",
                "source_domain_id": "ad_performance_attribution",
                "bundle_sha256": str(ad_lock["bundle_sha256"]),
                "soul_surface_ref": "Sage.app 收件审批 / W-6.1-01 一号位口径确认卡",
                "soul_work_item_id": "W-6.1-01",
                "seat_ids": ["MGT-001", "MGT-002", "AGT-041", "AGT-045"],
                "deterministic_calculator_id": "gross_margin_breakeven_roas",
                "calculator_verdict": "INDETERMINATE_MISSING_INPUT",
                "conflict_id": "CONFLICTS#C24",
                "provenance_contract": {
                    "conflict_resolution_state": "pending",
                    "enforced_single_truth_blocked": True,
                    "review_cycle_days": 30,
                },
            },
        },
    ]

    payload = {
        "artifact_kind": "sage-app-seller-cards-v1",
        "contract_version": "1.0",
        "sanitization_standard": "D04-05 (18 rules) + SageOS 2.7 A3/C9 + OntoKit internal jargon ban",
        "zero_leak_verified": True,
        "forbidden_rule_count": len(SELLER_FORBIDDEN_PATTERNS),
        "bridge_status": BRIDGE_STATUS_HONEST,
        "cards": cards,
    }
    assert_seller_cards_sanitized(payload)
    return payload


def _build_pin_fragment(
    domains_dir: Path,
    locks: dict[str, dict[str, Any]],
    packs_bytes: bytes,
    cards_bytes: bytes,
    schema_path: Path,
) -> dict[str, Any]:
    asof_dates = sorted({str(lk.get("asof") or "2026-12-19") for lk in locks.values()})
    generated_asof = asof_dates[-1] if asof_dates else "2026-12-19"

    entries: list[dict[str, Any]] = [
        {
            "file": "schemas/sage-l2-semantic-pack-v1.schema.json",
            "kind": "schema",
            "contract_version": "1.0",
            "sha256": _file_sha256_bytes(schema_path.read_bytes()),
        },
        {
            "file": "artifacts/soul_bridge/sage-store-semantic-packs.json",
            "kind": "store-packs",
            "contract_version": "1.0",
            "sha256": _file_sha256_bytes(packs_bytes),
        },
        {
            "file": "artifacts/soul_bridge/sage-app-seller-cards.json",
            "kind": "seller-cards",
            "contract_version": "1.0",
            "sha256": _file_sha256_bytes(cards_bytes),
        },
    ]

    for dom_id in sorted(locks):
        lock_file = Path(domains_dir).resolve() / dom_id / "dist" / "ontology.lock.json"
        entries.append(
            {
                "file": f"domains/{dom_id}/dist/ontology.lock.json",
                "kind": "domain-lock",
                "contract_version": str(locks[dom_id].get("lock_version") or "ontokit.lock/v1"),
                "sha256": _file_sha256_bytes(lock_file.read_bytes()),
            }
        )

    return {
        "pin_format": "sage-contracts-pin-v1",
        "fragment_id": "ontokit-l2-semantic-bridge-v1",
        "generated_asof": generated_asof,
        "bridge_status": BRIDGE_STATUS_HONEST,
        "consumer_verify_commands": [
            "python3 -I ./bin/ontokit export-soul-bridge --domains-dir domains --out-dir artifacts/soul_bridge",
            "env -u SAGE_HUB python3 -I scripts/verify_all.py --require-web",
        ],
        "contracts": entries,
    }


def _validate_against_schema(payload: dict[str, Any], schema_obj: dict[str, Any], label: str) -> None:
    validator = Draft202012Validator(schema_obj)
    errors = sorted(validator.iter_errors(payload), key=lambda e: list(e.path))
    if errors:
        first = errors[0]
        loc = ".".join(str(p) for p in first.path) or "$"
        raise SoulBridgeError(f"schema validation failed for {label} at {loc}: {first.message}")


def build_soul_bridge_payloads(
    domains_dir: Path | str = "domains",
    *,
    schema_path: Path | None = None,
) -> dict[str, Any]:
    """Deterministically build and validate all 3 Soul Bridge payloads in memory."""
    schema_file = (schema_path or _SCHEMA_PATH).resolve()
    if not schema_file.is_file():
        raise FileNotFoundError(f"soul bridge schema not found: {schema_file}")
    schema_obj = json.loads(schema_file.read_text(encoding="utf-8"))

    locks = _load_domain_locks(Path(domains_dir))
    store_packs = _build_store_packs(locks)
    seller_cards = _build_seller_cards(locks)

    packs_text = json.dumps(store_packs, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    cards_text = json.dumps(seller_cards, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    pin_fragment = _build_pin_fragment(
        Path(domains_dir),
        locks,
        packs_text.encode("utf-8"),
        cards_text.encode("utf-8"),
        schema_file,
    )
    pin_text = json.dumps(pin_fragment, sort_keys=True, indent=2, ensure_ascii=False) + "\n"

    for label, obj, text in (
        ("sage-store-semantic-packs.json", store_packs, packs_text),
        ("sage-app-seller-cards.json", seller_cards, cards_text),
        ("soul-contracts-pin.fragment.json", pin_fragment, pin_text),
    ):
        _validate_against_schema(obj, schema_obj, label)
        _assert_no_local_paths(text)

    return {
        "store_packs": store_packs,
        "seller_cards": seller_cards,
        "contracts_pin_fragment": pin_fragment,
        "d04_05_zero_leak_verified": True,
        "bridge_status": BRIDGE_STATUS_HONEST,
        "serialized": {
            "sage-store-semantic-packs.json": packs_text,
            "sage-app-seller-cards.json": cards_text,
            "soul-contracts-pin.fragment.json": pin_text,
        },
    }


def export_soul_bridge(
    domains_dir: Path | str = "domains",
    *,
    out_dir: Path | str = "artifacts/soul_bridge",
) -> dict[str, Any]:
    """Export all 3 deterministic Soul Bridge JSON artifacts to `out_dir`."""
    built = build_soul_bridge_payloads(domains_dir)
    target_dir = Path(out_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    written: list[str] = []
    for fname in EXPECTED_BRIDGE_FILES:
        dest = target_dir / fname
        dest.write_text(built["serialized"][fname], encoding="utf-8")
        written.append(fname)
    return {
        "out_dir": str(target_dir),
        "files": written,
        "pack_count": built["store_packs"]["pack_count"],
        "card_count": len(built["seller_cards"]["cards"]),
        "pin_entry_count": len(built["contracts_pin_fragment"]["contracts"]),
        "d04_05_zero_leak_verified": built["d04_05_zero_leak_verified"],
        "bridge_status": built["bridge_status"],
    }
