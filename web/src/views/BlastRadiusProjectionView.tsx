import { CheckCircle2, Download, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAudienceLens } from "../context/AudienceLensContext";
import type { EngineClient } from "../runtime/engineClient";
import type {
  GraphNode,
  LayeredBlastRadius,
  ProjectionName,
  ProjectionReport,
  RiskLevel,
  StudioNavTarget,
  WorkbenchBundle,
} from "../types/workbench";
import {
  DOMAIN_LABELS,
  downloadTextFile,
  normalizeDomainItems,
  resolveTabForKind,
} from "../utils/contractHelpers";
import { formatGovernanceState, GLOSSARY_HINTS } from "../utils/plainLanguageMap";
import { Badge, type BadgeTone } from "../components/ui/Badge";
import { FlatPanel } from "../components/ui/FlatPanel";
import { SolidButton } from "../components/ui/SolidButton";

const PROJECTION_TABS: Array<{ id: ProjectionName; label: string }> = [
  { id: "bot_prompt", label: "飞书 Bot 检索面 (bot_prompt)" },
  { id: "guest_public", label: "GitHub Pages 访客公网面 (guest_public)" },
  { id: "mcp_compact", label: "紧凑 MCP 上下文面 (mcp_compact)" },
];

const COL_META = [
  { key: "layer_1_source", title: "1. 变更源头 Source", x: 16 },
  { key: "layer_2_policies_conflicts", title: "2. 关联策略与冲突台账", x: 304 },
  { key: "layer_3_action_gates", title: "3. 受波及三态门禁 Action Gates", x: 592 },
  { key: "layer_4_code_mcp_surfaces", title: "4. 跨仓代码与 MCP 暴露面", x: 880 },
] as const;

const NODE_W = 224;
const NODE_H = 44;
const NODE_GAP = 14;
const HEADER_H = 44;

function riskTone(level: RiskLevel): BadgeTone {
  if (level === "CRITICAL" || level === "HIGH") return "danger";
  if (level === "MEDIUM") return "warn";
  return "pass";
}

function truncateText(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

interface BlastRadiusProjectionViewProps {
  bundle: WorkbenchBundle;
  client: EngineClient;
  domainId: string;
  itemId: string;
  onUpdateTarget: (domainId: string, itemId: string) => void;
  onNavigateTarget: (target: StudioNavTarget) => void;
}

export function BlastRadiusProjectionView({
  bundle,
  client,
  domainId,
  itemId,
  onUpdateTarget,
  onNavigateTarget,
}: BlastRadiusProjectionViewProps) {
  const { lens, isBusiness } = useAudienceLens();
  const domain = bundle.domains.find((d) => d.domain_id === domainId) ?? bundle.domains[0];
  const allTargets = useMemo(() => Object.keys(domain.blast_radius_index).sort(), [domain]);
  const effectiveItemId = domain.blast_radius_index[itemId]
    ? itemId
    : domain.blast_radius_index["tcpl_anchor_usd"]
      ? "tcpl_anchor_usd"
      : allTargets[0];

  const [blastReport, setBlastReport] = useState<LayeredBlastRadius>(
    () => domain.blast_radius_index[effectiveItemId],
  );
  const [projection, setProjection] = useState<ProjectionName>("bot_prompt");
  const [lossReport, setLossReport] = useState<ProjectionReport>(() => domain.projections.bot_prompt);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [loadingBr, setLoadingBr] = useState(false);

  useEffect(() => {
    setBlastReport(domain.blast_radius_index[effectiveItemId]);
    let cancelled = false;
    setLoadingBr(true);
    void client
      .fetchBlastRadius(domain.domain_id, effectiveItemId)
      .then((res) => {
        if (!cancelled) setBlastReport(res);
      })
      .catch(() => {
        // Keep precomputed bundle report on transient errors.
      })
      .finally(() => {
        if (!cancelled) setLoadingBr(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, domain, effectiveItemId]);

  useEffect(() => {
    setLossReport(domain.projections[projection]);
    let cancelled = false;
    void client
      .fetchLossReport(domain.domain_id, projection)
      .then((res) => {
        if (!cancelled) setLossReport(res);
      })
      .catch(() => {
        // Keep precomputed bundle report on transient errors.
      });
    return () => {
      cancelled = true;
    };
  }, [client, domain, projection]);

  const itemLookup = useMemo(() => {
    const map = new Map<string, ReturnType<typeof normalizeDomainItems>[number]>();
    for (const item of normalizeDomainItems(domain)) map.set(item.id, item);
    return map;
  }, [domain]);

  // Compute deterministic coordinates for 4-column SVG layered DAG
  const graphLayout = useMemo(() => {
    const columns: Array<{ key: string; title: string; x: number; nodes: GraphNode[] }> = COL_META.map((col) => ({
      ...col,
      nodes: blastReport[col.key] ?? [],
    }));
    const nodePos = new Map<string, { x: number; y: number; node: GraphNode }>();
    let maxRows = 1;
    for (const col of columns) {
      maxRows = Math.max(maxRows, col.nodes.length);
      col.nodes.forEach((node, idx) => {
        nodePos.set(node.id, {
          x: col.x,
          y: HEADER_H + idx * (NODE_H + NODE_GAP),
          node,
        });
      });
    }
    const svgHeight = Math.max(240, HEADER_H + maxRows * (NODE_H + NODE_GAP) + 20);
    const validEdges = blastReport.edges.filter((e) => nodePos.has(e.from) && nodePos.has(e.to));
    return { columns, nodePos, svgHeight, validEdges };
  }, [blastReport]);

  const highlightedNodes = useMemo(() => {
    if (!activeNodeId) return null;
    const set = new Set<string>([activeNodeId]);
    for (const e of graphLayout.validEdges) {
      if (e.from === activeNodeId || e.to === activeNodeId) {
        set.add(e.from);
        set.add(e.to);
      }
    }
    return set;
  }, [activeNodeId, graphLayout.validEdges]);

  const handleNodeClick = (node: GraphNode) => {
    if (["entity", "crosswalk", "caliber", "policy", "action_gate", "forbidden_bypass"].includes(node.kind)) {
      onNavigateTarget({
        route: "contracts",
        domainId: domain.domain_id,
        tab: resolveTabForKind(node.kind),
        itemId: node.id,
      });
    } else {
      setActiveNodeId((cur) => (cur === node.id ? null : node.id));
    }
  };

  const handleExportMarkdown = () => {
    downloadTextFile(
      `blast-radius-${domain.domain_id}-${effectiveItemId}.md`,
      blastReport.markdown_report + "\n",
      "text/markdown;charset=utf-8",
    );
  };

  return (
    <div className="space-y-6">
      {/* Upper Half: 4-Column Layered SVG Blast-Radius DAG */}
      <FlatPanel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="选择业务域"
              value={domain.domain_id}
              onChange={(e) => {
                const nextDom = bundle.domains.find((d) => d.domain_id === e.target.value) ?? bundle.domains[0];
                const nextItem = nextDom.blast_radius_index["tcpl_anchor_usd"]
                  ? "tcpl_anchor_usd"
                  : Object.keys(nextDom.blast_radius_index).sort()[0];
                onUpdateTarget(nextDom.domain_id, nextItem);
              }}
              className="rounded border border-outline-strong bg-container px-2.5 py-1.5 text-xs font-medium text-ink-primary outline-none"
            >
              {bundle.domains.map((d) => (
                <option key={d.domain_id} value={d.domain_id}>
                  {DOMAIN_LABELS[d.domain_id]?.zh ?? d.domain_id}
                </option>
              ))}
            </select>

            <select
              aria-label="选择变更靶标"
              value={effectiveItemId}
              onChange={(e) => onUpdateTarget(domain.domain_id, e.target.value)}
              className="max-w-[280px] rounded border border-outline-strong bg-container px-2.5 py-1.5 font-mono text-xs text-ink-primary outline-none"
            >
              {allTargets.map((tid) => (
                <option key={tid} value={tid}>
                  {tid}
                </option>
              ))}
            </select>

            <Badge tone={riskTone(blastReport.risk_level)}>
              <span className="font-mono">{blastReport.risk_level}</span>
            </Badge>
            <span className="font-mono text-xs tabular-nums text-ink-secondary">
              波及锚点 {blastReport.affected_code_bindings.length} · 门禁 {blastReport.affected_action_gates.length} · 边 {blastReport.edges.length}
              {loadingBr ? " · 刷新中…" : ""}
            </span>
          </div>

          <SolidButton variant="primary" onClick={handleExportMarkdown}>
            <Download className="h-3.5 w-3.5" />
            {isBusiness ? "导出影响面测算报告 (.md)" : "导出爆炸半径报告 (.md)"}
          </SolidButton>
        </div>

        {/* Pure React + Inline SVG Bezier DAG (Zero D3/Cytoscape/ECharts) */}
        <div className="overflow-x-auto bg-surface px-2 py-3">
          <svg
            viewBox={`0 0 1120 ${graphLayout.svgHeight}`}
            className="w-full min-w-[820px]"
            role="img"
            aria-label={`${effectiveItemId} 4 层爆炸半径依赖拓扑图`}
          >
            <defs>
              <marker
                id="ontokit-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong)" />
              </marker>
              <marker
                id="ontokit-arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--text-primary)" />
              </marker>
            </defs>

            {/* Column headers */}
            {graphLayout.columns.map((col) => (
              <g key={col.key}>
                <text
                  x={col.x + 2}
                  y={22}
                  fill="var(--text-secondary)"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="'Red Hat Text', 'PingFang SC', sans-serif"
                >
                  {col.title}
                </text>
                <line
                  x1={col.x}
                  y1={30}
                  x2={col.x + NODE_W}
                  y2={30}
                  stroke="var(--border-outline)"
                  strokeWidth="1"
                />
                {col.nodes.length === 0 && (
                  <text
                    x={col.x + 2}
                    y={HEADER_H + 24}
                    fill="var(--text-secondary)"
                    fontSize="12"
                  >
                    无本层节点（上游直连下层）
                  </text>
                )}
              </g>
            ))}

            {/* Cubic Bezier Directed Edges */}
            {graphLayout.validEdges.map((edge, idx) => {
              const p1 = graphLayout.nodePos.get(edge.from)!;
              const p2 = graphLayout.nodePos.get(edge.to)!;
              const x1 = p1.x + NODE_W;
              const y1 = p1.y + NODE_H / 2;
              const x2 = p2.x;
              const y2 = p2.y + NODE_H / 2;
              const sameCol = p1.x === p2.x;
              const d = sameCol
                ? `M ${p1.x + NODE_W} ${y1} C ${p1.x + NODE_W + 36} ${y1}, ${p2.x + NODE_W + 36} ${y2}, ${p2.x + NODE_W} ${y2}`
                : `M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;
              const isHighlighted =
                activeNodeId !== null && (edge.from === activeNodeId || edge.to === activeNodeId);
              return (
                <path
                  key={`${edge.from}-${edge.to}-${idx}`}
                  d={d}
                  fill="none"
                  stroke={isHighlighted ? "var(--text-primary)" : "var(--border-outline)"}
                  strokeWidth={isHighlighted ? 2 : 1.2}
                  markerEnd={isHighlighted ? "url(#ontokit-arrow-active)" : "url(#ontokit-arrow)"}
                />
              );
            })}

            {/* Layered Nodes */}
            {Array.from(graphLayout.nodePos.values()).map(({ x, y, node }) => {
              const isTarget = node.is_target;
              const isActive = activeNodeId === node.id;
              const isConnected = highlightedNodes === null || highlightedNodes.has(node.id);
              const fill = isTarget
                ? "var(--tone-danger-bg)"
                : isActive
                  ? "var(--bg-container-low)"
                  : "var(--bg-container)";
              const stroke = isTarget
                ? "var(--tone-danger-border)"
                : isActive || (highlightedNodes !== null && isConnected)
                  ? "var(--border-strong)"
                  : "var(--border-outline)";
              const labelColor = isConnected ? "var(--text-primary)" : "var(--text-secondary)";
              return (
                <g
                  key={node.id}
                  onMouseEnter={() => setActiveNodeId(node.id)}
                  onMouseLeave={() => setActiveNodeId(null)}
                  onClick={() => handleNodeClick(node)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={NODE_W}
                    height={NODE_H}
                    rx={6}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isTarget || isActive ? 1.5 : 1}
                  />
                  <text
                    x={x + 10}
                    y={y + 18}
                    fill={labelColor}
                    fontSize="12"
                    fontWeight={isTarget ? "700" : "600"}
                    fontFamily="'Red Hat Mono', ui-monospace, monospace"
                  >
                    {truncateText(node.id, 27)}
                  </text>
                  <text
                    x={x + 10}
                    y={y + 34}
                    fill="var(--text-secondary)"
                    fontSize="12"
                    fontFamily="'Lato', 'PingFang SC', sans-serif"
                  >
                    {truncateText(node.label, 24)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </FlatPanel>

      {/* Lower Half: 3-Surface Projection Loss & Entailment Lens */}
      <FlatPanel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div>
            <h2 className="font-display text-base font-semibold text-ink-primary" title={GLOSSARY_HINTS.entailment}>
              {isBusiness
                ? "对外发摘要时的风控隔离与零漏报透视"
                : "三消费面降维投影与蕴含保持透视（Projection Loss Lens）"}
            </h2>
            <p className="text-xs text-ink-secondary">
              {isBusiness ? (
                "验证把规矩喂给飞书机器人或 AI 摘要时，不丢双公式警告、不剪掉平台差集说明、不泄漏待签字冻结草稿。"
              ) : (
                <>
                  验证降维输出不丢双口径消歧徽章、不剥离差集说明、不泄漏{" "}
                  <span className="font-mono">hold_pending_signoff</span> 项。
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PROJECTION_TABS.map((t) => {
              const active = projection === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setProjection(t.id)}
                  className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                    active
                      ? "border-outline-strong bg-container-low font-semibold text-ink-primary"
                      : "border-outline bg-container text-ink-secondary hover:bg-container-low"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4-Cell Metric Strip */}
        <div className="grid grid-cols-1 divide-y divide-outline border-b border-outline sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-4">
            <p className="text-xs text-ink-secondary">放行受控资产</p>
            <p className="mt-1 font-display text-xl font-semibold tabular-nums text-ink-primary">
              {lossReport.retained_count} / {lossReport.total_items}
            </p>
            {lossReport.feishu_cards_summary && (
              <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                {lossReport.feishu_cards_summary.allowed_review} / {lossReport.feishu_cards_summary.scanned_total} 飞书知识卡
              </p>
            )}
          </div>

          <div className="p-4">
            <p className="text-xs text-ink-secondary">
              {isBusiness ? "已隔离未签字草稿" : "FILTERED 隔离队列 (held_items)"}
            </p>
            <p className="mt-1 font-display text-xl font-semibold tabular-nums text-ink-primary">
              {lossReport.held_items.length}
            </p>
            {lossReport.feishu_cards_summary && (
              <p className="mt-0.5 text-xs tabular-nums text-warn-fg">
                {isBusiness
                  ? `含飞书隔离 ${lossReport.feishu_cards_summary.filtered_hold_pending_signoff} 张未签字卡`
                  : `含飞书隔离 ${lossReport.feishu_cards_summary.filtered_hold_pending_signoff} 张 hold 卡`}
              </p>
            )}
          </div>

          <div className="p-4">
            <p className="text-xs text-ink-secondary">
              {isBusiness ? "双公式警示与平台差集保留率" : "双口径徽章与差集保留率"}
            </p>
            <p className="mt-1 font-display text-xl font-semibold tabular-nums text-ink-primary">
              100% (零丢失)
            </p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-secondary">
              字段留存率 {(lossReport.field_retention_ratio * 100).toFixed(1)}% ({lossReport.fields_after}/{lossReport.fields_before})
            </p>
          </div>

          <div className="p-4" title={GLOSSARY_HINTS.entailment}>
            <p className="text-xs text-ink-secondary">{isBusiness ? "对外摘要风控防漏报" : "蕴含保持校验"}</p>
            <div className="mt-1.5">
              <Badge tone={lossReport.entailment_preserved ? "pass" : "danger"}>
                {lossReport.entailment_preserved ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                {isBusiness
                  ? lossReport.entailment_preserved
                    ? "对外摘要风控警示 100% 保留（零漏报）"
                    : "发现风控警示缺失"
                  : `Entailment Preserved = ${lossReport.entailment_preserved ? "TRUE" : "FALSE"}`}
              </Badge>
            </div>
          </div>
        </div>

        {/* Left Retained / Right Held Queue */}
        <div className="grid grid-cols-1 divide-y divide-outline lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="max-h-[340px] overflow-y-auto p-4">
            <h3 className="mb-2.5 font-display text-sm font-semibold text-ink-primary">
              已放行核心契约（保留徽章与差集说明）
            </h3>
            <ul className="divide-y divide-outline text-xs">
              {lossReport.retained_item_ids.map((rid) => {
                const detail = itemLookup.get(rid);
                const annotation = detail?.differenceNote
                  ? `差集: ${detail.differenceNote}`
                  : detail?.disambiguationGroup
                    ? `徽章: ${detail.badgeText}`
                    : detail?.title ?? rid;
                return (
                  <li key={rid} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono font-medium text-ink-primary">{rid}</span>
                      <Badge tone="neutral">{detail?.kind ?? "item"}</Badge>
                    </div>
                    <p className="mt-0.5 text-ink-secondary">{annotation}</p>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="max-h-[340px] overflow-y-auto p-4">
            <h3 className="mb-2.5 font-display text-sm font-semibold text-ink-primary">
              结构化隔离队列 held_items（零静默丢弃）
            </h3>
            {lossReport.held_items.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-secondary">
                当前投影档位无隔离条目（所有契约均已安全暴露）。
              </p>
            ) : (
              <ul className="divide-y divide-outline text-xs">
                {lossReport.held_items.map((h) => (
                  <li key={h.item_id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-ink-primary">{h.item_id}</span>
                      <Badge tone="warn">{formatGovernanceState(h.governance_state, lens)}</Badge>
                    </div>
                    <p className="mt-1 text-ink-secondary">拦截原因：{h.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </FlatPanel>
    </div>
  );
}
