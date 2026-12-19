import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "./components/AppShell";
import { GUIDED_TOUR_STEPS } from "./components/GuidedTourBar";
import { RuntimeTruthView } from "./components/RuntimeTruthView";
import { SolidButton } from "./components/ui/SolidButton";
import { AudienceLensProvider, useAudienceLens } from "./context/AudienceLensContext";
import { EngineClient, type RuntimeSnapshot } from "./runtime/engineClient";
import type { ContractTab, StudioNavTarget, StudioRoute } from "./types/workbench";
import { buildHashUrl } from "./utils/contractHelpers";
import { getLoadingText } from "./utils/plainLanguageMap";
import { BlastRadiusProjectionView } from "./views/BlastRadiusProjectionView";
import { ContractExplorerView } from "./views/ContractExplorerView";
import { DomainScaffolderView } from "./views/DomainScaffolderView";
import { EcosystemPitchView } from "./views/EcosystemPitchView";
import { MutationShadowLabView } from "./views/MutationShadowLabView";
import { PortfolioView } from "./views/PortfolioView";
import { WelcomeStoryView } from "./views/WelcomeStoryView";

const VALID_ROUTES = new Set<StudioRoute>([
  "welcome",
  "ecosystem",
  "portfolio",
  "contracts",
  "blast-radius",
  "mutation-lab",
  "scaffolder",
  "runtime-spec",
]);

const VALID_TABS = new Set<ContractTab>([
  "calibers",
  "policies",
  "crosswalks",
  "action_gates",
  "forbidden_bypasses",
]);

interface ParsedHashState {
  route: StudioRoute;
  domainId: string;
  tab: ContractTab;
  filter: string;
  itemId: string | null;
  replayCase: "case_c_unknown_sku" | "case_a_feishu_hold_isolation" | "case_b_tcpl_dual_formula";
}

function parseHashState(): ParsedHashState {
  const cleaned = window.location.hash.replace(/^#\/?/, "");
  const [pathPart, qsPart] = cleaned.split("?");
  const routeCand = pathPart as StudioRoute;
  const route = VALID_ROUTES.has(routeCand) ? routeCand : "welcome";
  const params = new URLSearchParams(qsPart ?? "");
  const domainId = params.get("domain") || "ad_performance_attribution";
  const rawTab = params.get("tab") as ContractTab | null;
  const tab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "calibers";
  const filter = params.get("filter") || "all";
  const itemId = params.get("item");
  const rawCase = params.get("case");
  const replayCase =
    rawCase === "case_a_feishu_hold_isolation" || rawCase === "case_b_tcpl_dual_formula"
      ? rawCase
      : "case_c_unknown_sku";
  return { route, domainId, tab, filter, itemId, replayCase };
}

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const val = window.localStorage.getItem(key) as T | null;
    return val && allowed.includes(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

function AppContent() {
  const { lens, setLens } = useAudienceLens();
  const clientRef = useRef<EngineClient | null>(null);
  if (clientRef.current === null) {
    clientRef.current = new EngineClient();
  }

  const [snapshot, setSnapshot] = useState<RuntimeSnapshot | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [navState, setNavState] = useState<ParsedHashState>(() => parseHashState());
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    readStored("ontokit_theme", ["light", "dark"] as const, "light"),
  );
  const [fontScale, setFontScale] = useState<"standard" | "x-large">(() =>
    readStored("ontokit_font_scale", ["standard", "x-large"] as const, "standard"),
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem("ontokit_theme", theme);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.fontScale = fontScale;
    try {
      window.localStorage.setItem("ontokit_font_scale", fontScale);
    } catch {
      // Ignore storage errors.
    }
  }, [fontScale]);

  useEffect(() => {
    const onHash = () => setNavState(parseHashState());
    window.addEventListener("hashchange", onHash);
    if (!window.location.hash || window.location.hash === "#" || window.location.hash === "#/") {
      window.location.hash = "#/welcome";
    }
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const bootstrap = useCallback(async () => {
    setBusy(true);
    setBootError(null);
    try {
      const next = await clientRef.current!.bootstrap();
      setSnapshot(next);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const navigateTarget = useCallback(
    (target: StudioNavTarget) => {
      if (target.lens) {
        setLens(target.lens);
      }
      const next: ParsedHashState = {
        route: target.route,
        domainId: target.domainId ?? navState.domainId,
        tab: target.tab ?? (target.route === "contracts" ? "calibers" : navState.tab),
        filter: target.filter ?? "all",
        itemId: target.itemId ?? null,
        replayCase: target.replayCase ?? navState.replayCase,
      };
      const hash = buildHashUrl({
        route: next.route,
        domainId: next.route === "contracts" || next.route === "blast-radius" ? next.domainId : undefined,
        tab: next.route === "contracts" ? next.tab : undefined,
        filter: next.route === "contracts" && next.filter !== "all" ? next.filter : undefined,
        itemId: next.itemId ?? undefined,
        replayCase: next.route === "mutation-lab" ? next.replayCase : undefined,
      });
      window.location.hash = hash;
      setNavState(next);
    },
    [navState.domainId, navState.replayCase, navState.tab, setLens],
  );

  const navigate = useCallback(
    (nextRoute: StudioRoute) => {
      navigateTarget({ route: nextRoute });
    },
    [navigateTarget],
  );

  const goTourStep = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(GUIDED_TOUR_STEPS.length - 1, idx));
      setTourStep(clamped);
      navigateTarget(GUIDED_TOUR_STEPS[clamped].target);
    },
    [navigateTarget],
  );

  const startTour = useCallback(() => {
    goTourStep(0);
  }, [goTourStep]);

  const updateContractQuery = useCallback(
    (patch: { domainId?: string; tab?: ContractTab; filter?: string; itemId?: string | null }) => {
      const next: ParsedHashState = {
        ...navState,
        route: "contracts",
        domainId: patch.domainId ?? navState.domainId,
        tab: patch.tab ?? navState.tab,
        filter: patch.filter ?? navState.filter,
        itemId: patch.itemId === undefined ? navState.itemId : patch.itemId,
      };
      window.location.hash = buildHashUrl({
        route: "contracts",
        domainId: next.domainId,
        tab: next.tab,
        filter: next.filter !== "all" ? next.filter : undefined,
        itemId: next.itemId ?? undefined,
      });
      setNavState(next);
    },
    [navState],
  );

  const runClientOp = useCallback(async (op: (client: EngineClient) => Promise<RuntimeSnapshot>) => {
    setBusy(true);
    try {
      const next = await op(clientRef.current!);
      setSnapshot(next);
    } finally {
      setBusy(false);
    }
  }, []);

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface p-6 text-ink-primary">
        <div className="max-w-md rounded-lg border border-danger-border bg-danger-bg p-5 text-danger-fg">
          <h1 className="font-display text-base font-semibold">工作台快照加载失败</h1>
          <p className="mt-2 text-xs">{bootError}</p>
          <SolidButton variant="primary" onClick={() => void bootstrap()} className="mt-4">
            重新加载快照
          </SolidButton>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface p-6 text-sm text-ink-secondary">
        {getLoadingText(lens)}
      </div>
    );
  }

  return (
    <AppShell
      snapshot={snapshot}
      route={navState.route}
      selectedDomainId={navState.domainId}
      theme={theme}
      fontScale={fontScale}
      busy={busy}
      tourStep={tourStep}
      onStartTour={startTour}
      onGoTourStep={goTourStep}
      onCloseTour={() => setTourStep(null)}
      onNavigate={navigate}
      onNavigateTarget={navigateTarget}
      onSelectDomain={(domId) => {
        if (navState.route === "blast-radius") {
          navigateTarget({ route: "blast-radius", domainId: domId });
        } else {
          navigateTarget({ route: "contracts", domainId: domId, tab: navState.tab });
        }
      }}
      onToggleTheme={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
      onToggleFontScale={() => setFontScale((prev) => (prev === "standard" ? "x-large" : "standard"))}
      onReverify={() => void runClientOp((c) => c.reverify())}
      onToggleStatic={(pinned) => void runClientOp((c) => c.setStaticSandbox(pinned))}
      onRetryConnection={() => void runClientOp((c) => c.retryConnection())}
    >
      {navState.route === "welcome" && (
        <WelcomeStoryView
          bundle={snapshot.bundle}
          client={clientRef.current!}
          onStartTour={startTour}
          onNavigateTarget={navigateTarget}
        />
      )}

      {navState.route === "ecosystem" && (
        <EcosystemPitchView bundle={snapshot.bundle} onNavigateTarget={navigateTarget} />
      )}

      {navState.route === "portfolio" && (
        <PortfolioView
          snapshot={snapshot}
          busy={busy}
          onReverify={() => void runClientOp((c) => c.reverify())}
          onNavigateTarget={navigateTarget}
        />
      )}

      {navState.route === "contracts" && (
        <ContractExplorerView
          bundle={snapshot.bundle}
          domainId={navState.domainId}
          activeTab={navState.tab}
          activeFilter={navState.filter}
          selectedItemId={navState.itemId}
          onUpdateQuery={updateContractQuery}
          onNavigateTarget={navigateTarget}
        />
      )}

      {navState.route === "blast-radius" && (
        <BlastRadiusProjectionView
          bundle={snapshot.bundle}
          client={clientRef.current!}
          domainId={navState.domainId}
          itemId={navState.itemId ?? "tcpl_anchor_usd"}
          onUpdateTarget={(dId, iId) => navigateTarget({ route: "blast-radius", domainId: dId, itemId: iId })}
          onNavigateTarget={navigateTarget}
        />
      )}

      {navState.route === "mutation-lab" && (
        <MutationShadowLabView
          bundle={snapshot.bundle}
          client={clientRef.current!}
          initialReplayCase={navState.replayCase}
        />
      )}

      {navState.route === "scaffolder" && (
        <DomainScaffolderView bundle={snapshot.bundle} client={clientRef.current!} />
      )}

      {navState.route === "runtime-spec" && (
        <RuntimeTruthView
          snapshot={snapshot}
          busy={busy}
          onReverify={() => void runClientOp((c) => c.reverify())}
          onToggleStatic={(pinned) => void runClientOp((c) => c.setStaticSandbox(pinned))}
          onToggleSimulatedOutage={(enabled) => void runClientOp((c) => c.setSimulatedOutage(enabled))}
        />
      )}
    </AppShell>
  );
}

export function App() {
  return (
    <AudienceLensProvider>
      <AppContent />
    </AudienceLensProvider>
  );
}

export default App;
