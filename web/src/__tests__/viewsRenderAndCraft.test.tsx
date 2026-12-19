import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CommandPaletteModal } from "../components/CommandPaletteModal";
import { RuntimeTruthView } from "../components/RuntimeTruthView";
import { verifyWorkbenchBundleIntegrity } from "../kernel/canonicalHash";
import { EngineClient, type RuntimeSnapshot } from "../runtime/engineClient";
import type { WorkbenchBundle } from "../types/workbench";
import { BlastRadiusProjectionView } from "../views/BlastRadiusProjectionView";
import { ContractExplorerView } from "../views/ContractExplorerView";
import { DomainScaffolderView } from "../views/DomainScaffolderView";
import { MutationShadowLabView } from "../views/MutationShadowLabView";
import { PortfolioView } from "../views/PortfolioView";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const BUNDLE_PATH = path.join(REPO_ROOT, "artifacts/workbench/workbench-bundle.json");
const PLACEHOLDER_PATH = path.join(REPO_ROOT, "web/src/components/PlaceholderRouteView.tsx");

const rawBundleText = fs.readFileSync(BUNDLE_PATH, "utf-8");
const bundle = JSON.parse(rawBundleText) as WorkbenchBundle;
const noop = () => undefined;

async function makeSnapshot(): Promise<RuntimeSnapshot> {
  const integrity = await verifyWorkbenchBundleIntegrity(rawBundleText);
  return {
    engineState: "tencent_cloud_live",
    bundle,
    rawBundleText,
    integrity,
    healthz: {
      ok: true,
      status: "healthy",
      version: "0.1.0",
      runtime_mode: "tencent_cloud_sandbox",
      visitor_write_protected: true,
      sage_hub_connected: true,
      primary_bundle_sha256: bundle.portfolio_summary.tri_repo_lock_parity.primary_bundle_sha256,
      workbench_sha256: bundle.workbench_sha256,
      workbench_sha256_verified: true,
      domain_count: 4,
      total_governed_items: 173,
      tri_repo_lock_parity: "VERIFIED_PARITY",
    },
    endpointLabel: "/api/v1/* (腾讯云纯标准库沙箱)",
    latencyMs: 3.2,
    visitorWriteProtected: true,
    degradedReason: null,
    simulatedOutage: false,
    userPinnedStatic: false,
    lastVerifiedIso: "2026-12-19T09:00:00.000Z",
  };
}

describe("OntoKit Studio Wave W3 full views & drawer SSR assertions", () => {
  it("removes PlaceholderRouteView.tsx completely", () => {
    expect(fs.existsSync(PLACEHOLDER_PATH)).toBe(false);
  });

  it("renders all 6 views and CommandPaletteModal cleanly in Light & Dark themes", async () => {
    const snapshot = await makeSnapshot();
    const client = new EngineClient({ deployTarget: "gh_pages", baseUrl: "/lightweight_ontology/" });

    for (const theme of ["light", "dark"] as const) {
      const wrap = (node: React.ReactElement) =>
        renderToStaticMarkup(<div data-theme={theme}>{node}</div>);

      // 1. PortfolioView
      const portfolioHtml = wrap(
        <PortfolioView snapshot={snapshot} busy={false} onReverify={noop} onNavigateTarget={noop} />,
      );
      expect(portfolioHtml).toContain("173");
      expect(portfolioHtml).toContain("09456b34");
      expect(portfolioHtml).toContain("24 / 24");
      expect(portfolioHtml).toContain("37 / 37");
      expect(portfolioHtml).toContain("sku_code");
      expect(portfolioHtml).toContain("ALIGNED");
      expect(portfolioHtml).toContain("Gate 1");
      expect(portfolioHtml).toContain("Gate 7");

      // 2. ContractExplorerView + 400px Drawer open on tcpl_anchor_usd
      const contractsHtml = wrap(
        <ContractExplorerView
          bundle={bundle}
          domainId="ad_performance_attribution"
          activeTab="calibers"
          activeFilter="all"
          selectedItemId="tcpl_anchor_usd"
          onUpdateQuery={noop}
          onNavigateTarget={noop}
        />,
      );
      expect(contractsHtml).toContain("tcpl_anchor_usd");
      expect(contractsHtml).toContain("$67.50");
      expect(contractsHtml).toContain("$103.50");
      expect(contractsHtml).toContain("+53.33%");
      expect(contractsHtml).toContain("CONFLICTS#C24");
      expect(contractsHtml).toContain("晋升 Enforced（受阻塞）");
      expect(contractsHtml).toContain("ontology://ad_performance_attribution/calibers");

      // 3. BlastRadiusProjectionView (SVG DAG + Projection Loss Lens)
      const blastHtml = wrap(
        <BlastRadiusProjectionView
          bundle={bundle}
          client={client}
          domainId="ad_performance_attribution"
          itemId="tcpl_anchor_usd"
          onUpdateTarget={noop}
          onNavigateTarget={noop}
        />,
      );
      expect(blastHtml).toContain("<svg");
      expect(blastHtml).toContain("CRITICAL");
      expect(blastHtml).toContain("gate_meta_preflight_campaign_guard");
      expect(blastHtml).toContain("88 / 115 飞书知识卡");
      expect(blastHtml).toContain("Entailment Preserved = TRUE");

      // 4. MutationShadowLabView (Case C default + Case B dual formula)
      const labCHtml = wrap(
        <MutationShadowLabView
          bundle={bundle}
          client={client}
          initialReplayCase="case_c_unknown_sku"
        />,
      );
      expect(labCHtml).toContain("M5_LOCKFILE_TAMPER");
      expect(labCHtml).toContain("VIOLATION_UNKNOWN_SKU");
      expect(labCHtml).toContain("entailed_from_facts");
      expect(labCHtml).toContain("= ∅");

      const labBHtml = wrap(
        <MutationShadowLabView
          bundle={bundle}
          client={client}
          initialReplayCase="case_b_tcpl_dual_formula"
        />,
      );
      expect(labBHtml).toContain("$67.50");
      expect(labBHtml).toContain("$103.50");
      expect(labBHtml).toContain("+53.33%");
      expect(labBHtml).toContain("CONFLICTS#C24");

      // 5. DomainScaffolderView
      const scafHtml = wrap(<DomainScaffolderView bundle={bundle} client={client} />);
      expect(scafHtml).toContain("after_sales_refund_risk");
      expect(scafHtml).toContain("Enforced · 已物理锁死");
      expect(scafHtml).toContain("TODO-confirm:");
      expect(scafHtml).toContain("contracts.py (100% Python 标准库)");

      // 6. RuntimeTruthView (Artboard 11)
      const rtHtml = wrap(
        <RuntimeTruthView
          snapshot={snapshot}
          busy={false}
          onReverify={noop}
          onToggleStatic={noop}
          onToggleSimulatedOutage={noop}
        />,
      );
      expect(rtHtml).toContain("tencent_cloud_live");
      expect(rtHtml).toContain("gh_pages_static");
      expect(rtHtml).toContain("local_sage_hub_dev");
      expect(rtHtml).toContain("degraded_readonly_fallback");
      expect(rtHtml).toContain("e146b78c");

      // 7. CommandPaletteModal searching "C24"
      const paletteHtml = wrap(
        <CommandPaletteModal
          open={true}
          initialQuery="C24"
          entries={bundle.search_index}
          onClose={noop}
          onSelectTarget={noop}
        />,
      );
      expect(paletteHtml).toContain("CONFLICTS#C24");
      expect(paletteHtml).toContain("policy_tcpl_c24_formula_signoff");
    }
  });
});
