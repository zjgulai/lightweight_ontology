import { Check, Copy, Download, Lock, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useAudienceLens } from "../context/AudienceLensContext";
import type { ContractTab, StudioNavTarget, WorkbenchBundle, WorkbenchDomain } from "../types/workbench";
import {
  copyToClipboard,
  DOMAIN_LABELS,
  downloadTextFile,
  findContractItemById,
  normalizeDomainItems,
  type NormalizedContractItem,
} from "../utils/contractHelpers";
import {
  CONTRACT_TAB_LABELS,
  formatEpistemicKind,
  formatGovernanceState,
  GLOSSARY_HINTS,
} from "../utils/plainLanguageMap";
import { ContractInspectorDrawer } from "../components/ContractInspectorDrawer";
import { Badge, type BadgeTone } from "../components/ui/Badge";
import { SolidButton } from "../components/ui/SolidButton";

const TAB_IDS: ContractTab[] = ["calibers", "policies", "crosswalks", "action_gates", "forbidden_bypasses"];

type FilterId =
  | "all"
  | "disambiguation"
  | "fact"
  | "supplied_policy"
  | "non_exact"
  | "enforced"
  | "shadow_audit"
  | "todo_blocked";

function stateBadgeTone(state: string): BadgeTone {
  if (state === "enforced" || state === "clean") return "pass";
  if (state === "hold_pending_signoff") return "danger";
  if (state === "shadow_audit" || state === "tracked_debt") return "warn";
  return "neutral";
}

interface ContractExplorerViewProps {
  bundle: WorkbenchBundle;
  domainId: string;
  activeTab: ContractTab;
  activeFilter: string;
  selectedItemId: string | null;
  onUpdateQuery: (patch: { domainId?: string; tab?: ContractTab; filter?: string; itemId?: string | null }) => void;
  onNavigateTarget: (target: StudioNavTarget) => void;
}

export function ContractExplorerView({
  bundle,
  domainId,
  activeTab,
  activeFilter,
  selectedItemId,
  onUpdateQuery,
  onNavigateTarget,
}: ContractExplorerViewProps) {
  const { lens, isBusiness } = useAudienceLens();
  const [keyword, setKeyword] = useState("");
  const [uriCopied, setUriCopied] = useState(false);

  const domain: WorkbenchDomain =
    bundle.domains.find((d) => d.domain_id === domainId) ?? bundle.domains[0];
  const allItems = useMemo(() => normalizeDomainItems(domain), [domain]);
  const entities = useMemo(
    () => Object.values(domain.lock.entities_and_crosswalks?.entities ?? {}),
    [domain],
  );

  const tabCounts = useMemo(() => {
    const counts: Record<ContractTab, number> = {
      calibers: 0,
      policies: 0,
      crosswalks: 0,
      action_gates: 0,
      forbidden_bypasses: 0,
    };
    for (const item of allItems) counts[item.tab] += 1;
    return counts;
  }, [allItems]);

  const filterPills: Array<{ id: FilterId; label: string }> = useMemo(() => {
    const base: Array<{ id: FilterId; label: string }> = [{ id: "all", label: "全部" }];
    if (activeTab === "calibers") {
      base.push({ id: "disambiguation", label: isBusiness ? "两套公式易混组" : "双口径消歧组" });
    }
    if (activeTab === "policies") {
      base.push({ id: "fact", label: isBusiness ? "客观事实" : "Fact 客观事实" });
      base.push({ id: "supplied_policy", label: isBusiness ? "老板拍板红线" : "Supplied Policy" });
    }
    if (activeTab === "crosswalks") {
      base.push({ id: "non_exact", label: isBusiness ? "平台口径有差异" : "非等价差集映射" });
    }
    base.push({ id: "enforced", label: isBusiness ? "已上锁生效" : "已生效 Enforced" });
    base.push({ id: "shadow_audit", label: isBusiness ? "试运行观察" : "影子审计 Shadow" });
    base.push({ id: "todo_blocked", label: isBusiness ? "待负责人拍板签字" : "含 TODO-confirm 阻塞" });
    return base;
  }, [activeTab, isBusiness]);

  const visibleItems = useMemo<NormalizedContractItem[]>(() => {
    const q = keyword.trim().toLowerCase();
    return allItems.filter((item) => {
      if (item.tab !== activeTab) return false;
      if (activeFilter === "disambiguation" && !item.disambiguationGroup) return false;
      if (activeFilter === "fact" && item.epistemicKind !== "fact") return false;
      if (activeFilter === "supplied_policy" && item.epistemicKind !== "supplied_policy") return false;
      if (activeFilter === "non_exact" && item.matchPrecision === "exact") return false;
      if (activeFilter === "enforced" && item.governanceState !== "enforced") return false;
      if (activeFilter === "shadow_audit" && item.governanceState !== "shadow_audit") return false;
      if (activeFilter === "todo_blocked" && !item.isPromotionBlocked && item.blockers.length === 0) return false;
      if (q) {
        const hay = `${item.id} ${item.title} ${item.badgeText} ${item.formulaOrValue} ${item.conflictId ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, activeTab, activeFilter, keyword]);

  const inspectedItem = selectedItemId ? findContractItemById(domain, selectedItemId) : null;
  const drawerOpen = inspectedItem !== null;

  const domainMcpUri = `ontology://${domain.domain_id}/${activeTab === "action_gates" ? "action-gates" : activeTab === "forbidden_bypasses" ? "policies" : activeTab}`;

  const handleCopyUri = () => {
    void copyToClipboard(domainMcpUri).then((ok) => {
      if (!ok) return;
      setUriCopied(true);
      window.setTimeout(() => setUriCopied(false), 1500);
    });
  };

  const handleExportLock = () => {
    downloadTextFile(
      `${domain.domain_id}.ontology.lock.json`,
      JSON.stringify(domain.lock, null, 2) + "\n",
      "application/json;charset=utf-8",
    );
  };

  return (
    <div className="flex min-h-[calc(100vh-112px)] overflow-hidden rounded-lg border border-outline bg-container">
      {/* Main Explorer Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="contract-domain-select" className="text-xs font-medium text-ink-secondary">
              业务域
            </label>
            <select
              id="contract-domain-select"
              value={domain.domain_id}
              onChange={(e) => onUpdateQuery({ domainId: e.target.value, itemId: null })}
              className="rounded border border-outline-strong bg-container px-2.5 py-1.5 text-xs font-medium text-ink-primary outline-none"
            >
              {bundle.domains.map((d) => (
                <option key={d.domain_id} value={d.domain_id}>
                  {DOMAIN_LABELS[d.domain_id]?.zh ?? d.domain_id} ({d.domain_id})
                </option>
              ))}
            </select>
            <Badge tone="neutral">
              <span className="font-mono tabular-nums">{domain.lock.bundle_sha256.slice(0, 8)}</span>
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SolidButton variant="secondary" onClick={handleCopyUri}>
              {uriCopied ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
              {uriCopied ? "已复制地址" : isBusiness ? "复制 AI 读取接口地址" : "复制 MCP 资源 URI"}
            </SolidButton>
            <SolidButton variant="primary" onClick={handleExportLock}>
              <Download className="h-3.5 w-3.5" />
              {isBusiness ? "下载本场景规矩锁包 (.json)" : "导出当前域锁包 (.json)"}
            </SolidButton>
          </div>
        </div>

        {/* 5-Tuple Segment Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline bg-container-low px-4 py-2">
          {TAB_IDS.map((tabId) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => onUpdateQuery({ tab: tabId, filter: "all" })}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                  active
                    ? "border-outline-strong bg-container font-semibold text-ink-primary"
                    : "border-transparent bg-transparent text-ink-secondary hover:bg-container hover:text-ink-primary"
                }`}
              >
                <span>{CONTRACT_TAB_LABELS[lens][tabId]}</span>
                <span className="font-mono tabular-nums text-ink-secondary">{tabCounts[tabId]}</span>
              </button>
            );
          })}
        </div>

        {/* Filter Pills + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterPills.map((pill) => {
              const active = (activeFilter || "all") === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => onUpdateQuery({ filter: pill.id })}
                  className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                    active
                      ? "border-outline-strong bg-container-low font-semibold text-ink-primary"
                      : "border-outline bg-container text-ink-secondary hover:bg-container-low"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 rounded border border-outline bg-container px-2.5 py-1">
            <Search className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="筛选 ID / 名称 / 公式…"
              className="w-40 bg-transparent text-xs text-ink-primary outline-none placeholder:text-ink-secondary sm:w-52"
            />
          </div>
        </div>

        {/* Canonical Entities Bar when viewing Crosswalks */}
        {activeTab === "crosswalks" && entities.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-outline bg-code px-4 py-2 text-xs">
            <span className="font-medium text-ink-secondary">
              {isBusiness ? "公司统一业务对象主键：" : "Canonical Entities 主键："}
            </span>
            {entities.map((ent) => {
              const eid = String(ent.id ?? "");
              const kf = Array.isArray(ent.key_fields) ? ent.key_fields.join(", ") : "—";
              return (
                <button
                  key={eid}
                  type="button"
                  onClick={() => onUpdateQuery({ itemId: eid })}
                  className="whitespace-nowrap rounded border border-outline bg-container px-2 py-0.5 font-mono text-xs text-ink-primary hover:border-outline-strong"
                >
                  {eid} ({kf})
                </button>
              );
            })}
          </div>
        )}

        {/* Responsive Table (6 cols wide, gracefully collapses to 4 cols when drawer open or <=900px) */}
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-outline bg-container-low text-ink-secondary">
              <tr>
                <th className="px-4 py-2.5 font-medium">{isBusiness ? "规矩名称与编号" : "ID 与名称"}</th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium" title={GLOSSARY_HINTS.sssom}>
                  {isBusiness ? "口径身份证 / 差异等级" : "消歧徽章 / 精度"}
                </th>
                <th className="px-3 py-2.5 font-medium">{isBusiness ? "计算公式 / 红线数值" : "核心公式 / 基准值"}</th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">{isBusiness ? "生效状态" : "治理态与锚点"}</th>
                {!drawerOpen && (
                  <>
                    <th className="hidden whitespace-nowrap px-3 py-2.5 font-medium xl:table-cell" title={GLOSSARY_HINTS.epistemic}>
                      {isBusiness ? "规则性质 / 分歧号" : "认知 / 冲突"}
                    </th>
                    <th className="hidden whitespace-nowrap px-4 py-2.5 font-medium xl:table-cell" title={GLOSSARY_HINTS.todo_confirm}>
                      {isBusiness ? "签字上锁状态" : "晋升锁"}
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={drawerOpen ? 4 : 6} className="px-4 py-10 text-center text-ink-secondary">
                    当前筛选条件下无匹配契约条目。
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => {
                  const selected = inspectedItem?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onUpdateQuery({ itemId: item.id })}
                      className={`cursor-pointer transition-colors hover:bg-container-low ${
                        selected ? "bg-container-low" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono font-medium text-ink-primary">{item.id}</p>
                        <p className="mt-0.5 text-ink-secondary">{item.title}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <Badge tone={item.disambiguationGroup ? "warn" : "neutral"}>{item.badgeText}</Badge>
                      </td>
                      <td className="max-w-[300px] px-3 py-3 font-mono tabular-nums text-ink-primary">
                        <span className="line-clamp-2 break-all">{item.formulaOrValue}</span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={stateBadgeTone(item.governanceState)}>
                            {formatGovernanceState(item.governanceState, lens)}
                          </Badge>
                          {item.isPromotionBlocked && drawerOpen && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-outline bg-disabled-bg px-2 py-0.5 text-xs text-disabled-fg">
                              <Lock className="h-3 w-3" />
                              {isBusiness ? "待签字" : "待裁决"}
                            </span>
                          )}
                        </div>
                      </td>
                      {!drawerOpen && (
                        <>
                          <td className="hidden whitespace-nowrap px-3 py-3 xl:table-cell">
                            <span className="font-mono text-ink-secondary">
                              {formatEpistemicKind(item.epistemicKind, lens)}
                              {item.conflictId ? ` · ${item.conflictId}` : ""}
                            </span>
                          </td>
                          <td className="hidden whitespace-nowrap px-4 py-3 xl:table-cell">
                            {item.isPromotionBlocked ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-outline bg-disabled-bg px-2.5 py-1 text-xs font-medium text-disabled-fg">
                                <Lock className="h-3 w-3" />
                                {isBusiness ? "待老板拍板 · 禁自动生效" : "待裁决 · 禁升 Enforced"}
                              </span>
                            ) : (
                              <span className="text-xs text-ink-secondary">—</span>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right Edge-Docked 400px Flat Inspector Drawer */}
      {inspectedItem && (
        <ContractInspectorDrawer
          bundle={bundle}
          domain={domain}
          item={inspectedItem}
          onClose={() => onUpdateQuery({ itemId: null })}
          onOpenBlastRadius={(dId, iId) => onNavigateTarget({ route: "blast-radius", domainId: dId, itemId: iId })}
          onSelectSibling={(sibId) => onUpdateQuery({ itemId: sibId })}
        />
      )}
    </div>
  );
}
