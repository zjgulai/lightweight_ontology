import {
  BookOpen,
  Boxes,
  Compass,
  Cpu,
  FileCode2,
  FlaskConical,
  GitFork,
  Layers,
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
import { useAudienceLens } from "../context/AudienceLensContext";
import type { RuntimeSnapshot } from "../runtime/engineClient";
import type { StudioNavTarget, StudioRoute } from "../types/workbench";
import { NAV_GROUP_LABELS, ROUTE_META_BY_LENS } from "../utils/plainLanguageMap";
import { CommandPaletteModal } from "./CommandPaletteModal";
import { GuidedTourBar } from "./GuidedTourBar";
import { Badge } from "./ui/Badge";
import { SolidButton } from "./ui/SolidButton";
import { Zone0StatusPopover } from "./Zone0StatusPopover";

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
  tourStep: number | null;
  onStartTour: () => void;
  onGoTourStep: (index: number) => void;
  onCloseTour: () => void;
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
  tourStep,
  onStartTour,
  onGoTourStep,
  onCloseTour,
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
  const { lens, isBusiness, setLens } = useAudienceLens();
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
  const routeMetaMap = ROUTE_META_BY_LENS[lens];
  const groupLabels = NAV_GROUP_LABELS[lens];
  const activeMeta = routeMetaMap[route];

  const onboardingNav = [
    { id: "welcome" as StudioRoute, label: routeMetaMap.welcome.navLabel, icon: Compass },
    { id: "ecosystem" as StudioRoute, label: routeMetaMap.ecosystem.navLabel, icon: Layers },
  ];

  const controlNav = [
    { id: "portfolio" as StudioRoute, label: routeMetaMap.portfolio.navLabel, icon: LayoutGrid },
    { id: "contracts" as StudioRoute, label: routeMetaMap.contracts.navLabel, icon: FileCode2 },
    { id: "blast-radius" as StudioRoute, label: routeMetaMap["blast-radius"].navLabel, icon: GitFork },
  ];

  const labNav = [
    { id: "mutation-lab" as StudioRoute, label: routeMetaMap["mutation-lab"].navLabel, icon: FlaskConical },
    { id: "scaffolder" as StudioRoute, label: routeMetaMap.scaffolder.navLabel, icon: Sparkles },
    { id: "runtime-spec" as StudioRoute, label: routeMetaMap["runtime-spec"].navLabel, icon: Cpu },
  ];

  const renderNavGroup = (
    title: string,
    items: Array<{ id: StudioRoute; label: string; icon: typeof Compass }>,
  ) => (
    <div className="mb-4">
      {!collapsed && <p className="mb-1.5 px-2 text-xs font-medium text-ink-secondary">{title}</p>}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`flex w-full items-center whitespace-nowrap rounded py-1.5 text-xs font-medium ${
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
  );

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
            <button
              type="button"
              onClick={() => onNavigate("welcome")}
              className="flex min-w-0 items-center gap-2 text-left"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-outline-strong bg-container-low">
                <Boxes className="h-4 w-4 text-ink-primary" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold leading-tight text-ink-primary">
                  OntoKit Studio
                </p>
                <p className="font-mono text-xs leading-tight text-ink-secondary">
                  {isBusiness ? "经营风控工作台" : `v${snapshot.bundle.version}`}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate("welcome")}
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
            title={isBusiness ? "配置新业务场景 (⌘N)" : "新建业务域 (⌘N)"}
            className={`flex w-full items-center whitespace-nowrap rounded border border-outline-strong bg-container-low py-1.5 text-xs font-medium text-ink-primary hover:bg-container ${
              collapsed ? "justify-center px-0" : "justify-between px-2.5"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && (isBusiness ? "配置新业务场景" : "新建业务域")}
            </span>
            {!collapsed && <kbd className="font-mono text-xs text-ink-secondary">⌘N</kbd>}
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="全局搜索 (⌘K)"
            className={`flex w-full items-center whitespace-nowrap rounded border border-outline bg-container py-1.5 text-xs text-ink-secondary hover:bg-container-low hover:text-ink-primary ${
              collapsed ? "justify-center px-0" : "justify-between px-2.5"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && (isBusiness ? "搜索公式与红线" : "全局搜索")}
            </span>
            {!collapsed && <kbd className="font-mono text-xs text-ink-secondary">⌘K</kbd>}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="主导航">
          {renderNavGroup(groupLabels.onboarding, onboardingNav)}
          {renderNavGroup(groupLabels.control, controlNav)}
          {renderNavGroup(groupLabels.lab, labNav)}

          {/* Group 4: 4 Cross-Border Domains */}
          <div>
            {!collapsed && (
              <p className="mb-1.5 px-2 text-xs font-medium text-ink-secondary">
                {groupLabels.federation}
              </p>
            )}
            <ul className="space-y-0.5">
              {ps.domain_rows.map((dom) => {
                const active = selectedDomainId === dom.domain_id && (route === "contracts" || route === "blast-radius");
                const shortLabel = DOMAIN_SHORT_LABELS[dom.domain_id] ?? dom.domain_id;
                return (
                  <li key={dom.domain_id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDomain(dom.domain_id);
                        if (route !== "contracts" && route !== "blast-radius") onNavigate("contracts");
                      }}
                      title={`${shortLabel} (${dom.total_items})`}
                      className={`flex w-full items-center whitespace-nowrap rounded py-1.5 text-xs ${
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
              className="flex w-full items-center justify-between whitespace-nowrap rounded px-1.5 py-1 text-xs tabular-nums text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <span>
                {ps.domain_count} {isBusiness ? "场景" : "域"} · {ps.total_governed_items}{" "}
                {isBusiness ? "规矩" : "项"}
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
              title={narrowViewport ? "系统连接状态" : "展开侧栏"}
              className="mx-auto rounded p-1 text-ink-secondary hover:bg-container-low hover:text-ink-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar with Audience Lens Switch + Guided Tour Button + Zone 0 Status Popover */}
        <header className="flex min-h-[56px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-outline bg-container px-4 py-2">
          <div className="min-w-0 truncate">
            <h1 className="inline font-display text-base font-semibold text-ink-primary">
              {activeMeta.title}
            </h1>
            <span className="ml-2 hidden text-xs text-ink-secondary xl:inline">
              {activeMeta.subtitle}
            </span>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {/* Dual Audience Lens Switcher (Strong Border + Container Low Active, Never Primary CTA) */}
            <div
              role="group"
              aria-label="受众视角切换"
              className="inline-flex items-center rounded border border-outline bg-container p-0.5"
            >
              <button
                type="button"
                aria-pressed={lens === "business"}
                onClick={() => setLens("business")}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs transition-colors ${
                  lens === "business"
                    ? "border border-outline-strong bg-container-low font-semibold text-ink-primary"
                    : "border border-transparent text-ink-secondary hover:text-ink-primary"
                }`}
              >
                💼 业务与管理视角
              </button>
              <button
                type="button"
                aria-pressed={lens === "architect"}
                onClick={() => setLens("architect")}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs transition-colors ${
                  lens === "architect"
                    ? "border border-outline-strong bg-container-low font-semibold text-ink-primary"
                    : "border border-transparent text-ink-secondary hover:text-ink-primary"
                }`}
              >
                🛠️ 架构师内核视角
              </button>
            </div>

            {/* Persistent Guided Tour Trigger */}
            <button
              type="button"
              onClick={() => (tourStep === null ? onStartTour() : onCloseTour())}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                tourStep !== null
                  ? "border-outline-strong bg-container-low text-ink-primary"
                  : "border-outline bg-container text-ink-secondary hover:bg-container-low hover:text-ink-primary"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              新手导览
            </button>

            <Zone0StatusPopover
              snapshot={snapshot}
              busy={busy}
              onReverify={onReverify}
              onToggleStatic={onToggleStatic}
              onOpenRuntimeSpec={() => onNavigate("runtime-spec")}
            />
            {snapshot.visitorWriteProtected && (
              <Badge tone="neutral" className="hidden 2xl:inline-flex">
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

        {/* Interactive 4-Step Guided Tour Bar */}
        {tourStep !== null && (
          <GuidedTourBar
            activeStepIndex={tourStep}
            onGoStep={onGoTourStep}
            onClose={onCloseTour}
          />
        )}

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
