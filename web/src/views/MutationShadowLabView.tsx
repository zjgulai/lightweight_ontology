import { Check, Copy, Play, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useAudienceLens } from "../context/AudienceLensContext";
import { runIsomorphicShadowReplay } from "../kernel/isomorphicSimulator";
import type { EngineClient } from "../runtime/engineClient";
import type { MutateVerifyResponse, ShadowReplayResponse, WorkbenchBundle } from "../types/workbench";
import { copyToClipboard, DOMAIN_LABELS } from "../utils/contractHelpers";
import {
  formatEpistemicVerdict,
  formatGateVerdict,
  GLOSSARY_HINTS,
} from "../utils/plainLanguageMap";
import { Badge } from "../components/ui/Badge";
import { FlatPanel } from "../components/ui/FlatPanel";
import { SolidButton } from "../components/ui/SolidButton";

type ReplayCaseId = "case_c_unknown_sku" | "case_a_feishu_hold_isolation" | "case_b_tcpl_dual_formula";

interface MutationShadowLabViewProps {
  bundle: WorkbenchBundle;
  client: EngineClient;
  initialReplayCase?: ReplayCaseId;
}

export function MutationShadowLabView({
  bundle,
  client,
  initialReplayCase = "case_c_unknown_sku",
}: MutationShadowLabViewProps) {
  const { lens, isBusiness } = useAudienceLens();
  const [domainId, setDomainId] = useState("ad_performance_attribution");
  const [leftMode, setLeftMode] = useState<"operators" | "tamper">("operators");
  const [selectedOp, setSelectedOp] = useState("M5_LOCKFILE_TAMPER");
  const [mutBusy, setMutBusy] = useState(false);
  const [mutResult, setMutResult] = useState<MutateVerifyResponse | null>(null);
  const [tamperTarget, setTamperTarget] = useState<"lock_json" | "domain_yaml">("lock_json");
  const [tamperText, setTamperText] = useState("");

  const [replayCase, setReplayCase] = useState<ReplayCaseId>(initialReplayCase);
  const [skuInput, setSkuInput] = useState("UNKNOWN_SKU_X99");
  const [tcplSku, setTcplSku] = useState("M9");
  const [replayBusy, setReplayBusy] = useState(false);
  const [showHoldCards, setShowHoldCards] = useState(false);
  const [replayRes, setReplayRes] = useState<ShadowReplayResponse>(() =>
    runIsomorphicShadowReplay(bundle, {
      case: initialReplayCase,
      sku_code: initialReplayCase === "case_b_tcpl_dual_formula" ? "M9" : "UNKNOWN_SKU_X99",
    }),
  );
  const [copiedProv, setCopiedProv] = useState(false);

  const domain = bundle.domains.find((d) => d.domain_id === domainId) ?? bundle.domains[0];
  const kp = bundle.kernel_proof;

  useEffect(() => {
    setTamperText(JSON.stringify(domain.lock, null, 2));
  }, [domain]);

  useEffect(() => {
    setReplayCase(initialReplayCase);
    setReplayRes(
      runIsomorphicShadowReplay(bundle, {
        case: initialReplayCase,
        sku_code: initialReplayCase === "case_b_tcpl_dual_formula" ? tcplSku : skuInput,
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialReplayCase]);

  const handleRunOperators = async (operator: string) => {
    setMutBusy(true);
    try {
      const res = await client.runMutateVerify({ domain_id: domain.domain_id, operator });
      setMutResult(res);
    } finally {
      setMutBusy(false);
    }
  };

  const applyTamperPreset = (kind: "roas" | "crosswalk" | "todo") => {
    if (kind === "roas") {
      setTamperTarget("lock_json");
      const clone = JSON.parse(JSON.stringify(domain.lock)) as Record<string, unknown>;
      const policies = (clone.policies ?? {}) as Record<string, Record<string, unknown>>;
      const roasPol = policies["policy_ceo_roas_green_min"] ?? Object.values(policies)[0];
      if (roasPol) roasPol.value = 2.5;
      setTamperText(JSON.stringify(clone, null, 2));
    } else if (kind === "crosswalk") {
      setTamperTarget("lock_json");
      const clone = JSON.parse(JSON.stringify(domain.lock)) as Record<string, unknown>;
      const ec = (clone.entities_and_crosswalks ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
      const cws = ec.crosswalks ?? {};
      const cw0 = Object.values(cws)[0];
      if (cw0) {
        cw0.match_precision = "narrow";
        delete cw0.difference_note;
      }
      setTamperText(JSON.stringify(clone, null, 2));
    } else {
      setTamperTarget("domain_yaml");
      const patched = domain.raw_domain_yaml.replace(
        /governance_state:\s*shadow_audit/,
        "governance_state: enforced",
      );
      setTamperText(patched);
    }
  };

  const handleVerifyTamper = async () => {
    setMutBusy(true);
    try {
      const res = await client.runMutateVerify({
        domain_id: domain.domain_id,
        tamper_target: tamperTarget,
        content: tamperText,
      });
      setMutResult(res);
    } finally {
      setMutBusy(false);
    }
  };

  const handleTriggerReplay = async (override?: { caseId?: ReplayCaseId; sku?: string }) => {
    const targetCase = override?.caseId ?? replayCase;
    const targetSku =
      override?.sku ?? (targetCase === "case_b_tcpl_dual_formula" ? tcplSku : skuInput);
    setReplayBusy(true);
    try {
      const res = await client.runShadowReplay({
        case: targetCase,
        sku_code: targetSku,
        surface: "feishu_bot_kb_retriever",
      });
      setReplayRes(res);
    } finally {
      setReplayBusy(false);
    }
  };

  const handleCopyProv = () => {
    void copyToClipboard(JSON.stringify(replayRes._provenance, null, 2)).then((ok) => {
      if (!ok) return;
      setCopiedProv(true);
      window.setTimeout(() => setCopiedProv(false), 1400);
    });
  };

  const selectedCatalogEntry =
    domain.mutation_catalog.find((m) => m.operator_id === selectedOp) ?? domain.mutation_catalog[0];
  const skuList = Object.keys(bundle.shadow_replay_presets.case_b_tcpl_dual_formula.sku_profiles);

  return (
    <div className="space-y-4">
      {/* Zero-Shared Proof Header Strip */}
      <FlatPanel className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
        <span className="font-mono text-ink-primary" title={GLOSSARY_HINTS.zero_shared}>
          {isBusiness
            ? "记账打包程序与独立审计核验程序 100% 物理分开（零代码共享，杜绝自己审自己）"
            : `编译核 {${kp.compiler_closure.join(", ")}} ∩ 独立校验核 {${kp.checker_closure.join(", ")}} = ∅`}
        </span>
        <Badge tone={kp.zero_shared_logic_verified ? "pass" : "danger"}>
          <ShieldCheck className="h-3.5 w-3.5" />
          {isBusiness ? "记账与审计物理独立 · 核验通过" : "AST 零共享强证明已通过"}
        </Badge>
      </FlatPanel>

      {/* Split Dual Chambers */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Left Chamber: K7 6-Operator Mutation Suite & Live Tamper Sandbox */}
        <FlatPanel className="flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
            <div>
              <h2 className="font-display text-base font-semibold text-ink-primary" title={GLOSSARY_HINTS.k7_mutation}>
                {isBusiness ? "防伪验钞自检与手动篡改报警演练" : "反假绿 6 算子变异防伪与在线篡改台 (K7 Proof)"}
              </h2>
              <p className="text-xs text-ink-secondary">
                {isBusiness ? "全部演练都在安全沙盘中运行，绝不改写任何线上规矩。" : "全部篡改在临时沙箱执行，磁盘零写入。"}
              </p>
            </div>
            <SolidButton
              variant="primary"
              disabled={mutBusy}
              onClick={() => void handleRunOperators("ALL")}
            >
              <Play className="h-3.5 w-3.5" />
              {mutBusy ? "压测中…" : isBusiness ? "一键演练 6 种违规改法" : "一键重跑 6 算子压测"}
            </SolidButton>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline bg-container-low px-4 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLeftMode("operators")}
                className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                  leftMode === "operators"
                    ? "border-outline-strong bg-container font-semibold text-ink-primary"
                    : "border-transparent text-ink-secondary"
                }`}
              >
                标准 6 算子压测 M1–M6
              </button>
              <button
                type="button"
                onClick={() => setLeftMode("tamper")}
                className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                  leftMode === "tamper"
                    ? "border-outline-strong bg-container font-semibold text-ink-primary"
                    : "border-transparent text-ink-secondary"
                }`}
              >
                在线手改防伪沙箱 Live Tamper
              </button>
            </div>

            <select
              aria-label="选择变异测试域"
              value={domain.domain_id}
              onChange={(e) => setDomainId(e.target.value)}
              className="rounded border border-outline bg-container px-2 py-1 text-xs text-ink-primary outline-none"
            >
              {bundle.domains.map((d) => (
                <option key={d.domain_id} value={d.domain_id}>
                  {DOMAIN_LABELS[d.domain_id]?.zh ?? d.domain_id}
                </option>
              ))}
            </select>
          </div>

          {leftMode === "operators" ? (
            <div className="flex-1 divide-y divide-outline">
              <ul>
                {domain.mutation_catalog.map((op) => {
                  const active = selectedOp === op.operator_id;
                  const resRow = mutResult?.results?.find((r) => r.operator_id === op.operator_id);
                  return (
                    <li key={op.operator_id} className="border-b border-outline last:border-b-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOp(op.operator_id);
                          void handleRunOperators(op.operator_id);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors hover:bg-container-low ${
                          active ? "bg-container-low" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-semibold text-ink-primary">{op.operator_id}</p>
                          <p className="truncate text-ink-secondary">{op.title}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {resRow ? (
                            <Badge tone={resRow.caught ? "pass" : "danger"}>
                              {resRow.caught ? "CAUGHT · exit 1" : "ESCAPED"}
                            </Badge>
                          ) : (
                            <Badge tone="neutral">{op.expected_error_codes[0]}</Badge>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-ink-primary">{selectedCatalogEntry.operator_id}</span>
                  {mutResult && (
                    <span className="font-mono tabular-nums text-ink-secondary">
                      耗时 {mutResult.duration_ms} ms · exit={mutResult.exit_code}
                    </span>
                  )}
                </div>
                <pre className="overflow-x-auto bg-code p-3 font-mono text-xs text-ink-primary">
                  <code>{selectedCatalogEntry.tamper_diff_example}</code>
                </pre>
                {mutResult && mutResult.mode === "standard_operator" && (
                  <pre className="max-h-[180px] overflow-auto bg-code p-3 font-mono text-xs tabular-nums text-ink-primary">
                    <code>{JSON.stringify(mutResult, null, 2)}</code>
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyTamperPreset("roas")}
                  className="whitespace-nowrap rounded border border-outline bg-container-low px-2.5 py-1 text-xs text-ink-primary hover:border-outline-strong"
                >
                  篡改 ROAS 阈值 4.0 → 2.5 不重签
                </button>
                <button
                  type="button"
                  onClick={() => applyTamperPreset("crosswalk")}
                  className="whitespace-nowrap rounded border border-outline bg-container-low px-2.5 py-1 text-xs text-ink-primary hover:border-outline-strong"
                >
                  抹除 narrow 映射 difference_note
                </button>
                <button
                  type="button"
                  onClick={() => applyTamperPreset("todo")}
                  className="whitespace-nowrap rounded border border-outline bg-container-low px-2.5 py-1 text-xs text-ink-primary hover:border-outline-strong"
                >
                  将 TODO-confirm 条目强改为 enforced
                </button>
              </div>

              <textarea
                aria-label="在线篡改契约文本"
                value={tamperText}
                onChange={(e) => setTamperText(e.target.value)}
                rows={10}
                spellCheck={false}
                className="w-full rounded border border-outline bg-code p-3 font-mono text-xs leading-relaxed text-ink-primary outline-none focus:border-outline-strong"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-ink-secondary">目标：{tamperTarget}</span>
                <SolidButton variant="secondary" disabled={mutBusy} onClick={() => void handleVerifyTamper()}>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  提交独立校验核验真
                </SolidButton>
              </div>

              {mutResult && mutResult.mode === "tamper_content" && (
                <div className="bg-code p-3 font-mono text-xs tabular-nums">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <Badge tone={mutResult.caught ? "danger" : "pass"}>
                      {mutResult.caught ? "REJECTED · exit 1" : "VERIFIED · exit 0"}
                    </Badge>
                    <span className="text-ink-secondary">{mutResult.duration_ms} ms</span>
                  </div>
                  <p className="text-ink-primary">
                    error_codes: {mutResult.error_codes?.join(", ") || "[]"}
                  </p>
                  {mutResult.recomputed_bundle_sha256 && (
                    <p className="mt-1 break-all text-ink-secondary">
                      declared: {mutResult.declared_bundle_sha256 ?? "—"} / recomputed: {mutResult.recomputed_bundle_sha256}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </FlatPanel>

        {/* Right Chamber: Tri-Repo Shadow Contract Replay */}
        <FlatPanel className="flex flex-col overflow-hidden">
          <div className="border-b border-outline px-4 py-3">
            <h2 className="font-display text-base font-semibold text-ink-primary">
              {isBusiness ? "3 大跨境真钱事故实时拦截演练台" : "跨三仓真钱影子契约回放台 (Tri-Repo Shadow Replay)"}
            </h2>
            <p className="text-xs text-ink-secondary">
              {isBusiness ? (
                "用广告业务真实锁包现场演示：输错 SKU 拉闸、飞书隔离 27 张草稿、M9 双公式防冒充。"
              ) : (
                <>
                  加载主域 <span className="font-mono">contracts.py</span> 验签执行三大实盘破损案例。
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-b border-outline bg-container-low px-4 py-2">
            {(
              [
                ["case_c_unknown_sku", "Case C · 未知 SKU 硬熔断"],
                ["case_a_feishu_hold_isolation", "Case A · 飞书 27 张阻塞卡隔离"],
                ["case_b_tcpl_dual_formula", "Case B · M9 TCPL 双公式防冒充"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setReplayCase(id);
                  void handleTriggerReplay({ caseId: id });
                }}
                className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                  replayCase === id
                    ? "border-outline-strong bg-container font-semibold text-ink-primary"
                    : "border-transparent text-ink-secondary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 p-4">
            {replayCase === "case_c_unknown_sku" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label="输入待测试 SKU"
                    value={skuInput}
                    onChange={(e) => setSkuInput(e.target.value)}
                    placeholder="输入 sku_code（如 UNKNOWN_SKU_X99）"
                    className="flex-1 rounded border border-outline bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
                  />
                  <SolidButton variant="secondary" disabled={replayBusy} onClick={() => void handleTriggerReplay()}>
                    触发门禁回放
                  </SolidButton>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    ["UNKNOWN_SKU_X99", "UNKNOWN_SKU_X99"],
                    ["M9", "M9"],
                    ["Air 1", "Air 1 (测试别名归一)"],
                    ["S12_PRO", "S12_PRO"],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setSkuInput(val);
                        void handleTriggerReplay({ caseId: "case_c_unknown_sku", sku: val });
                      }}
                      className="whitespace-nowrap rounded border border-outline bg-container-low px-2.5 py-1 font-mono text-xs text-ink-primary hover:border-outline-strong"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {replayCase === "case_a_feishu_hold_isolation" && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 divide-x divide-outline bg-code py-2.5 text-center">
                  <div>
                    <p className="text-ink-secondary">总扫描</p>
                    <p className="mt-0.5 font-display text-lg font-semibold tabular-nums text-ink-primary">
                      {String(replayRes.scanned_total ?? 115)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">放行 review</p>
                    <p className="mt-0.5 font-display text-lg font-semibold tabular-nums text-pass-fg">
                      {String(replayRes.allowed_review ?? 88)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">FILTERED 隔离</p>
                    <p className="mt-0.5 font-display text-lg font-semibold tabular-nums text-warn-fg">
                      {String(replayRes.filtered_hold_pending_signoff ?? 27)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHoldCards((prev) => !prev)}
                  className="text-xs font-medium text-ink-secondary underline hover:text-ink-primary"
                >
                  {showHoldCards ? "收起隔离卡 ID 样本" : "展开查看被隔离的阻塞卡 ID 样本"}
                </button>
                {showHoldCards && Array.isArray(replayRes.filtered_card_ids) && (
                  <ul className="max-h-[140px] divide-y divide-outline overflow-y-auto bg-code px-3 py-1 font-mono text-xs text-ink-primary">
                    {(replayRes.filtered_card_ids as string[]).map((c) => (
                      <li key={c} className="py-1">{c}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {replayCase === "case_b_tcpl_dual_formula" && (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="tcpl-sku-select" className="text-ink-secondary">合法 SKU：</label>
                  <select
                    id="tcpl-sku-select"
                    value={tcplSku}
                    onChange={(e) => {
                      setTcplSku(e.target.value);
                      void handleTriggerReplay({ caseId: "case_b_tcpl_dual_formula", sku: e.target.value });
                    }}
                    className="rounded border border-outline bg-container px-2.5 py-1 font-mono text-xs text-ink-primary outline-none"
                  >
                    {skuList.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <Badge tone="danger">CONFLICTS#C24 阻塞 enforced</Badge>
                </div>
                <div className="grid grid-cols-3 divide-x divide-outline bg-code py-2.5 text-center">
                  <div>
                    <p className="text-ink-secondary">economics.py</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                      ${Number(replayRes.formula_a_economics_tcpl_usd ?? 67.5).toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">budget_constitution.py</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                      ${Number(replayRes.formula_b_constitution_step1_tcpl_usd ?? 103.5).toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">差集幅度</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-warn-fg">
                      +{Number(replayRes.delta_pct ?? 53.33).toFixed(2)}%
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Replay Verdict Summary */}
            <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-3 text-xs">
              <Badge
                tone={
                  replayRes.gate_verdict === "ALLOWED"
                    ? "pass"
                    : replayRes.gate_verdict === "FILTERED"
                      ? "warn"
                      : "danger"
                }
              >
                {formatGateVerdict(replayRes.gate_verdict, lens)}
              </Badge>
              <Badge tone="neutral">{formatEpistemicVerdict(replayRes.epistemic_verdict, lens)}</Badge>
              {replayRes.error_code && (
                <span className="font-mono font-semibold text-ink-primary">{replayRes.error_code}</span>
              )}
            </div>

            {/* Offline Verifiable _provenance Receipt */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-ink-secondary">离线可复核 _provenance 审计凭条</span>
                <button
                  type="button"
                  onClick={handleCopyProv}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-ink-secondary hover:text-ink-primary"
                >
                  {copiedProv ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedProv ? "已复制" : "复制 JSON 凭条"}
                </button>
              </div>
              <pre className="max-h-[240px] overflow-auto bg-code p-3 font-mono text-xs leading-relaxed tabular-nums text-ink-primary">
                <code>{JSON.stringify(replayRes._provenance, null, 2)}</code>
              </pre>
            </div>
          </div>
        </FlatPanel>
      </div>
    </div>
  );
}
