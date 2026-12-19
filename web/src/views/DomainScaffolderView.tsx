import { Check, CheckCircle2, Copy, Download, Lock, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAudienceLens } from "../context/AudienceLensContext";
import type { EngineClient } from "../runtime/engineClient";
import type {
  EpistemicKind,
  GovernanceState,
  QualifierProfileName,
  ScaffoldPreviewInput,
  ScaffoldPreviewResponse,
  WorkbenchBundle,
} from "../types/workbench";
import { copyToClipboard, downloadTextFile } from "../utils/contractHelpers";
import { GLOSSARY_HINTS } from "../utils/plainLanguageMap";
import { Badge } from "../components/ui/Badge";
import { FlatPanel } from "../components/ui/FlatPanel";
import { SolidButton } from "../components/ui/SolidButton";

const TODO_RE = /TODO-confirm:\s*\S/;

const WIZARD_STEPS = [
  { id: "step-profile", label: "1. 选跨境限定词 Profile" },
  { id: "step-contract", label: "2. 录入五元组契约" },
  { id: "step-bypass", label: "3. 声明旁路棘轮" },
  { id: "step-preview", label: "4. 零共享预检与导出" },
] as const;

const QUICK_PRESETS: Array<{
  domain_id: string;
  title: string;
  profile: QualifierProfileName;
  cw_term: string;
  precision: "exact" | "narrow";
  diff_note: string;
}> = [
  {
    domain_id: "after_sales_refund_risk",
    title: "跨境售后退款与拒付风控域",
    profile: "omnichannel_margin_inventory",
    cw_term: "shopify_refund_event",
    precision: "narrow",
    diff_note: "Shopify 退款事件仅含商品实付金额，不包含银行拒付罚金与跨境退仓头程运费差集。",
  },
  {
    domain_id: "creator_seeding_roi",
    title: "红人寄样与长尾转化归因域",
    profile: "ad_performance_attribution",
    cw_term: "tiktok_spark_sample_cost",
    precision: "narrow",
    diff_note: "达人寄样平台报表只统计样品货值，未计入国际快递履约费与二次剪辑人力成本。",
  },
  {
    domain_id: "eu_mdr_label_audit",
    title: "欧洲 MDR 包装多语种合规审计域",
    profile: "compliance_sku_qualification",
    cw_term: "eu_ifu_warning_claim",
    precision: "exact",
    diff_note: "",
  },
  {
    domain_id: "global_coupon_leak_guard",
    title: "多国折扣码泄漏与劫持风控域",
    profile: "affiliate_brand_guard",
    cw_term: "coupon_extension_click",
    precision: "narrow",
    diff_note: "浏览器插件劫持归因点击不代表新增需求，需与官方邮件/SMS 留存券码口径严格区隔。",
  },
];

interface DomainScaffolderViewProps {
  bundle: WorkbenchBundle;
  client: EngineClient;
}

export function DomainScaffolderView({ bundle, client }: DomainScaffolderViewProps) {
  const { isBusiness } = useAudienceLens();
  const [domainId, setDomainId] = useState("after_sales_refund_risk");
  const [title, setTitle] = useState("跨境售后退款与拒付风控域");
  const [profile, setProfile] = useState<QualifierProfileName>("omnichannel_margin_inventory");
  const [qualifiers, setQualifiers] = useState<Record<string, string>>(
    () => ({ ...bundle.qualifier_profiles.omnichannel_margin_inventory.default_qualifiers }),
  );
  const [cwSystem, setCwSystem] = useState("Shopify");
  const [cwExtTerm, setCwExtTerm] = useState("shopify_refund_event");
  const [cwIntTerm, setCwIntTerm] = useState("sku_code");
  const [cwPrecision, setCwPrecision] = useState<"exact" | "narrow" | "broad" | "derived" | "unmapped">("narrow");
  const [cwDiffNote, setCwDiffNote] = useState(
    "Shopify 退款事件仅含商品实付金额，不包含银行拒付罚金与跨境退仓头程运费差集。",
  );
  const [epistemicKind, setEpistemicKind] = useState<EpistemicKind>("supplied_policy");
  const [policyOwner, setPolicyOwner] = useState("risk-finance-owner");
  const [reviewCycleDays, setReviewCycleDays] = useState("90");
  const [policyValue, setPolicyValue] = useState("TODO-confirm: 请财务与客服一号位确认拒付拦截阈值");
  const [requestedGov, setRequestedGov] = useState<GovernanceState>("shadow_audit");
  const [bypassGlob, setBypassGlob] = useState("ad_growth/**/*.py");
  const [bypassPattern, setBypassPattern] = useState("99999.5");
  const [bypassMax, setBypassMax] = useState("0");

  const [previewTab, setPreviewTab] = useState<"yaml" | "contracts" | "lock">("yaml");
  const [preview, setPreview] = useState<ScaffoldPreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedTab, setCopiedTab] = useState(false);
  const [activeStep, setActiveStep] = useState<string>("step-profile");
  const timerRef = useRef<number | null>(null);

  const profileSpec = bundle.qualifier_profiles[profile];

  const hasTodoPlaceholder = useMemo(() => {
    if (TODO_RE.test(policyValue)) return true;
    return Object.values(qualifiers).some((v) => TODO_RE.test(v));
  }, [policyValue, qualifiers]);

  // Auto-downgrade to shadow_audit whenever TODO-confirm placeholder reappears.
  useEffect(() => {
    if (hasTodoPlaceholder && requestedGov === "enforced") {
      setRequestedGov("shadow_audit");
    }
  }, [hasTodoPlaceholder, requestedGov]);

  const inputPayload = useMemo<ScaffoldPreviewInput>(
    () => ({
      domain_id: domainId,
      title,
      qualifier_profile: profile,
      requested_governance_state: hasTodoPlaceholder && requestedGov === "enforced" ? "shadow_audit" : requestedGov,
      crosswalk: {
        external_system: cwSystem,
        external_term: cwExtTerm,
        internal_term: cwIntTerm,
        match_precision: cwPrecision,
        difference_note: cwDiffNote,
      },
      caliber: {
        qualifiers,
      },
      policy: {
        epistemic_kind: epistemicKind,
        value: policyValue,
      },
    }),
    [domainId, title, profile, requestedGov, hasTodoPlaceholder, cwSystem, cwExtTerm, cwIntTerm, cwPrecision, cwDiffNote, qualifiers, epistemicKind, policyValue],
  );

  const runPreview = async (payload: ScaffoldPreviewInput) => {
    setBusy(true);
    try {
      const res = await client.previewScaffold(payload);
      setPreview(res);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void runPreview(inputPayload);
    }, 180);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputPayload]);

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setDomainId(preset.domain_id);
    setTitle(preset.title);
    setProfile(preset.profile);
    setQualifiers({ ...bundle.qualifier_profiles[preset.profile].default_qualifiers });
    setCwExtTerm(preset.cw_term);
    setCwPrecision(preset.precision);
    setCwDiffNote(preset.diff_note);
  };

  const handleProfileChange = (nextProf: QualifierProfileName) => {
    setProfile(nextProf);
    setQualifiers({ ...bundle.qualifier_profiles[nextProf].default_qualifiers });
  };

  const handleExportBundle = () => {
    if (!preview?.domain_yaml) return;
    downloadTextFile(`${domainId}.domain.yaml`, preview.domain_yaml, "text/yaml;charset=utf-8");
    if (preview.contracts_py) {
      downloadTextFile(`${domainId}.contracts.py`, preview.contracts_py, "text/x-python;charset=utf-8");
    }
  };

  const activeCode =
    previewTab === "yaml"
      ? preview?.domain_yaml ?? ""
      : previewTab === "contracts"
        ? preview?.contracts_py ?? "# 当前校验未通过，修复违规项后自动生成 100% 纯标准库 contracts.py。"
        : preview?.lock_json ?? "// 当前校验未通过，修复违规项后自动计算 ontology.lock.json。";

  const handleCopyActiveCode = () => {
    void copyToClipboard(activeCode).then((ok) => {
      if (!ok) return;
      setCopiedTab(true);
      window.setTimeout(() => setCopiedTab(false), 1400);
    });
  };

  const nonExactMissingNote = cwPrecision !== "exact" && !cwDiffNote.trim();
  const enforcedLocked = hasTodoPlaceholder || Boolean(preview?.validation.enforced_promotion_locked);

  return (
    <div className="space-y-4">
      {/* 4-Step Wizard Bar */}
      <FlatPanel className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {WIZARD_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setActiveStep(st.id);
                document.getElementById(st.id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }}
              className={`whitespace-nowrap rounded border px-2.5 py-1 ${
                activeStep === st.id
                  ? "border-outline-strong bg-container-low font-semibold text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-container-low"
              }`}
            >
              {idx > 0 ? `› ${st.label}` : st.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_PRESETS.slice(1).map((p) => (
            <button
              key={p.domain_id}
              type="button"
              onClick={() => applyPreset(p)}
              className="whitespace-nowrap rounded border border-outline bg-container px-2 py-1 text-xs text-ink-secondary hover:border-outline-strong hover:text-ink-primary"
            >
              模板：{p.domain_id}
            </button>
          ))}
        </div>
      </FlatPanel>

      {/* Main Split: Left Form / Right Live Preview & Zero-Shared Precheck */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Left Guardrailed Form */}
        <FlatPanel className="divide-y divide-outline overflow-hidden">
          <div id="step-profile" className="space-y-3 p-4">
            <h2 className="font-display text-sm font-semibold text-ink-primary">
              {isBusiness ? "1. 选择跨境业务场景与基础口径模板" : "1. 业务域标识与 DomainQualifierProfile"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">域 ID (slug)</span>
                <input
                  type="text"
                  value={domainId}
                  onChange={(e) => setDomainId(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none focus:border-outline-strong"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">业务域标题</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 text-xs text-ink-primary outline-none focus:border-outline-strong"
                />
              </label>
            </div>
            <label className="block text-xs">
              <span className="mb-1 block text-ink-secondary">内置限定词 Profile</span>
              <select
                value={profile}
                onChange={(e) => handleProfileChange(e.target.value as QualifierProfileName)}
                className="w-full rounded border border-outline-strong bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
              >
                {Object.keys(bundle.qualifier_profiles).map((pName) => (
                  <option key={pName} value={pName}>{pName}</option>
                ))}
              </select>
            </label>

            {profileSpec && Object.keys(qualifiers).length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {Object.entries(qualifiers).map(([qk, qv]) => {
                  const enumOpts = profileSpec.enums[qk] ?? [];
                  return (
                    <label key={qk} className="block text-xs">
                      <span className="mb-1 block font-mono text-ink-secondary">{qk}</span>
                      <input
                        list={`qual-opts-${qk}`}
                        value={qv}
                        onChange={(e) => setQualifiers((prev) => ({ ...prev, [qk]: e.target.value }))}
                        className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none focus:border-outline-strong"
                      />
                      {enumOpts.length > 0 && (
                        <datalist id={`qual-opts-${qk}`}>
                          {enumOpts.map((opt) => (
                            <option key={opt} value={opt} />
                          ))}
                        </datalist>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div id="step-contract" className="space-y-3 p-4">
            <h2 className="font-display text-sm font-semibold text-ink-primary" title={GLOSSARY_HINTS.sssom}>
              {isBusiness
                ? "2. 跨平台字段差异对账（必填差异说明）与老板红线"
                : "2. SSSOM 映射防呆与认知分流策略"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">外部系统</span>
                <input
                  value={cwSystem}
                  onChange={(e) => setCwSystem(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 text-xs text-ink-primary outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">外部术语</span>
                <input
                  value={cwExtTerm}
                  onChange={(e) => setCwExtTerm(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">内部主键</span>
                <input
                  value={cwIntTerm}
                  onChange={(e) => setCwIntTerm(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">
                  {isBusiness ? "跨平台字段差异等级" : "match_precision"}
                </span>
                <select
                  value={cwPrecision}
                  onChange={(e) =>
                    setCwPrecision(e.target.value as "exact" | "narrow" | "broad" | "derived" | "unmapped")
                  }
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                >
                  <option value="exact">{isBusiness ? "完全等价 (exact)" : "exact"}</option>
                  <option value="narrow">{isBusiness ? "窄于内部口径 (narrow)" : "narrow"}</option>
                  <option value="broad">{isBusiness ? "宽于内部口径 (broad)" : "broad"}</option>
                  <option value="derived">{isBusiness ? "换算衍生口径 (derived)" : "derived"}</option>
                  <option value="unmapped">{isBusiness ? "暂未对账 (unmapped)" : "unmapped"}</option>
                </select>
              </label>
              <label className="block text-xs sm:col-span-2">
                <span className={`mb-1 block ${nonExactMissingNote ? "font-semibold text-danger-fg" : "text-ink-secondary"}`}>
                  {isBusiness ? "平台差异说明" : "difference_note"}{" "}
                  {cwPrecision !== "exact" ? "*必填" : "（完全等价可留空）"}
                </span>
                <input
                  value={cwDiffNote}
                  onChange={(e) => setCwDiffNote(e.target.value)}
                  placeholder="说明外部口径与内部主键语义差集…"
                  className={`w-full rounded border bg-container px-2.5 py-1.5 text-xs text-ink-primary outline-none ${
                    nonExactMissingNote ? "border-danger-border" : "border-outline"
                  }`}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs" title={GLOSSARY_HINTS.epistemic}>
                <span className="mb-1 block text-ink-secondary">
                  {isBusiness ? "规则性质分类" : "epistemic_kind"}
                </span>
                <select
                  value={epistemicKind}
                  onChange={(e) => setEpistemicKind(e.target.value as EpistemicKind)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                >
                  <option value="supplied_policy">{isBusiness ? "老板拍板红线 (supplied_policy)" : "supplied_policy"}</option>
                  <option value="fact">{isBusiness ? "客观事实 (fact)" : "fact"}</option>
                </select>
              </label>
              {epistemicKind === "supplied_policy" && (
                <>
                  <label className="block text-xs">
                    <span className="mb-1 block text-ink-secondary">owner *必填</span>
                    <input
                      value={policyOwner}
                      onChange={(e) => setPolicyOwner(e.target.value)}
                      className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block text-ink-secondary">review_cycle_days *必填</span>
                    <input
                      value={reviewCycleDays}
                      onChange={(e) => setReviewCycleDays(e.target.value)}
                      className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono tabular-nums text-xs text-ink-primary outline-none"
                    />
                  </label>
                </>
              )}
            </div>

            <label className="block text-xs">
              <span className="mb-1 block text-ink-secondary">策略阈值 value（清空 TODO-confirm: 后自动解锁 Enforced）</span>
              <input
                value={policyValue}
                onChange={(e) => setPolicyValue(e.target.value)}
                className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
              />
            </label>

            {/* Physical Promotion Hard Lock */}
            <div className="space-y-2 pt-1">
              <span className="block text-xs text-ink-secondary">目标治理状态</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRequestedGov("shadow_audit")}
                  className={`whitespace-nowrap rounded border px-3 py-1.5 text-xs ${
                    requestedGov === "shadow_audit"
                      ? "border-outline-strong bg-container-low font-semibold text-ink-primary"
                      : "border-outline bg-container text-ink-secondary"
                  }`}
                >
                  {isBusiness ? "试运行观察（推荐）" : "Shadow Audit (影子审计)"}
                </button>
                <SolidButton
                  variant={requestedGov === "enforced" ? "primary" : "secondary"}
                  disabled={enforcedLocked}
                  onClick={() => setRequestedGov("enforced")}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {enforcedLocked
                    ? isBusiness
                      ? "已上锁生效 · 签字前物理锁死"
                      : "Enforced · 已物理锁死"
                    : isBusiness
                      ? "已上锁生效（线上自动拦截）"
                      : "Enforced (生产强拦截)"}
                </SolidButton>
              </div>
              {enforcedLocked && (
                <p className="text-xs text-warn-fg">
                  检测到未确认 <span className="font-mono">TODO-confirm:</span> 占位符；清除后 <span className="font-mono">Enforced</span> 自动解锁。
                </p>
              )}
            </div>
          </div>

          <div id="step-bypass" className="space-y-3 p-4">
            <h2 className="font-display text-sm font-semibold text-ink-primary" title={GLOSSARY_HINTS.bypass_ratchet}>
              {isBusiness ? "3. 登记老代码里写死的旧隐患封顶值" : "3. 声明硬编码旁路棘轮 (Forbidden Bypass)"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">file_glob</span>
                <input
                  value={bypassGlob}
                  onChange={(e) => setBypassGlob(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">pattern</span>
                <input
                  value={bypassPattern}
                  onChange={(e) => setBypassPattern(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-ink-secondary">max_allowed_occurrences</span>
                <input
                  value={bypassMax}
                  onChange={(e) => setBypassMax(e.target.value)}
                  className="w-full rounded border border-outline bg-container px-2.5 py-1.5 font-mono tabular-nums text-xs text-ink-primary outline-none"
                />
              </label>
            </div>
          </div>
        </FlatPanel>

        {/* Right Live Compile & Zero-Shared Precheck Panel */}
        <FlatPanel className="flex flex-col overflow-hidden">
          <div id="step-preview" className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {preview?.validation.ok ? (
                <Badge tone="pass">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  PASS · 0 errors · {preview.validation.todo_confirm_blockers.length} TODO blockers
                </Badge>
              ) : (
                <Badge tone="danger">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  FAIL · {preview?.validation.errors.length ?? 0} errors
                </Badge>
              )}
              <button
                type="button"
                onClick={() => void runPreview(inputPayload)}
                className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-ink-primary"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                刷新
              </button>
            </div>

            <SolidButton variant="primary" disabled={!preview?.domain_yaml} onClick={handleExportBundle}>
              <Download className="h-3.5 w-3.5" />
              导出契约包 (domain.yaml + contracts.py)
            </SolidButton>
          </div>

          {preview && preview.validation.errors.length > 0 && (
            <ul className="divide-y divide-danger-border border-b border-danger-border bg-danger-bg px-4 py-2 text-xs text-danger-fg">
              {preview.validation.errors.map((err, idx) => (
                <li key={idx} className="py-1 font-mono">
                  [{err.code}] {err.item_id}: {err.message}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline bg-container-low px-4 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["yaml", "domain.yaml (SSOT)"],
                  ["contracts", "contracts.py (100% Python 标准库)"],
                  ["lock", "ontology.lock.json (Canonical SHA-256)"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreviewTab(id)}
                  className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                    previewTab === id
                      ? "border-outline-strong bg-container font-semibold text-ink-primary"
                      : "border-transparent text-ink-secondary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopyActiveCode}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-ink-secondary hover:text-ink-primary"
            >
              {copiedTab ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedTab ? "已复制" : "复制"}
            </button>
          </div>

          <pre className="max-h-[540px] flex-1 overflow-auto bg-code p-4 font-mono text-xs leading-relaxed text-ink-primary">
            <code>{activeCode}</code>
          </pre>
        </FlatPanel>
      </div>
    </div>
  );
}
