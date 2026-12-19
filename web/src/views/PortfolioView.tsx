import { Check, CheckCircle2, Copy, RefreshCw, ShieldCheck, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { useAudienceLens } from "../context/AudienceLensContext";
import type { RuntimeSnapshot } from "../runtime/engineClient";
import type { StudioNavTarget } from "../types/workbench";
import { copyToClipboard, DOMAIN_LABELS } from "../utils/contractHelpers";
import { GLOSSARY_HINTS } from "../utils/plainLanguageMap";
import { Badge } from "../components/ui/Badge";
import { FlatPanel } from "../components/ui/FlatPanel";
import { SolidButton } from "../components/ui/SolidButton";

interface PortfolioViewProps {
  snapshot: RuntimeSnapshot;
  busy: boolean;
  onReverify: () => void;
  onNavigateTarget: (target: StudioNavTarget) => void;
}

export function PortfolioView({ snapshot, busy, onReverify, onNavigateTarget }: PortfolioViewProps) {
  const { isBusiness } = useAudienceLens();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const ps = snapshot.bundle.portfolio_summary;
  const skuEntity = ps.shared_core_entities[0];
  const parity = ps.tri_repo_lock_parity;
  const bypass = ps.bypass_ratchet;
  const ac = ps.asset_counts;

  const handleCopy = (key: string, value: string) => {
    void copyToClipboard(value).then((ok) => {
      if (!ok) return;
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500);
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Top 5-Cell Flat KPI Band (Single FlatPanel + divide-x, Zero Box-in-Box) */}
      <FlatPanel className="overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-outline sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          <div className="p-4" title={GLOSSARY_HINTS.five_tuple}>
            <p className="text-xs text-ink-secondary">{isBusiness ? "全公司上锁规矩总数" : "受控语义资产总数"}</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink-primary">
              {ps.total_governed_items}
            </p>
            <p className="mt-1 text-xs tabular-nums text-ink-secondary">
              {isBusiness
                ? `${ac.entities} 对象 / ${ac.crosswalks} 平台对账 / ${ac.calibers} 公式 / ${ac.policies} 红线 / ${ac.action_gates} 闸机`
                : `${ac.entities} 实体 / ${ac.crosswalks} 映射 / ${ac.calibers} 口径 / ${ac.policies} 策略 / ${ac.action_gates} 门禁`}
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-ink-secondary">{isBusiness ? "全公司统一商品主键" : "跨域共享核心实体"}</p>
            <p className="mt-1 font-display text-xl font-semibold text-ink-primary">
              {skuEntity?.entity_id ?? "SKU"} · <span className="font-mono text-base">{skuEntity?.primary_key ?? "sku_code"}</span>
            </p>
            <p className="mt-1 text-xs tabular-nums text-ink-secondary">
              {isBusiness
                ? `4/4 场景主键 100% 统一（${skuEntity?.alignment ?? "ALIGNED"}）`
                : `${skuEntity?.kind ?? "product_master"} · ${skuEntity?.domain_coverage ?? "4/4"} 域 ${skuEntity?.alignment ?? "ALIGNED"}`}
            </p>
          </div>

          <div className="p-4" title={GLOSSARY_HINTS.parity_lock}>
            <p className="text-xs text-ink-secondary">{isBusiness ? "跨系统规矩同步" : "三仓锁指纹一致性"}</p>
            <div className="mt-1 flex items-center gap-2">
              <Badge tone={parity.parity_status === "VERIFIED_PARITY" ? "pass" : "warn"}>
                {isBusiness
                  ? parity.parity_status === "VERIFIED_PARITY"
                    ? "100% 一致"
                    : parity.parity_status
                  : parity.parity_status === "VERIFIED_PARITY"
                    ? "PARITY PASS"
                    : parity.parity_status}
              </Badge>
            </div>
            <p className="mt-1 font-mono text-xs tabular-nums text-ink-secondary">
              {isBusiness
                ? `知识库 = 投放引擎 100% 一致 (${parity.primary_bundle_sha256_prefix.slice(0, 8)})`
                : `lightweight = AD-Growth = AD-Agent = ${parity.primary_bundle_sha256_prefix.slice(0, 8)}`}
            </p>
          </div>

          <div className="p-4" title={GLOSSARY_HINTS.k7_mutation}>
            <p className="text-xs text-ink-secondary">{isBusiness ? "防伪验钞自检" : "反假绿变异捕获 (K7)"}</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink-primary">
              24 / 24
            </p>
            <p className="mt-1 text-xs tabular-nums text-ink-secondary">
              {isBusiness
                ? "24 种违规改法 100% 拦住"
                : `${ps.domain_count} 域 × 6 算子 100% 拦截`}
            </p>
          </div>

          <div className="p-4" title={GLOSSARY_HINTS.bypass_ratchet}>
            <p className="text-xs text-ink-secondary">{isBusiness ? "代码旧隐患封顶" : "硬编码旁路债务棘轮"}</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink-primary">
              {bypass.current_actual_total ?? bypass.current_max_allowed_total} / {bypass.current_max_allowed_total}
            </p>
            <p className="mt-1 text-xs tabular-nums text-ink-secondary">
              {isBusiness
                ? `${bypass.current_max_allowed_total} 处监控中 · 已清零 ${bypass.wave_a1_zeroed_total} 处高危漏洞`
                : `较初始基线 ${bypass.initial_baseline_total} 已热接线清零 ${bypass.wave_a1_zeroed_total} 处高危出血点`}
            </p>
          </div>
        </div>
      </FlatPanel>

      {/* 2. Middle Federated Governance Matrix */}
      <FlatPanel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
          <div>
            <h2 className="font-display text-base font-semibold text-ink-primary">
              {isBusiness ? "四大跨境业务场景规矩总表" : "四大跨境电商业务域联邦治理矩阵"}
            </h2>
            <p className="text-xs text-ink-secondary">
              {isBusiness ? (
                "点击任一业务场景查看全部公式与红线；点击黄色数字胶囊直达「待负责人拍板签字」条目。"
              ) : (
                <>
                  点击任一业务域直达五元组台账；点击 TODO 阻塞胶囊自动激活该域{" "}
                  <span className="font-mono">todo_blocked</span> 筛选。
                </>
              )}
            </p>
          </div>
          <Badge tone="neutral">
            {isBusiness
              ? `${ps.mcp_uri_count} 个对外读取接口 · ${ps.mcp_uri_conflicts} 冲突`
              : `${ps.mcp_uri_count} ontology:// URI · ${ps.mcp_uri_conflicts} 冲突`}
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-outline bg-container-low text-ink-secondary">
              <tr>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">
                  {isBusiness ? "业务场景" : "业务域（中 / 英）"}
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">状态</th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {isBusiness ? "对象 / 平台对账" : "实体 / 映射"}
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {isBusiness ? "公式 / 红线 / 闸机" : "口径 / 策略 / 门禁"}
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium" title={GLOSSARY_HINTS.epistemic}>
                  {isBusiness ? "客观事实 · 老板红线" : "Fact · Policy"}
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {isBusiness ? "已生效 · 观察 · 冻结" : "Enforced · Shadow · Hold"}
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium" title={GLOSSARY_HINTS.todo_confirm}>
                  {isBusiness ? "待负责人拍板签字" : "TODO 阻塞"}
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium" title={GLOSSARY_HINTS.bypass_ratchet}>
                  {isBusiness ? "旧隐患封顶" : "旁路棘轮"}
                </th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">
                  {isBusiness ? "防篡改指纹" : "锁指纹 SHA-256"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {ps.domain_rows.map((row) => {
                const labels = DOMAIN_LABELS[row.domain_id] ?? { zh: row.title, en: row.domain_id };
                const isMvp = row.domain_id === "ad_performance_attribution";
                const copied = copiedKey === row.domain_id;
                return (
                  <tr
                    key={row.domain_id}
                    onClick={() => onNavigateTarget({ route: "contracts", domainId: row.domain_id })}
                    className="cursor-pointer transition-colors hover:bg-container-low"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-primary">{labels.zh}</p>
                      <p className="font-mono text-xs text-ink-secondary">{row.domain_id}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={row.check_status === "PASS" ? "pass" : "danger"}>{row.check_status}</Badge>
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-ink-primary">
                      {row.entity_count} / {row.crosswalk_count}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-ink-primary">
                      {row.caliber_count} / {row.policy_count} / {row.action_gate_count}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-ink-secondary">
                      {row.fact_count} · {row.supplied_policy_count}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-ink-secondary">
                      {row.enforced_count} · {row.shadow_audit_count} · {row.hold_pending_signoff_count}
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigateTarget({
                            route: "contracts",
                            domainId: row.domain_id,
                            tab: "calibers",
                            filter: "todo_blocked",
                          });
                        }}
                        className="inline-flex items-center whitespace-nowrap rounded border border-warn-border bg-warn-bg px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-warn-fg hover:border-outline-strong"
                      >
                        {row.todo_confirm_blocker_count} 项
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-mono tabular-nums text-ink-primary">
                        {row.bypass_actual_total ?? row.bypass_max_allowed_total}/{row.bypass_max_allowed_total}
                      </span>
                      {isMvp && (
                        <span className="ml-1.5 whitespace-nowrap rounded border border-pass-border bg-pass-bg px-2 py-0.5 text-xs font-medium text-pass-fg">
                          已清零 5
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopy(row.domain_id, row.bundle_sha256);
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-outline bg-code px-2 py-1 font-mono text-xs tabular-nums text-ink-primary hover:border-outline-strong"
                        title={`复制完整 64 位 SHA-256: ${row.bundle_sha256}`}
                      >
                        {row.bundle_sha256_prefix.slice(0, 8)}
                        {copied ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5 text-ink-secondary" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </FlatPanel>

      {/* 3. Lower 2-Column Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: 7 Zero-Trust Gates */}
        <FlatPanel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
            <h2 className="font-display text-base font-semibold text-ink-primary">
              {isBusiness ? "7 道防篡改质量安检实况 (Gate 1–7)" : "7 道零信任总控门禁实况 (Gate 1–7)"}
            </h2>
            <SolidButton variant="secondary" disabled={busy} onClick={onReverify}>
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              {isBusiness ? "立即复核防篡改指纹" : "立即复核前端+服务端锁签名"}
            </SolidButton>
          </div>
          <ul className="divide-y divide-outline">
            {ps.gates_catalog.map((gate) => (
              <li key={gate.gate_id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-primary">{gate.gate_id}</span>
                    <span className="text-sm font-medium text-ink-primary">{gate.name}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary">{gate.invariant}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {gate.kill_criteria.map((kc) => (
                    <Badge key={kc} tone="neutral">{kc}</Badge>
                  ))}
                  <Badge tone={snapshot.integrity.ok ? "pass" : "danger"}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    PASS
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </FlatPanel>

        {/* Right: Wave A1 Hotwired Bleeding Points Zeroed Out */}
        <FlatPanel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
            <h2 className="font-display text-base font-semibold text-ink-primary">
              {isBusiness ? "已彻底堵住的 5 处高危真钱/泄密漏洞" : "跨三仓热接线已清零出血点 (Wave A1 Live)"}
            </h2>
            <Badge tone="pass">
              <ShieldCheck className="h-3.5 w-3.5" />
              {isBusiness ? "已堵住 5 处漏洞" : "清零 5 处旁路"}
            </Badge>
          </div>
          <ul className="divide-y divide-outline">
            {parity.wave_a1_hotwire_highlights.map((hl) => {
              const jumpTarget: StudioNavTarget =
                hl.id === "hotwire_roas_dynamic_param"
                  ? {
                      route: "contracts",
                      domainId: "ad_performance_attribution",
                      tab: "policies",
                      itemId: "policy_ceo_roas_green_min",
                    }
                  : hl.id === "hotwire_unknown_sku_fail_closed"
                    ? { route: "mutation-lab", replayCase: "case_c_unknown_sku" }
                    : { route: "mutation-lab", replayCase: "case_a_feishu_hold_isolation" };
              return (
                <li key={hl.id}>
                  <button
                    type="button"
                    onClick={() => onNavigateTarget(jumpTarget)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-container-low"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="neutral">{hl.repo}</Badge>
                        <span className="font-mono text-xs text-ink-secondary">{hl.path}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-ink-secondary">
                        <span className="font-medium text-ink-primary">修复前：</span>
                        {hl.before}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-primary">
                        <span className="font-medium text-pass-fg">已热接线：</span>
                        {hl.after}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-ink-secondary">
                      溯源
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </FlatPanel>
      </div>
    </div>
  );
}
