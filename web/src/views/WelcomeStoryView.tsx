import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "../components/ui/Badge";
import { FlatPanel } from "../components/ui/FlatPanel";
import { SolidButton } from "../components/ui/SolidButton";
import { useAudienceLens } from "../context/AudienceLensContext";
import { runIsomorphicShadowReplay } from "../kernel/isomorphicSimulator";
import type { EngineClient } from "../runtime/engineClient";
import type { ShadowReplayResponse, StudioNavTarget, WorkbenchBundle } from "../types/workbench";
import { formatEpistemicVerdict, formatGateVerdict } from "../utils/plainLanguageMap";

type StoryId = "story_feishu" | "story_tcpl" | "story_sku";

interface WelcomeStoryViewProps {
  bundle: WorkbenchBundle;
  client: EngineClient;
  onStartTour: () => void;
  onNavigateTarget: (target: StudioNavTarget) => void;
}

export function WelcomeStoryView({
  bundle,
  client,
  onStartTour,
  onNavigateTarget,
}: WelcomeStoryViewProps) {
  const { lens, isBusiness, setLens } = useAudienceLens();
  const [activeStory, setActiveStory] = useState<StoryId>("story_feishu");
  const [busyStory, setBusyStory] = useState<StoryId | null>(null);

  const [feishuRan, setFeishuRan] = useState(false);
  const [feishuRes, setFeishuRes] = useState<ShadowReplayResponse>(() =>
    runIsomorphicShadowReplay(bundle, {
      case: "case_a_feishu_hold_isolation",
      surface: "feishu_bot_kb_retriever",
    }),
  );

  const [skuInput, setSkuInput] = useState("UNKNOWN_SKU_X99");
  const [skuRan, setSkuRan] = useState(false);
  const [skuRes, setSkuRes] = useState<ShadowReplayResponse>(() =>
    runIsomorphicShadowReplay(bundle, {
      case: "case_c_unknown_sku",
      sku_code: "UNKNOWN_SKU_X99",
    }),
  );

  const ps = bundle.portfolio_summary;
  const m9 = bundle.shadow_replay_presets.case_b_tcpl_dual_formula.m9_summary;

  const handleRunFeishuDemo = async () => {
    setBusyStory("story_feishu");
    try {
      const res = await client.runShadowReplay({
        case: "case_a_feishu_hold_isolation",
        surface: "feishu_bot_kb_retriever",
      });
      setFeishuRes(res);
      setFeishuRan(true);
    } finally {
      setBusyStory(null);
    }
  };

  const handleRunSkuDemo = async (overrideSku?: string) => {
    const targetSku = (overrideSku ?? skuInput).trim() || "UNKNOWN_SKU_X99";
    setBusyStory("story_sku");
    try {
      const res = await client.runShadowReplay({
        case: "case_c_unknown_sku",
        sku_code: targetSku,
      });
      setSkuRes(res);
      setSkuRan(true);
    } finally {
      setBusyStory(null);
    }
  };

  const stories: Array<{ id: StoryId; badge: string; label: string }> = [
    { id: "story_feishu", badge: "故事 1", label: "防乱指挥 · 隔离 27 张未签字草稿" },
    { id: "story_tcpl", badge: "故事 2", label: "防算错账 · 锁住相差 53.33% 双公式" },
    { id: "story_sku", badge: "故事 3", label: "防烧冤枉钱 · 输错编码当场拉闸" },
  ];

  return (
    <div className="space-y-6">
      {/* Block 1: 10-Second Value Proposition Hero + 3-Column Role Strip (Zero Box-in-Box) */}
      <FlatPanel className="overflow-hidden">
        <div className="space-y-4 px-5 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="pass">
              <ShieldCheck className="h-3.5 w-3.5" />
              已在 AD-Growth × AD-Agent 实装验证
            </Badge>
            <Badge tone="neutral">
              {ps.domain_count} 大跨境业务域 · {ps.total_governed_items} 条受控规矩
            </Badge>
            <Badge tone="neutral">
              已清零 {ps.bypass_ratchet.wave_a1_zeroed_total} 处高危真钱/泄密漏洞
            </Badge>
          </div>

          <div className="max-w-4xl space-y-2">
            <h2 className="font-display text-xl font-semibold leading-snug text-ink-primary md:text-2xl">
              不让 AI 数字员工“拿错账本乱花钱”——跨境品牌的经营宪法与真钱风控闸机
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              把散落在飞书文档、提示词和代码里的算账公式、毛利底线与合规禁词，锁成全公司唯一认准的机器铁律。
              {!isBusiness && (
                <span className="ml-1 font-mono text-xs text-ink-secondary">
                  (Git YAML → Canonical SHA-256 Lock → Zero-Dep contracts.py / ontology:// MCP)
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <SolidButton variant="primary" onClick={onStartTour}>
              <BookOpen className="h-4 w-4" />
              开启 3 分钟新手交互导览
            </SolidButton>
            <SolidButton
              variant="secondary"
              onClick={() => onNavigateTarget({ route: "ecosystem" })}
            >
              <Briefcase className="h-4 w-4" />
              查看领导汇报页与灵魂仓生态卡位
              <ArrowRight className="h-3.5 w-3.5" />
            </SolidButton>
            <SolidButton
              variant="secondary"
              onClick={() => onNavigateTarget({ route: "portfolio" })}
            >
              查看 4 大场景 173 条规矩总账
              <ArrowRight className="h-3.5 w-3.5" />
            </SolidButton>
          </div>
        </div>

        {/* Single-layer 3-column architectural analogy strip (divide-x, zero nested cards) */}
        <div className="grid grid-cols-1 divide-y divide-outline border-t border-outline bg-container-low lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <div className="p-4">
            <p className="text-xs font-medium text-ink-secondary">① 知识库（如 AD-Agent）</p>
            <p className="mt-1 font-display text-base font-semibold text-ink-primary">
              《员工经验培训手册》
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              存了 <span className="font-mono tabular-nums text-ink-primary">115</span> 张投放复盘卡，但混有{" "}
              <span className="font-mono tabular-nums text-ink-primary">27</span> 张内部还在吵架、老板没签字的争议草稿。
            </p>
          </div>

          <div className="bg-container p-4">
            <p className="text-xs font-semibold text-pass-fg">② 轻量级本体（本系统 · L2 底座）</p>
            <p className="mt-1 font-display text-base font-semibold text-ink-primary">
              《全公司统一算账宪法与风控闸机》
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              给每条公式发“口径身份证”，把老板红线锁成防篡改数字封条：没签字不放行、算错账不扣费、越界当场拉闸。
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs font-medium text-ink-secondary">③ 业务执行工具（如 AD-Growth / Sage Store）</p>
            <p className="mt-1 font-display text-base font-semibold text-ink-primary">
              《投放后台与自动打款按钮》
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              手握 <span className="font-mono tabular-nums text-ink-primary">60+</span> 执行工具与自动投放脚本，每次花真钱或调价前必须先过闸机验签。
            </p>
          </div>
        </div>
      </FlatPanel>

      {/* Block 2: Interactive 3 Real-Money Accident Rescue Sandbox */}
      <FlatPanel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-ink-primary">
              这个广告案例到底在表达什么？—— 亲手试玩 3 场跨境烧钱事故救援
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              以下 3 场均调用真实锁包与风控闸机实时演算（全程沙盘只读），点一下就能看「拦截前 vs 拦截后」对比。
            </p>
          </div>
          <Badge tone="neutral">实时调用真实风控闸机</Badge>
        </div>

        {/* 3 Story Switch Tabs (Active uses --bg-container-low + --border-strong, never --cta-bg) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-outline bg-container-low px-5 py-2.5">
          {stories.map((st) => {
            const active = activeStory === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStory(st.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-3 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-outline-strong bg-container font-semibold text-ink-primary"
                    : "border-transparent bg-transparent text-ink-secondary hover:bg-container hover:text-ink-primary"
                }`}
              >
                <span className="font-mono text-xs text-ink-secondary">{st.badge}</span>
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>

        {/* Story 1: Feishu 27 Unsigned Draft Isolation */}
        {activeStory === "story_feishu" && (
          <div className="divide-y divide-outline">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="max-w-3xl space-y-1">
                <p className="text-sm font-semibold text-ink-primary">
                  防乱指挥：拦住飞书机器人偷读“27 张没签字的争议草稿”
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  业务痛点：知识库 115 张投放经验卡里，有 27 张内部还在吵架、老板没签字。以前 AI 一股脑全读进去瞎指挥新人投手；接入闸机后，未签字草稿自动贴封条隔离。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SolidButton
                  variant="primary"
                  disabled={busyStory === "story_feishu"}
                  onClick={() => void handleRunFeishuDemo()}
                >
                  <Play className="h-3.5 w-3.5" />
                  {busyStory === "story_feishu" ? "正在模拟检索…" : "模拟新人向飞书机器人提问投放标准"}
                </SolidButton>
                <SolidButton
                  variant="secondary"
                  onClick={() =>
                    onNavigateTarget({
                      route: "blast-radius",
                      domainId: "ad_performance_attribution",
                      itemId: "tcpl_anchor_usd",
                    })
                  }
                >
                  查看被隔离的草稿清单
                  <ArrowRight className="h-3.5 w-3.5" />
                </SolidButton>
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-outline md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="bg-code p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-danger-fg">拦截前（旧飞书 Bot 逻辑）</p>
                  <Badge tone="danger">泄密 27 张争议草稿</Badge>
                </div>
                <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink-primary">
                  {String(feishuRes.scanned_total ?? 115)} / {String(feishuRes.scanned_total ?? 115)} 张全混入
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  不分“老板已拍板”还是“员工讨论草稿”，全部喂给大模型生成投放建议，新人误按草稿调预算直接亏钱。
                </p>
              </div>

              <div className="bg-container p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-pass-fg">
                    拦截后（现行闸机{feishuRan ? " · 刚刚实测" : " · 预载实测"}）
                  </p>
                  <Badge tone="warn">{formatGateVerdict(feishuRes.gate_verdict, lens)}</Badge>
                </div>
                <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink-primary">
                  仅放行 {String(feishuRes.allowed_review ?? 88)} 张正式规矩 · 隔离{" "}
                  <span className="text-warn-fg">{String(feishuRes.filtered_hold_pending_signoff ?? 27)}</span> 张草稿
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  已自动贴封条隔离 27 张未签字卡（{formatEpistemicVerdict(feishuRes.epistemic_verdict, lens)}），且不静默丢弃、每张被拦截卡片均可溯源审计。
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Story 2: M9 TCPL 53.33% Dual Formula Lock */}
        {activeStory === "story_tcpl" && (
          <div className="divide-y divide-outline">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="max-w-3xl space-y-1">
                <p className="text-sm font-semibold text-ink-primary">
                  防算错账：锁住爆款 M9 吸奶器“相差 53.33% 的两套成本公式”
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  业务痛点：同样算 M9 目标转化成本（TCPL），财务净贡献公式算{" "}
                  <span className="font-mono font-semibold tabular-nums text-ink-primary">
                    ${m9.formula_a_economics_tcpl_usd.toFixed(2)}
                  </span>
                  ，投放预算脚本算{" "}
                  <span className="font-mono font-semibold tabular-nums text-ink-primary">
                    ${m9.formula_b_constitution_step1_tcpl_usd.toFixed(2)}
                  </span>{" "}
                  （相差 <span className="font-mono font-semibold tabular-nums text-warn-fg">+{m9.delta_pct.toFixed(2)}%</span>）；同样汇报消毒器 ROAS，美金全费是{" "}
                  <span className="font-mono font-semibold tabular-nums text-ink-primary">1.60x</span>，人民币纯广告费是{" "}
                  <span className="font-mono font-semibold tabular-nums text-ink-primary">13.65x</span>。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SolidButton
                  disabled
                  title="CONFLICTS#C24 财务签字未完成前，系统物理禁止晋升为线上唯一自动扣费标准"
                >
                  <Lock className="h-3.5 w-3.5" />
                  强行设为线上唯一自动扣费标准（受 C24 待签字阻塞）
                </SolidButton>
                <SolidButton
                  variant="primary"
                  onClick={() =>
                    onNavigateTarget({
                      route: "contracts",
                      domainId: "ad_performance_attribution",
                      tab: "calibers",
                      itemId: "tcpl_anchor_usd",
                    })
                  }
                >
                  打开右侧 400px 对账抽屉查看详情
                  <ArrowRight className="h-3.5 w-3.5" />
                </SolidButton>
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-outline md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="bg-code p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-ink-secondary">账单 A · 财务净贡献口径</span>
                  <Badge tone="warn">口径身份证 · economics.py</Badge>
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
                  ${m9.formula_a_economics_tcpl_usd.toFixed(2)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  扣除完整履约、税费与毛利底线后的保守获客上限，适合核算单件真实盈利。
                </p>
              </div>

              <div className="bg-code p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-ink-secondary">账单 B · 投放预算宪法口径</span>
                  <Badge tone="warn">口径身份证 · budget_constitution.py</Badge>
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
                  ${m9.formula_b_constitution_step1_tcpl_usd.toFixed(2)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  比财务口径高出 <span className="font-mono font-semibold tabular-nums text-warn-fg">+$36.00 (+{m9.delta_pct.toFixed(2)}%)</span>。两套并存但强制贴双徽章，绝不混用。
                </p>
              </div>

              <div className="bg-container p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-ink-secondary">同场对照 · 消毒器 ROAS 双口径</span>
                  <Badge tone="neutral">美金全费 vs 人民币纯广</Badge>
                </div>
                <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-ink-primary">
                  1.60x <span className="text-xs font-normal text-ink-secondary">vs</span> 13.65x
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  同名 ROAS 在不同币种和费用分母下相差 8.5 倍；本体强制随数字带出口径徽章，杜绝“拿人民币口径向老板报美金账”。
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Story 3: Unknown SKU Fail-Closed Guard */}
        {activeStory === "story_sku" && (
          <div className="divide-y divide-outline">
            <div className="space-y-3 px-5 py-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink-primary">
                  防烧冤枉钱：输错新品编码当场拉闸，拒绝“悄悄套用爆款 M5 预算”
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  业务痛点：运营手滑输了一个未登记的新品编码，旧系统为了不报错，竟然静默套用爆款 <span className="font-mono text-ink-primary">&quot;M5&quot;</span> 的客单价和毛利率去建广告计划！亲自试试随便输入一个假编码：
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="输入待测试商品 SKU 编码"
                  value={skuInput}
                  onChange={(e) => setSkuInput(e.target.value)}
                  placeholder="随便输一个新品编码，例如 UNKNOWN_SKU_X99"
                  className="min-w-[240px] flex-1 rounded border border-outline-strong bg-container px-3 py-1.5 font-mono text-xs text-ink-primary outline-none focus:border-ink-primary"
                />
                <SolidButton
                  variant="primary"
                  disabled={busyStory === "story_sku"}
                  onClick={() => void handleRunSkuDemo()}
                >
                  <Play className="h-3.5 w-3.5" />
                  {busyStory === "story_sku" ? "闸机核验中…" : "测试建广告计划闸机"}
                </SolidButton>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-ink-secondary">快速体验：</span>
                <button
                  type="button"
                  onClick={() => {
                    setSkuInput("NEW_PUMP_999");
                    void handleRunSkuDemo("NEW_PUMP_999");
                  }}
                  className="whitespace-nowrap rounded border border-outline bg-container-low px-2.5 py-1 font-mono text-xs text-ink-primary hover:border-outline-strong"
                >
                  随便输错编码: NEW_PUMP_999
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSkuInput("M9");
                    void handleRunSkuDemo("M9");
                  }}
                  className="whitespace-nowrap rounded border border-outline bg-container-low px-2.5 py-1 font-mono text-xs text-ink-primary hover:border-outline-strong"
                >
                  合法登记编码: M9
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-outline md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="bg-code p-5">
                <p className="text-xs font-semibold text-danger-fg">拦截前（旧脚本静默回落行为）</p>
                <p className="mt-2 text-sm font-semibold text-ink-primary">
                  查不到 <span className="font-mono">{skuInput || "UNKNOWN_SKU_X99"}</span>？偷偷用爆款 M5 参数直接建计划烧钱！
                </p>
                <p className="mt-1.5 text-xs text-ink-secondary">
                  旧代码存在 3 处隐藏回落，不报任何错误就把新品当成 M5 算预算，等投手次日看报表时广告费已经烧光。
                </p>
              </div>

              <div className="bg-container p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink-primary">
                    拦截后（现行闸机实时裁决{skuRan ? " · 刚刚实测" : ""}）
                  </p>
                  <Badge tone={skuRes.gate_verdict === "ALLOWED" ? "pass" : "danger"}>
                    {skuRes.gate_verdict === "ALLOWED" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {formatGateVerdict(skuRes.gate_verdict, lens)}
                  </Badge>
                </div>
                {skuRes.gate_verdict === "ALLOWED" ? (
                  <p className="mt-2 text-sm font-semibold text-pass-fg">
                    合法已登记编码 {String(skuRes.sku_code ?? skuInput)} · 允许按已锁参数建计划（仍受 C24 双公式标识提示）
                  </p>
                ) : (
                  <p className="mt-2 text-sm font-semibold text-danger-fg">
                    已拉闸熔断 · 拒绝冒用默认爆款 M5 预算（拦截码{" "}
                    <span className="font-mono">{skuRes.error_code ?? "VIOLATION_UNKNOWN_SKU"}</span>）
                  </p>
                )}
                <p className="mt-1.5 text-xs text-ink-secondary">
                  {formatEpistemicVerdict(skuRes.epistemic_verdict, lens)} · 闸机同时输出防伪审计凭条，确保每次拦停可追溯。
                </p>
              </div>
            </div>
          </div>
        )}
      </FlatPanel>

      {/* Block 3: 1-Minute Role-Based Operating Handbook (3-Column divide-x, Zero Box-in-Box) */}
      <FlatPanel className="overflow-hidden">
        <div className="border-b border-outline px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            不同角色日常怎么操作本系统？（1 分钟分工手册）
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            无需全员懂代码：按岗位只做属于自己的 2 步，系统自动在幕后保证公式与红线 100% 咬合。
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-outline lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {/* Role 1 */}
          <div className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-semibold text-ink-primary">
                  角色 1：老板 / 财务与业务一号位
                </p>
                <Badge tone="pass">零代码</Badge>
              </div>
              <p className="text-xs text-ink-secondary">
                <strong className="text-ink-primary">日常只做 2 步：</strong>① 定期看一眼「待一号位拍板的分歧清单」，对两套公式或利润底线做最终裁决；② 在{" "}
                <span className="font-mono">Sage.app</span> 收件箱里一键点审批。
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
                    filter: "todo_blocked",
                  })
                }
              >
                去看看待一号位拍板的 {ps.todo_confirm_blockers_total} 项分歧
                <ArrowRight className="h-3.5 w-3.5" />
              </SolidButton>
            </div>
          </div>

          {/* Role 2 */}
          <div className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-semibold text-ink-primary">
                  角色 2：跨境运营专家 / 业务域主理人
                </p>
                <Badge tone="pass">零代码表单</Badge>
              </div>
              <p className="text-xs text-ink-secondary">
                <strong className="text-ink-primary">日常只做 2 步：</strong>① 开新站点（如欧盟/日本）或新风控场景时，打开 4 步向导选模板、填红线与平台差集；② 没定稿的勾“待确认”，30 分钟导出规则包交审。
              </p>
            </div>
            <div>
              <SolidButton
                variant="secondary"
                onClick={() => onNavigateTarget({ route: "scaffolder" })}
              >
                去体验 30 分钟配新场景向导
                <ArrowRight className="h-3.5 w-3.5" />
              </SolidButton>
            </div>
          </div>

          {/* Role 3 */}
          <div className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-semibold text-ink-primary">
                  角色 3：AI Agent 与扩展包研发工程师
                </p>
                <Badge tone="neutral">10 分钟接线</Badge>
              </div>
              <p className="text-xs text-ink-secondary">
                <strong className="text-ink-primary">日常只做 2 步：</strong>① 导出纯标准库只读锁包（零重型依赖）放进工具目录；② 跑通 CI 8 道防伪门禁后对接{" "}
                <span className="font-mono">Sage Store</span> 供给准入。
              </p>
            </div>
            <div>
              <SolidButton
                variant="secondary"
                onClick={() => {
                  setLens("architect");
                  onNavigateTarget({ route: "contracts", domainId: "ad_performance_attribution", lens: "architect" });
                }}
              >
                <Wrench className="h-3.5 w-3.5" />
                切换架构师视角看技术接线
                <ArrowRight className="h-3.5 w-3.5" />
              </SolidButton>
            </div>
          </div>
        </div>
      </FlatPanel>
    </div>
  );
}
