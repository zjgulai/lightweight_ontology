import {
  Boxes,
  FileCode2,
  FlaskConical,
  GitFork,
  LayoutGrid,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Type,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { RuntimeSnapshot } from "../runtime/engineClient";
import type { StudioNavTarget, StudioRoute } from "../types/workbench";
import { CommandPaletteModal } from "./CommandPaletteModal";
import { Badge } from "./ui/Badge";
import { SolidButton } from "./ui/SolidButton";
import { Zone0StatusPopover } from "./Zone0StatusPopover";

const ROUTE_TITLES: Record<StudioRoute, { title: string; subtitle: string }> = {
  portfolio: { title: "全域治理总览", subtitle: "4 大跨境业务域 · 173 项受控资产联邦账面" },
  contracts: { title: "五元组契约台账", subtitle: "实体 / 映射 / 口径 / 策略 / 门禁与冲突指针" },
  "blast-radius": { title: "影响面与消费投影", subtitle: "4 层拓扑依赖分析与三档蕴含保持投影" },
  "mutation-lab": { title: "防伪变异与真钱回放", subtitle: "M1-M6 变异拦截与三大影子回放核验" },
  scaffolder: { title: "新域脚手架向导", subtitle: "四大 Profile 模板与 TODO 晋升硬锁预览" },
  "runtime-spec": { title: "双端运行引擎四态真值对照", subtitle: "Web Crypto SHA-256 实时验签与零共享闭包证明" },
};

const DOMAIN_SHORT_LABELS: Record<string, string> = {
  ad_performance_attribution: "广告投放归因",
  affiliate_brand_guard: "联盟品牌防劫持",
  compliance_sku_qualification: "合规与参数锁",
  omnichannel_margin_inventory: "全渠道毛利库存",
};

interface AppShellProps {
  snapshot: RuntimeSnapshot;
  route: StudioRoute;
  selectedDomainId: string;
  theme: "light" | "dark";
  fontScale: "standard" | "x-large";
  busy: boolean;
  onNavigate: (route: StudioRoute) => void;
  onNavigateTarget: (target: StudioNavTarget) => void;
  onSelectDomain: (domainId: string) => void;
  onToggleTheme: () => void;
  onToggleFontScale: () => void;
  onReverify: () => void;
  onToggleStatic: (pinned: boolean) => void;
  onRetryConnection: () => void;
  children: ReactNode;
}

export function AppShell({
  snapshot,
  route,
  selectedDomainId,
  theme,
  fontScale,
  busy,
  onNavigate,
  onNavigateTarget,
  onSelectDomain,
  onToggleTheme,
  onToggleFontScale,
  onReverify,
  onToggleStatic,
  onRetryConnection,
  children,
}: AppShellProps) {
  const [narrowViewport, setNarrowViewport] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches,
  );
  const [manualCollapsed, setManualCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 860px)");
    const onChange = (e: MediaQueryListEvent) => setNarrowViewport(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      if ((evt.metaKey || evt.ctrlKey) && evt.key.toLowerCase() === "k") {
        evt.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((evt.metaKey || evt.ctrlKey) && evt.key.toLowerCase() === "n") {
        evt.preventDefault();
        onNavigate("scaffolder");
      } else if (evt.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onNavigate]);

  const collapsed = narrowViewport || manualCollapsed;
  const ps = snapshot.bundle.portfolio_summary;
  const activeMeta = ROUTE_TITLES[route];

  const controlNav = [
    { id: "portfolio" as StudioRoute, label: "全域治理总览", icon: LayoutGrid },
    { id: "contracts" as StudioRoute, label: "五元组契约台账", icon: FileCode2 },
    { id: "blast-radius" as StudioRoute, label: "影响面与消费投影", icon: GitFork },
  ];

  const labNav = [
    { id: "mutation-lab" as StudioRoute, label: "防伪变异与回放", icon: FlaskConical },
    { id: "scaffolder" as StudioRoute, label: "新域脚手架向导", icon: Sparkles },
  ];

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-surface text-ink-primary">
      {/* Adaptive Sidebar (256px desktop, 52px icon rail <= 860px) */}
      <aside
        className={`flex shrink-0 flex-col border-r border-outline bg-container transition-[width] duration-150 ${
          collapsed ? "w-[52px]" : "w-[256px]"
        }`}
      >
        {/* Brand */}
        <div className="flex h-[56px] items-center justify-between border-b border-outline px-3">
          {!collapsed ? (
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-outline-strong bg-container-low">
                <Boxes className="h-4 w-4 text-ink-primary" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold leading-tight text-ink-primary">
                  OntoKit Studio
                </p>
                <p className="font-mono text-xs leading-tight text-ink-secondary">
                  v{snapshot.bundle.version}
                </p>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate("portfolio")}
              title="OntoKit Studio"
              className="mx-auto flex h-7 w-7 items-center justify-center rounded border border-outline-strong bg-container-low"
            >
              <Boxes className="h-4 w-4 text-ink-primary" />
            </button>
          )}
          {!narrowViewport && !collapsed && (
            <button
              type="button"
              onClick={() => setManualCollapsed(true)}
              title="收起侧栏"
              className="rounded p-1 text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Quick Actions: New Domain + Global Search */}
        <div className={`space-y-1.5 border-b border-outline p-2 ${collapsed ? "px-1.5" : "px-3"}`}>
          <button
            type="button"
            onClick={() => onNavigate("scaffolder")}
            title="新建业务域 (⌘N)"
            className={`flex w-full items-center rounded border border-outline-strong bg-container-low py-1.5 text-xs font-medium text-ink-primary hover:bg-container ${
              collapsed ? "justify-center px-0" : "justify-between px-2.5"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && "新建业务域"}
            </span>
            {!collapsed && <kbd className="font-mono text-xs text-ink-secondary">⌘N</kbd>}
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="全局搜索 (⌘K)"
            className={`flex w-full items-center rounded border border-outline bg-container py-1.5 text-xs text-ink-secondary hover:bg-container-low hover:text-ink-primary ${
              collapsed ? "justify-center px-0" : "justify-between px-2.5"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && "全局搜索"}
            </span>
            {!collapsed && <kbd className="font-mono text-xs text-ink-secondary">⌘K</kbd>}
          </button>
        </div>

        {/* 3 Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="主导航">
          {/* Group 1: 控制面 (3) */}
          <div className="mb-4">
            {!collapsed && (
              <p className="mb-1.5 px-2 text-xs font-medium text-ink-secondary">控制面</p>
            )}
            <ul className="space-y-0.5">
              {controlNav.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      title={item.label}
                      className={`flex w-full items-center rounded py-1.5 text-xs font-medium ${
                        collapsed ? "justify-center px-0" : "gap-2 px-2"
                      } ${
                        active
                          ? "border border-outline-strong bg-container-low text-ink-primary"
                          : "border border-transparent text-ink-secondary hover:bg-container-low hover:text-ink-primary"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Group 2: 验证与工坊 (2) */}
          <div className="mb-4">
            {!collapsed && (
              <p className="mb-1.5 px-2 text-xs font-medium text-ink-secondary">验证与工坊</p>
            )}
            <ul className="space-y-0.5">
              {labNav.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      title={item.label}
                      className={`flex w-full items-center rounded py-1.5 text-xs font-medium ${
                        collapsed ? "justify-center px-0" : "gap-2 px-2"
                      } ${
                        active
                          ? "border border-outline-strong bg-container-low text-ink-primary"
                          : "border border-transparent text-ink-secondary hover:bg-container-low hover:text-ink-primary"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Group 3: 跨境业务域联邦 (4 domains with live counts 82/31/29/31) */}
          <div>
            {!collapsed && (
              <p className="mb-1.5 px-2 text-xs font-medium text-ink-secondary">跨境业务域联邦</p>
            )}
            <ul className="space-y-0.5">
              {ps.domain_rows.map((dom) => {
                const active = selectedDomainId === dom.domain_id;
                const shortLabel = DOMAIN_SHORT_LABELS[dom.domain_id] ?? dom.domain_id;
                return (
                  <li key={dom.domain_id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDomain(dom.domain_id);
                        if (route === "runtime-spec") onNavigate("contracts");
                      }}
                      title={`${dom.domain_id} (${dom.total_items})`}
                      className={`flex w-full items-center rounded py-1.5 text-xs ${
                        collapsed ? "justify-center px-0" : "justify-between gap-2 px-2"
                      } ${
                        active
                          ? "border border-outline-strong bg-container-low font-medium text-ink-primary"
                          : "border border-transparent text-ink-secondary hover:bg-container-low hover:text-ink-primary"
                      }`}
                    >
                      {collapsed ? (
                        <span className="font-mono text-xs tabular-nums">{dom.total_items}</span>
                      ) : (
                        <>
                          <span className="truncate">{shortLabel}</span>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-ink-secondary">
                            {dom.total_items}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Bottom 44px tabular-nums Status Bar */}
        <div className="flex h-[44px] shrink-0 items-center justify-between border-t border-outline px-2">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => onNavigate("runtime-spec")}
              className="flex w-full items-center justify-between rounded px-1.5 py-1 text-xs tabular-nums text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <span>
                {ps.domain_count} 域 · {ps.total_governed_items} 项
              </span>
              <span className="font-mono">
                {ps.bypass_ratchet.current_actual_total ?? "—"}/{ps.bypass_ratchet.current_max_allowed_total}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!narrowViewport) setManualCollapsed(false);
                else onNavigate("runtime-spec");
              }}
              title={narrowViewport ? "四态真值对照" : "展开侧栏"}
              className="mx-auto rounded p-1 text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Single-line Top Bar */}
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-outline bg-container px-4">
          <div className="min-w-0 truncate">
            <h1 className="inline font-display text-base font-semibold text-ink-primary">
              {activeMeta.title}
            </h1>
            <span className="ml-2 hidden text-xs text-ink-secondary md:inline">
              {activeMeta.subtitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Zone0StatusPopover
              snapshot={snapshot}
              busy={busy}
              onReverify={onReverify}
              onToggleStatic={onToggleStatic}
              onOpenRuntimeSpec={() => onNavigate("runtime-spec")}
            />
            {snapshot.visitorWriteProtected && (
              <Badge tone="neutral" className="hidden lg:inline-flex">
                只读访客保护中
              </Badge>
            )}
            <button
              type="button"
              onClick={onToggleFontScale}
              title={fontScale === "standard" ? "切换大字模式" : "切换标准字号"}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline bg-container text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <Type className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === "light" ? "切换暗色模式" : "切换亮色模式"}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline bg-container text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* State D Degraded Read-Only Fallback Banner */}
        {snapshot.engineState === "degraded_readonly_fallback" && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-warn-border bg-warn-bg px-4 py-2 text-xs text-warn-fg"
          >
            <div className="flex min-w-0 items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {snapshot.degradedReason ?? "后端服务不可达，当前以已验签本地快照只读保底运行。"}
              </span>
            </div>
            <SolidButton variant="secondary" disabled={busy} onClick={onRetryConnection} className="py-1 text-xs">
              重试连接
            </SolidButton>
          </div>
        )}

        {/* Viewport Body */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6">{children}</main>
      </div>

      {/* Global Cmd+K Semantic Search Palette (Artboard 07) */}
      <CommandPaletteModal
        open={searchOpen}
        entries={snapshot.bundle.search_index}
        onClose={() => setSearchOpen(false)}
        onSelectTarget={onNavigateTarget}
      />
    </div>
  );
}
