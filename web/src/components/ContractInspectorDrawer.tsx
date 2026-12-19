import { Check, Copy, GitFork, Lock, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useAudienceLens } from "../context/AudienceLensContext";
import type { WorkbenchBundle, WorkbenchDomain } from "../types/workbench";
import {
  copyToClipboard,
  extractYamlSnippet,
  findSiblingCalibers,
  formatValueCompact,
  mcpUriForItem,
  type NormalizedContractItem,
} from "../utils/contractHelpers";
import {
  formatEpistemicKind,
  formatGovernanceState,
  formatMatchPrecision,
} from "../utils/plainLanguageMap";
import { Badge, type BadgeTone } from "./ui/Badge";
import { SolidButton } from "./ui/SolidButton";

function govTone(state: string): BadgeTone {
  if (state === "enforced" || state === "clean") return "pass";
  if (state === "hold_pending_signoff") return "danger";
  if (state === "shadow_audit" || state === "tracked_debt") return "warn";
  return "neutral";
}

interface ContractInspectorDrawerProps {
  bundle: WorkbenchBundle;
  domain: WorkbenchDomain;
  item: NormalizedContractItem;
  onClose: () => void;
  onOpenBlastRadius: (domainId: string, itemId: string) => void;
  onSelectSibling: (itemId: string) => void;
}

export function ContractInspectorDrawer({
  bundle,
  domain,
  item,
  onClose,
  onOpenBlastRadius,
  onSelectSibling,
}: ContractInspectorDrawerProps) {
  const { lens, isBusiness } = useAudienceLens();
  const [sourceTab, setSourceTab] = useState<"yaml" | "json">("yaml");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleCopy = (key: string, text: string) => {
    void copyToClipboard(text).then((ok) => {
      if (!ok) return;
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1400);
    });
  };

  const siblings = findSiblingCalibers(domain, item);
  const qualifiers = (item.raw.qualifiers as Record<string, unknown> | undefined) ?? null;
  const bindings = (item.raw.bindings as Array<Record<string, unknown>> | undefined) ?? [];
  const conflictBinding = (item.raw.conflict_binding as Record<string, unknown> | undefined) ?? null;
  const conflictFlags = (item.raw.conflict_flags as string[] | undefined) ?? [];
  const verdictContract = (item.raw.verdict_contract as Record<string, Record<string, unknown>> | undefined) ?? null;
  const mcpUri = mcpUriForItem(domain.domain_id, item.kind);
  const m9 = bundle.shadow_replay_presets.case_b_tcpl_dual_formula.m9_summary;
  const yamlSnippet = extractYamlSnippet(domain.raw_domain_yaml, item.id);
  const jsonSnippet = JSON.stringify(item.raw, null, 2);

  const blockReason = item.blockers[0]?.reason
    || (item.conflictResolutionState === "pending" ? `冲突 ${item.conflictId} 待裁决` : "")
    || (item.hasPlannedBinding ? "含 planned_target 待绑定符号" : "");

  return (
    <>
      {/* Overlay scrim strictly on <=1024px viewports (pure solid scrim, no glass blur) */}
      <div
        className="fixed inset-0 z-40 bg-[rgba(17,24,39,0.38)] lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="region"
        aria-label="契约详情抽屉"
        className="fixed inset-y-0 right-0 z-50 flex w-[400px] max-w-[100vw] flex-col border-l border-outline bg-container lg:static lg:z-auto lg:h-full lg:shrink-0"
      >
        {/* Section 1: Header Summary & Promotion Hard Lock */}
        <div className="border-b border-outline p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={govTone(item.governanceState)}>
                  {formatGovernanceState(item.governanceState, lens)}
                </Badge>
                {item.epistemicKind && (
                  <Badge tone="neutral">{formatEpistemicKind(item.epistemicKind, lens)}</Badge>
                )}
                {item.conflictId && (
                  <Badge tone={item.conflictResolutionState === "pending" ? "danger" : "neutral"}>
                    {item.conflictId}
                  </Badge>
                )}
              </div>
              <h3 className="mt-2 font-display text-base font-semibold leading-snug text-ink-primary">
                {item.title}
              </h3>
              <p className="mt-0.5 break-all font-mono text-xs text-ink-secondary">{item.id}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭详情抽屉"
              className="shrink-0 rounded p-1 text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {item.itemSha256 && (
            <div className="mt-2.5 flex items-center justify-between gap-2 bg-code px-2.5 py-1.5 text-xs">
              <span className="font-mono tabular-nums text-ink-secondary">
                item_sha256: <strong className="text-ink-primary">{item.itemSha256.slice(0, 16)}…</strong>
              </span>
              <button
                type="button"
                onClick={() => handleCopy("sha", item.itemSha256!)}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-ink-secondary hover:text-ink-primary"
              >
                {copiedKey === "sha" ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === "sha" ? "已复制" : "复制"}
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <SolidButton variant="primary" onClick={() => onOpenBlastRadius(domain.domain_id, item.id)}>
              <GitFork className="h-3.5 w-3.5" />
              {isBusiness ? "测算改这条规矩的影响面" : "查看爆炸半径"}
            </SolidButton>
            {item.governanceState === "enforced" ? (
              <Badge tone="pass">{isBusiness ? "已上锁生效" : "已生效 Enforced"}</Badge>
            ) : item.isPromotionBlocked ? (
              <SolidButton disabled title={blockReason || "受晋升硬锁保护"}>
                <Lock className="h-3.5 w-3.5" />
                {isBusiness ? "设为自动生效（待签字锁定）" : "晋升 Enforced（受阻塞）"}
              </SolidButton>
            ) : (
              <SolidButton variant="secondary" disabled title="访客只读沙箱模式不可写回仓库">
                <Lock className="h-3.5 w-3.5" />
                {isBusiness ? "设为自动生效（只读保护）" : "晋升 Enforced（只读）"}
              </SolidButton>
            )}
          </div>
          {item.isPromotionBlocked && blockReason && (
            <p className="mt-2 text-xs text-warn-fg">阻塞原因：{blockReason}</p>
          )}
        </div>

        {/* Scrollable Sections 2-4 */}
        <div className="flex-1 divide-y divide-outline overflow-y-auto">
          {/* Section 2: Disambiguation Sibling Diff / Qualifiers / SSSOM / Gate Contract */}
          <div className="space-y-3 p-4">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              {isBusiness ? "口径说明与两套公式对账" : "语义限定词与消歧对账"}
            </h4>

            {item.disambiguationGroup && siblings.length > 1 && (
              <div className="bg-code p-3 text-xs">
                <p className="mb-2 font-medium text-ink-primary">
                  同组双口径消歧（<span className="font-mono">{item.disambiguationGroup}</span>）
                </p>
                {item.disambiguationGroup === "tcpl_calculation_group" && (
                  <p className="mb-2 border-b border-outline pb-2 font-mono tabular-nums text-warn-fg">
                    M9 对账：economics.py ${m9.formula_a_economics_tcpl_usd.toFixed(2)} vs budget_constitution.py ${m9.formula_b_constitution_step1_tcpl_usd.toFixed(2)} (+${m9.delta_usd.toFixed(2)} / +{m9.delta_pct.toFixed(2)}%)
                  </p>
                )}
                <ul className="divide-y divide-outline">
                  {siblings.map((sib) => (
                    <li key={sib.id} className="py-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectSibling(sib.id)}
                        className="w-full text-left hover:underline"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-mono ${sib.id === item.id ? "font-semibold text-ink-primary" : "text-ink-secondary"}`}>
                            {sib.id}
                          </span>
                          <span className="text-xs text-ink-secondary">{sib.badgeText}</span>
                        </div>
                        <p className="mt-0.5 break-all font-mono text-xs text-ink-secondary">{sib.formulaOrValue}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {item.kind === "caliber" && (
              <div className="text-xs">
                <p className="text-ink-secondary">核心公式</p>
                <p className="mt-1 break-all bg-code px-2.5 py-2 font-mono text-ink-primary">
                  {String(item.raw.formula_expr ?? "—")}
                </p>
              </div>
            )}

            {qualifiers && (
              <dl className="divide-y divide-outline text-xs">
                {Object.entries(qualifiers)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([qk, qv]) => {
                    const str = formatValueCompact(qv);
                    const isTodo = str.startsWith("TODO-confirm:");
                    return (
                      <div key={qk} className="flex items-start justify-between gap-3 py-1.5">
                        <dt className="shrink-0 font-mono text-ink-secondary">{qk}</dt>
                        <dd className={`text-right font-mono ${isTodo ? "font-medium text-warn-fg" : "text-ink-primary"}`}>
                          {str}
                        </dd>
                      </div>
                    );
                  })}
              </dl>
            )}

            {item.kind === "policy" && (
              <dl className="divide-y divide-outline text-xs">
                <div className="flex items-start justify-between gap-3 py-1.5">
                  <dt className="text-ink-secondary">基准值</dt>
                  <dd className="text-right font-mono tabular-nums text-ink-primary">{item.formulaOrValue}</dd>
                </div>
                <div className="flex items-start justify-between gap-3 py-1.5">
                  <dt className="text-ink-secondary">{isBusiness ? "规则性质" : "认知属性"}</dt>
                  <dd className="font-mono text-ink-primary">{formatEpistemicKind(item.epistemicKind, lens)}</dd>
                </div>
                {Boolean(item.raw.owner) && (
                  <div className="flex items-start justify-between gap-3 py-1.5">
                    <dt className="text-ink-secondary">负责人 / 复核周期</dt>
                    <dd className="font-mono tabular-nums text-ink-primary">
                      {String(item.raw.owner)} · {String(item.raw.review_cycle_days ?? "—")}d
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {item.kind === "crosswalk" && (
              <div className="space-y-2 text-xs">
                <p className="font-mono text-ink-primary">{item.formulaOrValue}</p>
                <p className="text-ink-secondary">
                  {isBusiness ? "平台对账等级：" : "精度："}
                  <strong className="font-mono text-ink-primary">
                    {formatMatchPrecision(item.matchPrecision, lens)}
                  </strong>
                </p>
                {item.differenceNote && (
                  <p className="bg-code px-2.5 py-2 text-ink-primary">{item.differenceNote}</p>
                )}
              </div>
            )}

            {verdictContract && (
              <dl className="divide-y divide-outline text-xs">
                {(["allowed", "filtered", "violation"] as const).map((k) => {
                  const vc = verdictContract[k];
                  if (!vc) return null;
                  return (
                    <div key={k} className="py-1.5">
                      <dt className="font-mono font-semibold uppercase text-ink-primary">
                        {k} {vc.error_code ? `· ${String(vc.error_code)}` : ""}
                      </dt>
                      <dd className="mt-0.5 text-ink-secondary">{String(vc.condition ?? "—")}</dd>
                    </div>
                  );
                })}
              </dl>
            )}

            {conflictFlags.length > 0 && (
              <ul className="space-y-1 border-t border-outline pt-2 text-xs text-warn-fg">
                {conflictFlags.map((fl, idx) => (
                  <li key={idx}>• {fl}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Section 3: Cross-Repo AST Probes & Conflict Binding */}
          <div className="space-y-3 p-4">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              {isBusiness ? "波及的代码位置与分歧登记" : "跨仓 AST 代码探针与冲突台账"}
            </h4>
            {bindings.length === 0 ? (
              <p className="text-xs text-ink-secondary">该条目无直接 AST 代码绑定记录。</p>
            ) : (
              <ul className="divide-y divide-outline text-xs">
                {bindings.map((b, idx) => (
                  <li key={idx} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono font-medium text-ink-primary">
                        {String(b.repo)}/{String(b.path)}{b.pinned_line ? `:${String(b.pinned_line)}` : ""}
                      </span>
                      <Badge tone={b.binding_state === "verified_present" ? "pass" : "warn"}>
                        {String(b.binding_state)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 break-all font-mono text-xs text-ink-secondary">
                      {String(b.locator_kind)} = {String(b.locator_expr)}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {conflictBinding && (
              <div className="border-t border-outline pt-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-ink-primary">
                    {String(conflictBinding.conflict_id)}
                  </span>
                  <Badge tone={conflictBinding.resolution_state === "pending" ? "danger" : "pass"}>
                    {String(conflictBinding.resolution_state)}
                  </Badge>
                </div>
                {Array.isArray(conflictBinding.expected_topic_keywords) && (
                  <p className="mt-1 text-ink-secondary">
                    期望关键词：{(conflictBinding.expected_topic_keywords as string[]).join(" / ")}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Section 4: MCP Resource URI & Contract Source Preview */}
          <div className="space-y-3 p-4">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              MCP 资源暴露与契约源码
            </h4>
            {mcpUri && (
              <div className="flex items-center justify-between gap-2 bg-code px-2.5 py-2 text-xs">
                <span className="truncate font-mono text-ink-primary">{mcpUri}</span>
                <button
                  type="button"
                  onClick={() => handleCopy("mcp", mcpUri)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-ink-secondary hover:text-ink-primary"
                >
                  {copiedKey === "mcp" ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === "mcp" ? "已复制" : "复制"}
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSourceTab("yaml")}
                  className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs font-medium ${
                    sourceTab === "yaml"
                      ? "border-outline-strong bg-container-low text-ink-primary"
                      : "border-outline bg-container text-ink-secondary"
                  }`}
                >
                  YAML 片段
                </button>
                <button
                  type="button"
                  onClick={() => setSourceTab("json")}
                  className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs font-medium ${
                    sourceTab === "json"
                      ? "border-outline-strong bg-container-low text-ink-primary"
                      : "border-outline bg-container text-ink-secondary"
                  }`}
                >
                  Lock JSON
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("src", sourceTab === "yaml" ? yamlSnippet : jsonSnippet)}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-ink-secondary hover:text-ink-primary"
              >
                {copiedKey === "src" ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === "src" ? "已复制" : "复制代码"}
              </button>
            </div>
            <pre className="max-h-[260px] overflow-auto bg-code p-3 font-mono text-xs leading-relaxed text-ink-primary">
              <code>{sourceTab === "yaml" ? yamlSnippet : jsonSnippet}</code>
            </pre>
          </div>
        </div>
      </aside>
    </>
  );
}
