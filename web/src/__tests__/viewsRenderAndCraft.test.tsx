import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppShell } from "../components/AppShell";
import { CommandPaletteModal } from "../components/CommandPaletteModal";
import { GuidedTourBar } from "../components/GuidedTourBar";
import { RuntimeTruthView } from "../components/RuntimeTruthView";
import { AudienceLensProvider } from "../context/AudienceLensContext";
import { verifyWorkbenchBundleIntegrity } from "../kernel/canonicalHash";
import { EngineClient, type RuntimeSnapshot } from "../runtime/engineClient";
import type { WorkbenchBundle } from "../types/workbench";
import { BlastRadiusProjectionView } from "../views/BlastRadiusProjectionView";
import { ContractExplorerView } from "../views/ContractExplorerView";
import { DomainScaffolderView } from "../views/DomainScaffolderView";
import { EcosystemPitchView } from "../views/EcosystemPitchView";
import { MutationShadowLabView } from "../views/MutationShadowLabView";
import { PortfolioView } from "../views/PortfolioView";
import { WelcomeStoryView } from "../views/WelcomeStoryView";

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

describe("OntoKit Studio 2.0 full views, dual audience lens, and tour SSR assertions", () => {
  it("removes PlaceholderRouteView.tsx completely", () => {
    expect(fs.existsSync(PLACEHOLDER_PATH)).toBe(false);
  });

  it("renders WelcomeStoryView, EcosystemPitchView, AppShell, and GuidedTourBar in default business lens", async () => {
    const snapshot = await makeSnapshot();
    const client = new EngineClient({ deployTarget: "gh_pages", baseUrl: "/lightweight_ontology/" });

    for (const theme of ["light", "dark"] as const) {
      const wrapDefault = (node: React.ReactElement) =>
        renderToStaticMarkup(
          <AudienceLensProvider>
            <div data-theme={theme}>{node}</div>
          </AudienceLensProvider>,
        );

      // WelcomeStoryView (default landing #/welcome)
      const welcomeHtml = wrapDefault(
        <WelcomeStoryView
          bundle={bundle}
          client={client}
          onStartTour={noop}
          onNavigateTarget={noop}
        />,
      );
      expect(welcomeHtml).toContain("不让 AI 数字员工");
      expect(welcomeHtml).toContain("《员工经验培训手册》");
      expect(welcomeHtml).toContain("《全公司统一算账宪法与风控闸机》");
      expect(welcomeHtml).toContain("《投放后台与自动打款按钮》");
      expect(welcomeHtml).toContain("隔离 27 张未签字草稿");
      expect(welcomeHtml).toContain("锁住相差 53.33% 双公式");
      expect(welcomeHtml).toContain("输错编码当场拉闸");
      expect(welcomeHtml).toContain("模拟新人向飞书机器人提问投放标准");
      expect(welcomeHtml).toContain("仅放行 88 张正式规矩");
      expect(welcomeHtml).toContain("开启 3 分钟新手交互导览");
      expect(welcomeHtml).toContain("角色 1：老板 / 财务与业务一号位");
      expect(welcomeHtml).toContain("角色 2：跨境运营专家 / 业务域主理人");
      expect(welcomeHtml).toContain("角色 3：AI Agent 与扩展包研发工程师");

      // EcosystemPitchView (#/ecosystem) — Business lens + Sage.app & Sage Store preview bay
      const ecoHtml = wrapDefault(
        <EcosystemPitchView bundle={bundle} onNavigateTarget={noop} />,
      );
      expect(ecoHtml).toContain("真钱风控止血账");
      expect(ecoHtml).toContain("核心经营资产防锁定账");
      expect(ecoHtml).toContain("极低成本横向复制账");
      expect(ecoHtml).toContain("一键复制 3 分钟领导汇报讲稿");
      expect(ecoHtml).toContain("产品终态交互预览舱");
      expect(ecoHtml).toContain("D04-05 卖家界面禁词扫描：0 工程黑话泄露");
      expect(ecoHtml).toContain("Sage.app 卖家桌面端无感风控预览（0 工程黑话）");
      expect(ecoHtml).toContain("Sage Store 商业供给货架：4 款高毛利行业风控语义包");
      expect(ecoHtml).toContain("收件箱 · 高危动作拦停审批卡");
      expect(ecoHtml).toContain("独立站与多渠道经营诊断 · 表格红线核验窗");
      expect(ecoHtml).toContain("知识中心 · 未定稿草稿隔离提示条");
      expect(ecoHtml).toContain("经营决策签认 · 一号位口径确认单");
      expect(ecoHtml).toContain("L2 标准桥接产物 · 待下游双产品按发版列车消费");
      expect(ecoHtml).toContain("Sage-Native-soul");
      expect(ecoHtml).toContain("Sage.app");
      expect(ecoHtml).toContain("Sage Store");
      expect(ecoHtml).toContain("L2");
      expect(ecoHtml).toContain("D-22");
      expect(ecoHtml).toContain("D06-01~03");
      expect(ecoHtml).toContain("Gate 4");
      expect(ecoHtml).toContain("W-6.1-01");
      expect(ecoHtml).toContain("D-68");
      expect(ecoHtml).toContain("已在 AD-Growth × AD-Agent 实装验证");

      // EcosystemPitchView in architect lens exposes diagnostic_bundle_only toggle (Screen 73/83)
      const ecoArchHtml = renderToStaticMarkup(
        <AudienceLensProvider initialLens="architect">
          <div data-theme={theme}>
            <EcosystemPitchView bundle={bundle} onNavigateTarget={noop} />
          </div>
        </AudienceLensProvider>,
      );
      expect(ecoArchHtml).toContain("diagnostic_bundle_only (屏 73/83)");
      expect(ecoArchHtml).toContain("D04-05 卖家界面禁词扫描：0 工程黑话泄露");

      // AppShell + Zone0StatusPopover + GuidedTourBar in business lens
      const shellBusinessHtml = wrapDefault(
        <AppShell
          snapshot={snapshot}
          route="welcome"
          selectedDomainId="ad_performance_attribution"
          theme={theme}
          fontScale="standard"
          busy={false}
          tourStep={0}
          onStartTour={noop}
          onGoTourStep={noop}
          onCloseTour={noop}
          onNavigate={noop}
          onNavigateTarget={noop}
          onSelectDomain={noop}
          onToggleTheme={noop}
          onToggleFontScale={noop}
          onReverify={noop}
          onToggleStatic={noop}
          onRetryConnection={noop}
        >
          <div>body</div>
        </AppShell>,
      );
      expect(shellBusinessHtml).toContain("业务与管理视角");
      expect(shellBusinessHtml).toContain("架构师内核视角");
      expect(shellBusinessHtml).toContain("首页 · 3 分钟看懂与试玩");
      expect(shellBusinessHtml).toContain("灵魂仓生态与领导汇报");
      expect(shellBusinessHtml).toContain("全公司规矩总账");
      expect(shellBusinessHtml).toContain("算账公式与红线目录");
      expect(shellBusinessHtml).toContain("经营规矩已锁定 · 防篡改保护中");
      expect(shellBusinessHtml).toContain("新手实操导览 (第 1 / 4 步)");

      // GuidedTourBar step 4
      const tourStep4Html = wrapDefault(
        <GuidedTourBar activeStepIndex={3} onGoStep={noop} onClose={noop} />,
      );
      expect(tourStep4Html).toContain("新手实操导览 (第 4 / 4 步)");
      expect(tourStep4Html).toContain("完成导览");
    }
  });

  it("translates existing views accurately between business lens and architect lens", async () => {
    const snapshot = await makeSnapshot();
    const client = new EngineClient({ deployTarget: "gh_pages", baseUrl: "/lightweight_ontology/" });

    const renderBusiness = (node: React.ReactElement) =>
      renderToStaticMarkup(<AudienceLensProvider initialLens="business">{node}</AudienceLensProvider>);

    // Business lens assertions (plain language + real business numbers preserved)
    const portfolioBiz = renderBusiness(
      <PortfolioView snapshot={snapshot} busy={false} onReverify={noop} onNavigateTarget={noop} />,
    );
    expect(portfolioBiz).toContain("173");
    expect(portfolioBiz).toContain("09456b34");
    expect(portfolioBiz).toContain("24 / 24");
    expect(portfolioBiz).toContain("37 / 37");
    expect(portfolioBiz).toContain("防伪验钞自检");
    expect(portfolioBiz).toContain("代码旧隐患封顶");
    expect(portfolioBiz).toContain("跨系统规矩同步");
    expect(portfolioBiz).toContain("待负责人拍板签字");

    const contractsBiz = renderBusiness(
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
    expect(contractsBiz).toContain("算账公式与口径");
    expect(contractsBiz).toContain("风控红线与阈值");
    expect(contractsBiz).toContain("跨平台名词对账");
    expect(contractsBiz).toContain("AI 自动拦截闸机");
    expect(contractsBiz).toContain("代码旧隐患清单");
    expect(contractsBiz).toContain("设为自动生效（待签字锁定）");
    expect(contractsBiz).toContain("$67.50");
    expect(contractsBiz).toContain("$103.50");

    const blastBiz = renderBusiness(
      <BlastRadiusProjectionView
        bundle={bundle}
        client={client}
        domainId="ad_performance_attribution"
        itemId="tcpl_anchor_usd"
        onUpdateTarget={noop}
        onNavigateTarget={noop}
      />,
    );
    expect(blastBiz).toContain("对外摘要风控警示 100% 保留（零漏报）");
    expect(blastBiz).toContain("88 / 115 飞书知识卡");

    const scafBiz = renderBusiness(<DomainScaffolderView bundle={bundle} client={client} />);
    expect(scafBiz).toContain("跨平台字段差异对账");
    expect(scafBiz).toContain("已上锁生效 · 签字前物理锁死");
  });

  it("renders all 6 original views and CommandPaletteModal cleanly in architect lens (Light & Dark)", async () => {
    const snapshot = await makeSnapshot();
    const client = new EngineClient({ deployTarget: "gh_pages", baseUrl: "/lightweight_ontology/" });

    for (const theme of ["light", "dark"] as const) {
      const wrap = (node: React.ReactElement) =>
        renderToStaticMarkup(
          <AudienceLensProvider initialLens="architect">
            <div data-theme={theme}>{node}</div>
          </AudienceLensProvider>,
        );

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
      expect(rtHtml).toContain(bundle.workbench_sha256.slice(0, 8));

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
