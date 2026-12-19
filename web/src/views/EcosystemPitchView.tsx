import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Layers,
  MonitorSmartphone,
  ShieldAlert,
  ShieldCheck,
  Store,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "../components/ui/Badge";
import { FlatPanel } from "../components/ui/FlatPanel";
import { SolidButton } from "../components/ui/SolidButton";
import { useAudienceLens } from "../context/AudienceLensContext";
import type { SellerCard, StudioNavTarget, WorkbenchBundle } from "../types/workbench";
import { copyToClipboard } from "../utils/contractHelpers";
import { buildExecutivePitchScript } from "../utils/plainLanguageMap";

interface EcosystemPitchViewProps {
  bundle: WorkbenchBundle;
  onNavigateTarget: (target: StudioNavTarget) => void;
}

interface LayerSpec {
  id: string;
  layerTag: string;
  title: string;
  highlight?: boolean;
  statusLabel: string;
  statusTone: "pass" | "neutral" | "warn";
  summary: string;
  soulDecisions: string[];
  contractDetails: string[];
  honestyNote: string;
}

const SOUL_LAYERS: LayerSpec[] = [
  {
    id: "l6-sage-app",
    layerTag: "L6 · 桌面主场",
    title: "Sage.app 卖家桌面端（前台无感风控触点 · 严守 D04-05 零工程黑话）",
    statusLabel: "L2 标准桥接产物 · 待下游双产品按发版列车消费",
    statusTone: "neutral",
    summary:
      "本系统退居幕后驱动 4 类原生桌面业务卡片，严守 D04-05 + A3 卖家脱敏规则（0 工程黑话泄露），把硬核风控翻译成老板和运营一眼看懂的经营决策单。",
    soulDecisions: ["D-49 壳层稳定", "D04-05 卖家命名隔离", "D-52 收件四轨决策包", "D-54 知识中心四层库"],
    contractDetails: [
      "① VIOLATION 熔断结论 → 驱动「48 收件 / A07c ActionDock」高危审批卡（预算越界、医疗禁词、未知 SKU 当场拦停并请一号位处置）；",
      "② 精确十进制（禁浮点）+ 缺失项 '-' 规则 → 驱动「A08c 独立站诊断卡（查算分离）」与「55b 表格隔离审查窗」；",
      "③ FILTERED 隔离队列 → 驱动「39/42 知识中心」27 份未定稿草稿隔离提示；W-6.1-01 模板驱动一号位 30 天到期复审签认卡。",
    ],
    honestyNote:
      "证据边界：Sanbao 桌面端已落地 ADR-0687 五类资源挂载框架与 GATE-RUN-7D；本仓已完成 sage-app-seller-cards.json 标准 DTO 与 0 禁词自检，待下游按 D-84 发版列车消费。",
  },
  {
    id: "l6-sage-store",
    layerTag: "L6 · 商业供给",
    title: "Sage Store 商业供给市场（三权分离 Gate 4 准入钢印 + 4 款行业风控语义包）",
    statusLabel: "L2 标准桥接产物 · 待下游双产品按发版列车消费",
    statusTone: "neutral",
    summary:
      "对接物理隔离评审台 /internal/store-official/（producer != verifier != publisher 三权分离）五道清洗硬门的 Gate 4，把 4 大跨境语义锁升级为 Store 高毛利行业风控包。",
    soulDecisions: [
      "D-12 六类能力四分离",
      "Store Official Gate 1–5（重点 Gate 4）",
      "D-74 AccessPlan / AccessReceipt 五桶交接",
      "D-61 paper_to_skills M0→M4 净室晋级",
    ],
    contractDetails: [
      "① 拦截第六仓 paper_to_skills 未核验候选卡裸奔上架（其 99.88% 为 LLM 自动打标，必须过合成夹具与确定性核验才达 M2 供给就绪）；",
      "② 协同灵魂仓四大跨境确定性核算器（gross_margin_breakeven_roas、first_leg_dimensional_freight、listing_compliance_threshold、tiered_1688_procurement_quote），彻底消灭大模型心算；",
      "③ 经 D-74 版本化 AccessPlan / AccessReceipt 签名下发，必选组件未全绿强制锁定 partial_blocked，将 4 大跨境域沉淀为可售卖的「行业风控语义包」。",
    ],
    honestyNote:
      "证据边界：Sage-2.0 生产 8 条工作流当前维持 preparing 待三权评审激活、外部平台 L2–L4 高危写保持关闭；本系统已输出 sage-store-semantic-packs.json 4 款标准包清单。",
  },
  {
    id: "l2-ontokit-core",
    layerTag: "★ L2 核心落位",
    title: "企业经营语义底座 & 横切 D07 独立复核红线门（本系统 OntoKit）",
    highlight: true,
    statusLabel: "已在 AD-Growth × AD-Agent 实装验证",
    statusTone: "pass",
    summary:
      "直接填补灵魂仓审计报告中标红的语义校验 GAP 与红线拦停 GAP，以 Git YAML + Draft 2020-12 Schema + SHA-256 锁同构于 D-68 跨产品契约真源。",
    soulDecisions: [
      "D-22 / D-54 权威指标口径字典",
      "D06-01~03 运行时语义校验 GAP",
      "W-6.1-01 口径确认卡签署与到期机制",
      "D-46 / D-47 D07 独立复核与红线硬拒 GAP",
      "D-68 docs/contracts/ contracts-pin.json 同构",
    ],
    contractDetails: [
      "① 补齐 D06-01~03（语义冻结与提案分离、防同名多口径漂移、跨版本口径回放对照），解决 W-6.1-01 口径确认卡缺少轻量模板、签署硬锁与 30 天到期降级提醒的缺口；",
      "② 补齐 D07 独立复核（D-46/D-47）：编译核与校验核物理零共享（防自审）、保障结论不可篡改、外部红线（如医疗禁词）一票否决；",
      "③ 契约层已输出 soul-contracts-pin.fragment.json，与灵魂仓 D-68 contracts-pin.json 保持 JSON Schema 2020-12 + SHA-256 校验同构。",
    ],
    honestyNote:
      "证据边界：4 大跨境域 173 项资产、24/24 变异捕获、8 道自动化门禁及 3 份灵魂仓桥接工件均已实装跑绿；写入灵魂仓正式引脚需按 D-68 双端 owner 共签。",
  },
  {
    id: "l1-execution",
    layerTag: "L1 · 受控执行",
    title: "受控执行与原子能力层（AD-Growth 60 工具 × AD-Agent 115 卡 × DSH 沙盒）",
    statusLabel: "已在 AD-Growth × AD-Agent 实装验证",
    statusTone: "pass",
    summary:
      "已通过无侵入纯标准库契约包完成三仓字节级锁同步，在不改动上游重型架构的前提下清零 5 处真实出血点。",
    soulDecisions: ["D-18 / D-56 模型外 Policy Gate", "D10-04 DSH 沙盒隔离", "Wave A1 三仓热接线实证"],
    contractDetails: [
      "① 三仓锁指纹一致性实测 VERIFIED_PARITY：lightweight_ontology = AD-Growth = AD-Agent = 09456b34（100% 字节级一致）；",
      "② AD-Growth（60 MCP 工具）已清零 trigger_hub 硬编码 ROAS 4.0（1 处）及未知 SKU 静默回落 M9/M5（3 处）；",
      "③ AD-Agent（115 知识卡）已清零飞书 Bot 泄漏 27 张未签字草稿卡（1 处），双仓原生 pytest 零回归通过。",
    ],
    honestyNote:
      "证据边界：AD-Growth 与 AD-Agent 热接线在特性分支 feat/ontokit-hotwire-v1 完成双仓验证；DSH 0.2.2-rc.5 沙盒直连属于下阶段 Sanbao 桥接计划。",
  },
];

const CALCULATOR_LABELS: Record<string, string> = {
  gross_margin_breakeven_roas: "毛利与保本 ROAS 核算器",
  first_leg_dimensional_freight: "头程材积重与阶梯运费核算器",
  listing_compliance_threshold: "平台合规尺寸与禁词门槛核算器",
  tiered_1688_procurement_quote: "1688 阶梯采购 TCO 核算器",
};

export function EcosystemPitchView({ bundle, onNavigateTarget }: EcosystemPitchViewProps) {
  const { isBusiness } = useAudienceLens();
  const [copiedPitch, setCopiedPitch] = useState(false);
  const [expandedLayerId, setExpandedLayerId] = useState<string>("l2-ontokit-core");
  const [previewTab, setPreviewTab] = useState<"seller_app" | "store_shelf">("seller_app");

  const soulBridge = bundle.soul_bridge;
  const sellerCards: SellerCard[] = soulBridge?.seller_cards.cards ?? [];
  const storePacks = soulBridge?.store_packs.packs ?? [];

  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => sellerCards[0]?.card_id ?? "card_action_dock_high_risk_block",
  );
  const [selectedSignoffOption, setSelectedSignoffOption] = useState<string>("opt_finance_net_contribution");
  const [simulatedFeedback, setSimulatedFeedback] = useState<string | null>(null);
  const [showDiagnostic, setShowDiagnostic] = useState<boolean>(false);

  const activeCard = sellerCards.find((c) => c.card_id === selectedCardId) ?? sellerCards[0] ?? null;

  const ps = bundle.portfolio_summary;
  const primaryPrefix = ps.tri_repo_lock_parity.primary_bundle_sha256_prefix.slice(0, 8);

  const handleCopyPitch = () => {
    void copyToClipboard(buildExecutivePitchScript()).then((ok) => {
      if (!ok) return;
      setCopiedPitch(true);
      window.setTimeout(() => setCopiedPitch(false), 1800);
    });
  };

  const handleSimulateCardAction = (card: SellerCard, actionId: string, actionLabel: string) => {
    if (card.card_category === "executive_caliber_signoff" && actionId === "confirm_signoff_demo") {
      const opt = card.signoff_form?.options.find((o) => o.option_id === selectedSignoffOption);
      setSimulatedFeedback(
        `沙盘模拟已签认「${opt?.label ?? "已选方案"}（${opt?.value_decimal ?? ""}）」：全公司看板与投放预算闸机将统一切换至该锁定口径，${card.signoff_form?.review_cycle_days ?? 30} 天后自动推送复审提醒（演示沙盘，未改写线上受控库）。`,
      );
      return;
    }
    setSimulatedFeedback(`沙盘模拟已触发「${actionLabel}」：动作已按企业治理流记录留痕（演示沙盘，零外部写操作）。`);
  };

  return (
    <div className="space-y-6">
      {/* Upper Half: 3 Business ROI Ledgers + One-Click Copy 3-Minute Executive Pitch Script */}
      <FlatPanel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-5 py-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold text-ink-primary">
              为什么跨境 AI 必须建这一层？—— 三笔商业大账与 ROI
            </h2>
            <p className="text-xs text-ink-secondary">
              基于 <span className="font-mono">Sage-Native-soul@73ff7e1</span> 实证架构与本仓{" "}
              <span className="font-mono tabular-nums">
                {ps.domain_count} 大域 · {ps.total_governed_items} 条规矩
              </span>{" "}
              实测数据，可直接投屏向管理层汇报。
            </p>
          </div>
          <SolidButton variant="primary" onClick={handleCopyPitch}>
            {copiedPitch ? <Check className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />}
            {copiedPitch ? "讲稿已复制" : "一键复制 3 分钟领导汇报讲稿"}
          </SolidButton>
        </div>

        {/* Single-layer 3-Column Business Ledger (divide-x, zero nested cards) */}
        <div className="grid grid-cols-1 divide-y divide-outline lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <div className="space-y-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-secondary">第一笔账</span>
              <Badge tone="pass">已堵住 5 处高危出血点</Badge>
            </div>
            <h3 className="font-display text-base font-semibold text-ink-primary">真钱风控止血账</h3>
            <p className="text-xs leading-relaxed text-ink-secondary">
              敢让 AI 从“陪聊”走向“自动盯盘执勤”：已热接线清零 5 处真钱/泄密漏洞（未知 SKU 拉闸、飞书 27 张草稿隔离、ROAS 4.0 动态收口），封顶监控散落{" "}
              <span className="font-mono tabular-nums text-ink-primary">19</span> 处的{" "}
              <span className="font-mono tabular-nums text-ink-primary">$1500</span> 默认预算隐患，医疗禁词{" "}
              <span className="font-mono text-ink-primary">prevent SIDS</span> 一票否决。
            </p>
          </div>

          <div className="space-y-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-secondary">第二笔账</span>
              <Badge tone="neutral">换模型 0 丢失</Badge>
            </div>
            <h3 className="font-display text-base font-semibold text-ink-primary">核心经营资产防锁定账</h3>
            <p className="text-xs leading-relaxed text-ink-secondary">
              拒绝把两年交学费试出来的毛利公式、欧盟 19% VAT 税率与合规禁词写死在单一模型提示词里。全部沉淀为企业自有的 Git 契约锁包（指纹{" "}
              <span className="font-mono tabular-nums text-ink-primary">{primaryPrefix}</span>），底层大模型随时切换，公司经营规矩零丢失。
            </p>
          </div>

          <div className="space-y-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-secondary">第三笔账</span>
              <Badge tone="neutral">维护 &lt; 0.5h/周</Badge>
            </div>
            <h3 className="font-display text-base font-semibold text-ink-primary">极低成本横向复制账</h3>
            <p className="text-xs leading-relaxed text-ink-secondary">
              零图数据库服务器采购、零重型知识图谱博士团队投入。已从广告 MVP 成功横向复制到联盟品牌防劫持、营销合规、欧盟 19% VAT 毛利库存共{" "}
              <span className="font-mono tabular-nums text-ink-primary">4</span> 大域，新业务 30 分钟表单接入。
            </p>
          </div>
        </div>
      </FlatPanel>

      {/* Product End-State Interactive Preview Bay: Sage.app Zero-Jargon Seller Cards & Sage Store 4 Commercial Packs */}
      {soulBridge && (
        <FlatPanel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-5 py-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-ink-primary">
                产品终态交互预览舱：轻量级本体如何变成卖家看得见的价值与 Store 商品？
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                直接读取 <span className="font-mono">artifacts/soul_bridge/</span> 机器桥接工件渲染；标注：
                <span className="font-medium text-ink-primary">[{soulBridge.bridge_status}]</span>。
              </p>
            </div>
            <Badge tone="pass">
              <ShieldCheck className="h-3.5 w-3.5" />
              D04-05 卖家界面禁词扫描：0 工程黑话泄露
            </Badge>
          </div>

          {/* 2 Preview Mode Tabs (Active: strong border + container, never bg-cta) */}
          <div className="flex flex-wrap items-center gap-2 border-b border-outline bg-container-low px-5 py-2.5">
            <button
              type="button"
              onClick={() => setPreviewTab("seller_app")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-3 py-1.5 text-xs transition-colors ${
                previewTab === "seller_app"
                  ? "border-outline-strong bg-container font-semibold text-ink-primary"
                  : "border-transparent bg-transparent text-ink-secondary hover:bg-container hover:text-ink-primary"
              }`}
            >
              <MonitorSmartphone className="h-3.5 w-3.5 shrink-0" />
              Sage.app 卖家桌面端无感风控预览（0 工程黑话）
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab("store_shelf")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-3 py-1.5 text-xs transition-colors ${
                previewTab === "store_shelf"
                  ? "border-outline-strong bg-container font-semibold text-ink-primary"
                  : "border-transparent bg-transparent text-ink-secondary hover:bg-container hover:text-ink-primary"
              }`}
            >
              <Store className="h-3.5 w-3.5 shrink-0" />
              Sage Store 商业供给货架：4 款高毛利行业风控语义包
            </button>
          </div>

          {/* Tab 1: Sage.app Seller Zero-Jargon Native Card Preview */}
          {previewTab === "seller_app" && activeCard && (
            <div className="grid grid-cols-1 divide-y divide-outline lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left Column: 4 Real Business Trigger Events */}
              <div className="divide-y divide-outline bg-container-low lg:col-span-4">
                <div className="px-4 py-3">
                  <p className="text-xs font-semibold text-ink-primary">选择 1 个卖家真实业务触发场景</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">点击切换右侧 Sage.app 原生卡片预览</p>
                </div>
                <ul className="divide-y divide-outline">
                  {sellerCards.map((card, idx) => {
                    const active = card.card_id === activeCard.card_id;
                    return (
                      <li key={card.card_id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCardId(card.card_id);
                            setSimulatedFeedback(null);
                          }}
                          className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                            active ? "bg-container font-medium text-ink-primary" : "text-ink-secondary hover:bg-container"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink-primary">
                              场景 {idx + 1} · {card.surface_display_name}
                            </span>
                            {active && <Badge tone="neutral">当前预览</Badge>}
                          </div>
                          <p className="text-xs text-ink-secondary">{card.trigger_event_label}</p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Right Column: Rendered Seller-Visible Zero-Jargon Card */}
              <div className="flex flex-col divide-y divide-outline bg-container lg:col-span-8">
                <div className="space-y-2.5 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          activeCard.card_category === "action_dock_block"
                            ? "danger"
                            : activeCard.card_category === "knowledge_draft_isolation"
                              ? "pass"
                              : "warn"
                        }
                      >
                        {activeCard.card_category === "action_dock_block" ? (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {activeCard.severity_label}
                      </Badge>
                      <span className="text-xs text-ink-secondary">{activeCard.surface_display_name}</span>
                    </div>
                    <Badge tone="pass">0 工程黑话</Badge>
                  </div>

                  <h3 className="font-display text-base font-semibold text-ink-primary">{activeCard.headline}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{activeCard.summary}</p>
                  <p className="bg-code px-3 py-2 text-xs leading-relaxed text-ink-primary">
                    <strong className="font-semibold">业务影响说明：</strong>
                    {activeCard.impact_statement}
                  </p>
                </div>

                {/* Variant A: ActionDock High-Risk Block Dual Instances */}
                {activeCard.instances && activeCard.instances.length > 0 && (
                  <div className="divide-y divide-outline">
                    {activeCard.instances.map((inst) => (
                      <div key={inst.instance_id} className="space-y-1.5 px-5 py-3.5 text-xs">
                        <p className="font-semibold text-ink-primary">{inst.title}</p>
                        <p className="text-ink-secondary">
                          <strong className="text-ink-primary">决策点：</strong>
                          {inst.decision_point}
                        </p>
                        <p className="text-ink-secondary">
                          <strong className="text-danger-fg">若放行风险：</strong>
                          {inst.risk_impact}
                        </p>
                        <p className="text-ink-secondary">
                          <strong className="text-pass-fg">建议处置：</strong>
                          {inst.recommended_action} ｜ 次选：{inst.secondary_action}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Variant B: Margin & Inventory Exact-Decimal Table */}
                {activeCard.metrics && activeCard.metrics.length > 0 && (
                  <div className="divide-y divide-outline">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-outline bg-container-low text-ink-secondary">
                          <tr>
                            <th className="px-5 py-2 font-medium">核算指标</th>
                            <th className="whitespace-nowrap px-3 py-2 font-medium">精确十进制数值</th>
                            <th className="whitespace-nowrap px-3 py-2 font-medium">单位说明</th>
                            <th className="whitespace-nowrap px-5 py-2 font-medium">核验状态</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline">
                          {activeCard.metrics.map((m) => (
                            <tr key={m.label}>
                              <td className="px-5 py-2.5 font-medium text-ink-primary">{m.label}</td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                                {m.value_decimal}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">{m.unit_label}</td>
                              <td className="whitespace-nowrap px-5 py-2.5">
                                <Badge
                                  tone={
                                    m.value_decimal === "-"
                                      ? "neutral"
                                      : m.status_label.includes("拦截") || m.status_label.includes("切款")
                                        ? "danger"
                                        : "pass"
                                  }
                                >
                                  {m.status_label}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {activeCard.calculator_status && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-container-low px-5 py-3 text-xs">
                        <span className="text-ink-secondary">{activeCard.calculator_status.formula_note}</span>
                        <Badge tone={activeCard.calculator_status.verdict === "PASS" ? "pass" : "danger"}>
                          确定性核算结果：{activeCard.calculator_status.verdict}
                        </Badge>
                      </div>
                    )}
                  </div>
                )}

                {/* Variant C: Knowledge Draft Isolation Transparent Counts */}
                {activeCard.isolation_counts && (
                  <div className="space-y-3 px-5 py-4 text-xs">
                    <div className="grid grid-cols-3 divide-x divide-outline bg-code py-3 text-center">
                      <div>
                        <p className="text-ink-secondary">已扫描知识文档</p>
                        <p className="mt-1 font-display text-lg font-semibold tabular-nums text-ink-primary">
                          {activeCard.isolation_counts.total_scanned_count}
                        </p>
                      </div>
                      <div>
                        <p className="text-ink-secondary">本次引用正式标准</p>
                        <p className="mt-1 font-display text-lg font-semibold tabular-nums text-pass-fg">
                          {activeCard.isolation_counts.approved_count}
                        </p>
                      </div>
                      <div>
                        <p className="text-ink-secondary">已自动隔离待签核草稿</p>
                        <p className="mt-1 font-display text-lg font-semibold tabular-nums text-warn-fg">
                          {activeCard.isolation_counts.isolated_draft_count}
                        </p>
                      </div>
                    </div>
                    <p className="text-ink-secondary">{activeCard.isolation_counts.honesty_notice}</p>
                  </div>
                )}

                {/* Variant D: W-6.1-01 Executive One-Page Caliber Signoff Form */}
                {activeCard.signoff_form && (
                  <div className="space-y-3 px-5 py-4 text-xs">
                    <div className="grid grid-cols-1 gap-2 bg-container-low px-3.5 py-2.5 sm:grid-cols-3">
                      <div>
                        <span className="text-ink-secondary">拍板责任角色：</span>
                        <span className="font-medium text-ink-primary">{activeCard.signoff_form.owner_role_label}</span>
                      </div>
                      <div>
                        <span className="text-ink-secondary">生效范围：</span>
                        <span className="font-medium text-ink-primary">{activeCard.signoff_form.effective_scope_label}</span>
                      </div>
                      <div>
                        <span className="text-ink-secondary">强制复审周期：</span>
                        <span className="font-mono font-semibold tabular-nums text-ink-primary">
                          {activeCard.signoff_form.review_cycle_days} 天
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 divide-y divide-outline bg-code md:grid-cols-2 md:divide-x md:divide-y-0">
                      {activeCard.signoff_form.options.map((opt) => {
                        const checked = selectedSignoffOption === opt.option_id;
                        return (
                          <button
                            key={opt.option_id}
                            type="button"
                            onClick={() => {
                              setSelectedSignoffOption(opt.option_id);
                              setSimulatedFeedback(null);
                            }}
                            className={`flex flex-col gap-1.5 p-4 text-left transition-colors ${
                              checked ? "bg-container text-ink-primary" : "text-ink-secondary hover:bg-container"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink-primary">{opt.label}</span>
                              <Badge tone={checked ? "pass" : "neutral"}>{checked ? "已选中" : "点此选择"}</Badge>
                            </div>
                            <p className="font-mono text-xl font-semibold tabular-nums text-ink-primary">
                              {opt.value_decimal}{" "}
                              <span className="text-xs font-normal text-warn-fg">{opt.delta_note}</span>
                            </p>
                            <p className="leading-relaxed text-ink-secondary">{opt.summary}</p>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-ink-secondary">{activeCard.signoff_form.expiry_policy_note}</p>
                  </div>
                )}

                {/* Card Action Bar (Single Primary CTA) + Sandbox Feedback */}
                <div className="space-y-2.5 px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {activeCard.actions.map((act) => (
                        <SolidButton
                          key={act.action_id}
                          variant={act.role === "primary" ? "primary" : "secondary"}
                          onClick={() => handleSimulateCardAction(activeCard, act.action_id, act.label)}
                        >
                          {act.label}
                        </SolidButton>
                      ))}
                    </div>

                    {!isBusiness && (
                      <button
                        type="button"
                        onClick={() => setShowDiagnostic((prev) => !prev)}
                        className="whitespace-nowrap text-xs font-medium text-ink-secondary underline hover:text-ink-primary"
                      >
                        {showDiagnostic ? "收起 diagnostic_bundle_only 对照" : "展开 diagnostic_bundle_only (屏 73/83)"}
                      </button>
                    )}
                  </div>

                  {simulatedFeedback && (
                    <p className="bg-pass-bg px-3 py-2 text-xs text-pass-fg">{simulatedFeedback}</p>
                  )}

                  {!isBusiness && showDiagnostic && (
                    <pre className="max-h-[200px] overflow-auto bg-code p-3 font-mono text-xs tabular-nums text-ink-primary">
                      <code>{JSON.stringify(activeCard.diagnostic_bundle_only, null, 2)}</code>
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Sage Store 4 Commercial Industry Risk-Control Semantic Packs */}
          {previewTab === "store_shelf" && (
            <div className="divide-y divide-outline">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-container-low px-5 py-2.5 text-xs text-ink-secondary">
                <span>
                  共 <strong className="font-mono tabular-nums text-ink-primary">{storePacks.length}</strong> 款标准行业风控语义包 · 合计{" "}
                  <strong className="font-mono tabular-nums text-ink-primary">
                    {soulBridge.store_packs.total_governed_rules}
                  </strong>{" "}
                  条受控规矩（严格对齐 <span className="font-mono">D-12 / D-73 / D-74</span>）
                </span>
                <span className="font-mono text-ink-secondary">{soulBridge.store_packs.soul_baseline_ref}</span>
              </div>

              <div className="grid grid-cols-1 divide-y divide-outline lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                {storePacks.map((pack, idx) => (
                  <div
                    key={pack.pack_id}
                    className={`flex flex-col justify-between gap-3 p-5 ${idx >= 2 ? "lg:border-t lg:border-outline" : ""}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone="pass">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Gate 4 独立复验 ({pack.store_gate4_proof.mutation_capture_ratio})
                        </Badge>
                        <span className="font-mono text-xs tabular-nums text-ink-secondary">
                          {pack.governed_rule_count} 条受控规矩 · {pack.store_gate4_proof.bundle_sha256.slice(0, 8)}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-display text-sm font-semibold text-ink-primary">{pack.title}</h3>
                        <p className="mt-0.5 text-xs text-ink-secondary">{pack.subtitle}</p>
                      </div>

                      <p className="text-xs leading-relaxed text-ink-secondary">
                        <strong className="text-ink-primary">替老板解决的真钱痛点：</strong>
                        {pack.business_pain_solved}
                      </p>

                      <dl className="divide-y divide-outline bg-code px-3 py-1 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <dt className="text-ink-secondary">守护的不可变专家席位</dt>
                          <dd className="font-mono text-ink-primary">{pack.bound_seat_ids.join(" · ")}</dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <dt className="text-ink-secondary">桌面五类归口挂载 (D-74)</dt>
                          <dd className="text-ink-primary">{pack.sanbao_buckets.join(" / ")}</dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <dt className="text-ink-secondary">协同确定性核算器</dt>
                          <dd className="text-ink-primary">
                            {pack.deterministic_calculators
                              .map((cid) => (isBusiness ? CALCULATOR_LABELS[cid] ?? cid : cid))
                              .join("、")}
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <dt className="text-ink-secondary">三权分离准入钢印</dt>
                          <dd className="font-mono text-ink-primary">
                            {pack.store_gate4_proof.three_power_separation}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-2.5 text-xs">
                      <span className="text-ink-secondary">
                        填补灵魂仓：{pack.soul_audit_gaps_closed.join(" / ")}
                      </span>
                      <SolidButton
                        variant="secondary"
                        onClick={() =>
                          onNavigateTarget({
                            route: "contracts",
                            domainId: pack.source_domain_id,
                            tab: "calibers",
                          })
                        }
                        className="py-1 text-xs"
                      >
                        查看该包明细规矩
                        <ArrowRight className="h-3.5 w-3.5" />
                      </SolidButton>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </FlatPanel>
      )}

      {/* Middle Half: Sage-Native-soul (Sage.app x Sage Store) L1-L6 Architecture Alignment */}
      <FlatPanel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-ink-primary">
              在灵魂仓 Sage-Native-soul（Sage.app × Sage Store）六层架构中的精确卡位图
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              点击任一层级展开与本系统的精确接口契约、灵魂仓决策编号（D-01～D-86）及实装证据边界。
            </p>
          </div>
          <Badge tone="neutral">
            <Layers className="h-3.5 w-3.5" />
            对齐 Sage-Native-soul@73ff7e1
          </Badge>
        </div>

        <ul className="divide-y divide-outline">
          {SOUL_LAYERS.map((layer) => {
            const expanded = expandedLayerId === layer.id;
            return (
              <li
                key={layer.id}
                className={layer.highlight ? "bg-container-low" : "bg-container"}
              >
                <button
                  type="button"
                  onClick={() => setExpandedLayerId(expanded ? "" : layer.id)}
                  aria-expanded={expanded}
                  className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-container-low"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink-primary">
                        {layer.layerTag}
                      </span>
                      <span className="font-display text-sm font-semibold text-ink-primary">
                        {layer.title}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{layer.summary}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 pt-0.5">
                    <Badge tone={layer.statusTone}>
                      {layer.statusTone === "pass" && <ShieldCheck className="h-3.5 w-3.5" />}
                      {layer.statusLabel}
                    </Badge>
                    {expanded ? (
                      <ChevronDown className="h-4 w-4 text-ink-secondary" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-ink-secondary" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="space-y-3 border-t border-outline bg-code px-5 py-4 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-ink-secondary">
                        {isBusiness ? "锚定灵魂仓规则条款：" : "Soul Decisions / Contracts："}
                      </span>
                      {layer.soulDecisions.map((dec) => (
                        <Badge key={dec} tone="neutral">
                          {dec}
                        </Badge>
                      ))}
                    </div>
                    <ul className="space-y-1.5 text-ink-primary">
                      {layer.contractDetails.map((line, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {line}
                        </li>
                      ))}
                    </ul>
                    <p className="border-t border-outline pt-2 text-ink-secondary">
                      <strong className="text-ink-primary">诚实证据边界：</strong>
                      {layer.honestyNote}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </FlatPanel>

      {/* Lower Half: 3-Minute Live Demo Golden Route for Executives */}
      <FlatPanel className="overflow-hidden">
        <div className="border-b border-outline px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            现场给领导演示的 3 分钟黄金动线（一键跳转）
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            开会投屏时按这 3 步点击，不需要讲一句代码架构，3 分钟内讲透业务价值与防伪硬实力。
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-outline lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <div className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <Badge tone="neutral">第 1 分钟 · 亮家底</Badge>
              <h3 className="font-display text-sm font-semibold text-ink-primary">
                看全公司 4 大场景 173 条规矩家底
              </h3>
              <p className="text-xs leading-relaxed text-ink-secondary">
                讲清广告归因、联盟防劫持、营销合规、毛利库存已全部纳管，并指给领导看跨三仓已清零的 5 处真钱出血点。
              </p>
            </div>
            <div>
              <SolidButton
                variant="secondary"
                onClick={() => onNavigateTarget({ route: "portfolio" })}
              >
                一键跳到第 1 分钟演示点
                <ArrowRight className="h-3.5 w-3.5" />
              </SolidButton>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <Badge tone="neutral">第 2 分钟 · 看拉闸与灰锁</Badge>
              <h3 className="font-display text-sm font-semibold text-ink-primary">
                演练输错 SKU 拉闸与 C24 未签字灰锁
              </h3>
              <p className="text-xs leading-relaxed text-ink-secondary">
                现场看 M9 吸奶器 $67.50 vs $103.50（差 53.33%）的对账抽屉，指明财务没签字前自动扣费按钮被物理锁死。
              </p>
            </div>
            <div>
              <SolidButton
                variant="secondary"
                onClick={() =>
                  onNavigateTarget({
                    route: "contracts",
                    domainId: "ad_performance_attribution",
                    tab: "calibers",
                    itemId: "tcpl_anchor_usd",
                  })
                }
              >
                一键跳到第 2 分钟演示点
                <ArrowRight className="h-3.5 w-3.5" />
              </SolidButton>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <Badge tone="neutral">第 3 分钟 · 看防伪验钞</Badge>
              <h3 className="font-display text-sm font-semibold text-ink-primary">
                故意手改 ROAS 4.0 阈值看防伪报警
              </h3>
              <p className="text-xs leading-relaxed text-ink-secondary">
                点一下把 ROAS 4.0 偷偷改成 2.5，独立校验核毫秒级报警拒收——证明任何人和 AI 都绕不开风控铁律。
              </p>
            </div>
            <div>
              <SolidButton
                variant="secondary"
                onClick={() =>
                  onNavigateTarget({
                    route: "mutation-lab",
                    replayCase: "case_c_unknown_sku",
                  })
                }
              >
                一键跳到第 3 分钟演示点
                <ArrowRight className="h-3.5 w-3.5" />
              </SolidButton>
            </div>
          </div>
        </div>
      </FlatPanel>
    </div>
  );
}
