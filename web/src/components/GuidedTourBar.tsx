import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, X } from "lucide-react";
import type { StudioNavTarget } from "../types/workbench";
import { SolidButton } from "./ui/SolidButton";

export interface GuidedTourStep {
  step: number;
  title: string;
  target: StudioNavTarget;
  guidance: string;
  actionHint: string;
}

export const GUIDED_TOUR_STEPS: GuidedTourStep[] = [
  {
    step: 1,
    title: "亲手触发「输错 SKU 防烧钱拉闸」",
    target: { route: "welcome" },
    guidance: "欢迎来到首页！向下滚动到「3 场跨境烧钱事故救援」沙盘，切到第 3 个故事（或直接试玩第 1 场飞书 27 张草稿隔离）。",
    actionHint: "点击「测试建广告计划闸机」，亲眼看输错新品编码是如何当场熔断、拒绝冒用爆款 M5 预算的。",
  },
  {
    step: 2,
    title: "拆解 M9 相差 53.33% 的双公式灰锁",
    target: {
      route: "contracts",
      domainId: "ad_performance_attribution",
      tab: "calibers",
      itemId: "tcpl_anchor_usd",
    },
    guidance: "系统已为您打开算账公式目录，并展开右侧 400px 详情抽屉——这里并排展示 M9 吸奶器 $67.50 与 $103.50 两套公式的真实差价。",
    actionHint: "注意抽屉顶部的实色灰底锁定按钮：在财务一号位完成 C24 拍板签字前，AI 绝对无法把它设为自动扣费标准。",
  },
  {
    step: 3,
    title: "改规矩前先算影响面 + 飞书零漏报核验",
    target: {
      route: "blast-radius",
      domainId: "ad_performance_attribution",
      itemId: "tcpl_anchor_usd",
    },
    guidance: "上方 4 列拓扑图提前标出了：如果修改这条公式，会波及哪几个系统、几处代码与风控闸机。",
    actionHint: "下方透视区证明：把规矩发给飞书机器人前，系统会自动隔离 27 张未签字草稿，且 100% 保留风险警示不漏报。",
  },
  {
    step: 4,
    title: "灵魂仓生态卡位 + 一键复制领导汇报讲稿",
    target: { route: "ecosystem" },
    guidance: "这里汇总了向管理层汇报的三笔商业大账，以及本系统如何卡位 Sage-Native-soul L2 底座、赋能 Sage.app 与 Sage Store。",
    actionHint: "点击页面右上角「一键复制 3 分钟领导汇报讲稿」，现在就可以直接拿去开经营复盘会！",
  },
];

interface GuidedTourBarProps {
  activeStepIndex: number;
  onGoStep: (index: number) => void;
  onClose: () => void;
}

export function GuidedTourBar({ activeStepIndex, onGoStep, onClose }: GuidedTourBarProps) {
  const safeIdx = Math.max(0, Math.min(GUIDED_TOUR_STEPS.length - 1, activeStepIndex));
  const current = GUIDED_TOUR_STEPS[safeIdx];
  const isFirst = safeIdx === 0;
  const isLast = safeIdx === GUIDED_TOUR_STEPS.length - 1;

  return (
    <div
      role="region"
      aria-label="新手实操导览栏"
      className="border-b border-outline-strong bg-container-low px-4 py-2.5 text-xs text-ink-primary"
    >
      <div className="mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-outline-strong bg-container px-2 py-1 font-medium tabular-nums text-ink-primary">
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            新手实操导览 (第 {current.step} / {GUIDED_TOUR_STEPS.length} 步)
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink-primary">{current.title}</p>
            <p className="mt-0.5 text-ink-secondary">
              {current.guidance} <span className="font-medium text-ink-primary">{current.actionHint}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SolidButton
            variant="secondary"
            disabled={isFirst}
            onClick={() => onGoStep(safeIdx - 1)}
            className="py-1 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            上一步
          </SolidButton>

          {!isLast ? (
            <SolidButton
              variant="primary"
              onClick={() => onGoStep(safeIdx + 1)}
              className="py-1 text-xs"
            >
              下一步：带我跳过去
              <ArrowRight className="h-3.5 w-3.5" />
            </SolidButton>
          ) : (
            <SolidButton variant="primary" onClick={onClose} className="py-1 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5" />
              完成导览
            </SolidButton>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="结束导览"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-outline bg-container px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-container-low hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" />
            结束导览
          </button>
        </div>
      </div>
    </div>
  );
}
