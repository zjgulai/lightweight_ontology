import type { AudienceLens, ContractTab, RuntimeEngineState, StudioRoute } from "../types/workbench";

export interface RouteMeta {
  navLabel: string;
  title: string;
  subtitle: string;
}

export const ROUTE_META_BY_LENS: Record<AudienceLens, Record<StudioRoute, RouteMeta>> = {
  business: {
    welcome: {
      navLabel: "首页 · 3 分钟看懂与试玩",
      title: "首页 · 3 分钟看懂与试玩",
      subtitle: "亲手试玩 3 场跨境烧钱事故救援，1 分钟看懂不同角色怎么用",
    },
    ecosystem: {
      navLabel: "灵魂仓生态与领导汇报",
      title: "灵魂仓生态与领导汇报",
      subtitle: "三笔商业大账 · Sage.app × Sage Store L2 底座卡位 · 一键复制汇报讲稿",
    },
    portfolio: {
      navLabel: "全公司规矩总账",
      title: "全公司规矩总账",
      subtitle: "4 大跨境业务场景 · 173 条机器上锁的算账公式与风控红线",
    },
    contracts: {
      navLabel: "算账公式与红线目录",
      title: "算账公式与红线目录",
      subtitle: "公式口径 / 老板拍板红线 / 跨平台名词对账 / AI 拦截闸机 / 旧隐患清单",
    },
    "blast-radius": {
      navLabel: "改规矩影响面测算",
      title: "改规矩影响面测算",
      subtitle: "改一条公式提前查波及哪些系统，对外发摘要零漏报风控警示",
    },
    "mutation-lab": {
      navLabel: "真钱拦截与防篡改演练",
      title: "真钱拦截与防篡改演练",
      subtitle: "24 种违规改法自动验钞报警 · 3 大跨境真实事故沙盘回放",
    },
    scaffolder: {
      navLabel: "30 分钟配新场景向导",
      title: "30 分钟配新场景向导",
      subtitle: "零代码表单填完红线与对账差集，未签字前自动上锁防误上线",
    },
    "runtime-spec": {
      navLabel: "系统连接与断网保底",
      title: "系统连接与断网保底",
      subtitle: "在线实盘、公开体验与断网只读保底状态一览，173 条规矩绝不归零",
    },
  },
  architect: {
    welcome: {
      navLabel: "产品导览与真钱救援沙盘",
      title: "产品导览与真钱救援沙盘",
      subtitle: "轻量级本体定位 · 3 场跨境真钱回放交互演示 · 角色分工入口",
    },
    ecosystem: {
      navLabel: "Sage-Native-soul L2 架构卡位",
      title: "Sage-Native-soul L2 架构卡位",
      subtitle: "L1–L6 全景咬合 · D-22/D-54/D-46/D-68 契约对齐 · 高管三笔大账",
    },
    portfolio: {
      navLabel: "全域联邦总控台",
      title: "全域联邦总控台",
      subtitle: "4 大跨境业务域 · 173 项受控资产联邦账面",
    },
    contracts: {
      navLabel: "五元组契约台账",
      title: "五元组契约台账",
      subtitle: "实体 / 映射 / 口径 / 策略 / 门禁与冲突指针",
    },
    "blast-radius": {
      navLabel: "爆炸半径与投影透视",
      title: "爆炸半径与投影透视",
      subtitle: "4 层拓扑依赖分析与三档蕴含保持投影",
    },
    "mutation-lab": {
      navLabel: "零信任变异与影子实验室",
      title: "零信任变异与影子实验室",
      subtitle: "M1-M6 变异拦截与三大影子回放核验",
    },
    scaffolder: {
      navLabel: "30 分钟新域脚手架",
      title: "30 分钟新域脚手架",
      subtitle: "四大 Profile 模板与 TODO 晋升硬锁预览",
    },
    "runtime-spec": {
      navLabel: "双擎四态运行真值规范",
      title: "双擎四态运行真值规范",
      subtitle: "Web Crypto SHA-256 实时验签与零共享闭包证明",
    },
  },
};

export const NAV_GROUP_LABELS: Record<
  AudienceLens,
  { onboarding: string; control: string; lab: string; federation: string }
> = {
  business: {
    onboarding: "导览与商业价值",
    control: "经营规矩控制面",
    lab: "风控演练与配规矩",
    federation: "4 大跨境业务场景",
  },
  architect: {
    onboarding: "导览与商业价值",
    control: "控制面",
    lab: "验证与工坊",
    federation: "跨境业务域联邦",
  },
};

export const CONTRACT_TAB_LABELS: Record<AudienceLens, Record<ContractTab, string>> = {
  business: {
    calibers: "算账公式与口径",
    policies: "风控红线与阈值",
    crosswalks: "跨平台名词对账",
    action_gates: "AI 自动拦截闸机",
    forbidden_bypasses: "代码旧隐患清单",
  },
  architect: {
    calibers: "度量口径 Calibers",
    policies: "策略红线 Policies",
    crosswalks: "实体与跨平台映射 Crosswalks",
    action_gates: "三态动作门禁 Action Gates",
    forbidden_bypasses: "旁路债务棘轮 Bypass Ratchets",
  },
};

export function formatGovernanceState(state: string, lens: AudienceLens): string {
  if (lens === "architect") return state;
  switch (state) {
    case "enforced":
      return "已上锁生效";
    case "shadow_audit":
      return "试运行观察";
    case "hold_pending_signoff":
      return "待签字冻结";
    case "clean":
      return "已清零";
    case "tracked_debt":
      return "封顶监控中";
    case "draft":
      return "草稿";
    default:
      return state;
  }
}

export function formatEpistemicKind(kind: string | null, lens: AudienceLens): string {
  if (!kind) return "—";
  if (lens === "architect") return kind;
  if (kind === "fact") return "客观事实";
  if (kind === "supplied_policy") return "老板拍板红线";
  return kind;
}

export function formatMatchPrecision(precision: string | null, lens: AudienceLens): string {
  if (!precision) return "—";
  if (lens === "architect") return precision;
  switch (precision) {
    case "exact":
      return "完全一致 (exact)";
    case "narrow":
      return "窄于内部口径 (必填差异说明)";
    case "broad":
      return "宽于内部口径 (必填差异说明)";
    case "derived":
      return "换算衍生口径 (必填差异说明)";
    case "unmapped":
      return "暂未对账 (必填差异说明)";
    default:
      return precision;
  }
}

export function formatGateVerdict(verdict: string, lens: AudienceLens): string {
  if (lens === "architect") return verdict;
  if (verdict === "ALLOWED") return "放行通过 (ALLOWED)";
  if (verdict === "FILTERED") return "已隔离过滤 (FILTERED)";
  if (verdict === "VIOLATION") return "已拉闸拦截 (VIOLATION)";
  return verdict;
}

export function formatEpistemicVerdict(verdict: string, lens: AudienceLens): string {
  if (lens === "architect") return verdict;
  if (verdict === "entailed_from_facts") return "依据：客观事实硬规则";
  if (verdict === "entailed_under_supplied_policy") return "依据：老板拍板管理红线";
  if (verdict === "pending_human_signoff") return "依据：待一号位拍板签字";
  return verdict;
}

export function getLoadingText(lens: AudienceLens): string {
  return lens === "business"
    ? "正在核对全公司 4 大业务域 · 173 条经营风控规矩…"
    : "正在加载并执行 Web Crypto SHA-256 快照验签…";
}

export function getZone0PillText(
  state: RuntimeEngineState,
  primaryPrefix: string,
  lens: AudienceLens,
): { pillLabel: string; title: string } {
  if (lens === "business") {
    switch (state) {
      case "tencent_cloud_live":
        return {
          pillLabel: "经营规矩已锁定 · 防篡改保护中",
          title: "腾讯云在线实盘保护",
        };
      case "gh_pages_static":
        return {
          pillLabel: "公开体验沙盘 · 173 条真实规矩",
          title: "公开在线体验沙盘（纯只读）",
        };
      case "local_sage_hub_dev":
        return {
          pillLabel: "本地全仓联调 · 规矩 100% 同步",
          title: "本地全仓联调保护态",
        };
      case "degraded_readonly_fallback":
        return {
          pillLabel: "断网只读保底 · 规矩未丢失",
          title: "后端暂不可达 · 本地安全快照保底",
        };
    }
  }

  switch (state) {
    case "tencent_cloud_live":
      return {
        pillLabel: `腾讯云实盘 · 已验签 ${primaryPrefix}`,
        title: "腾讯云纯标准库守护服务",
      };
    case "gh_pages_static":
      return {
        pillLabel: "公开演示沙箱 · Pages 同构核",
        title: "GitHub Pages 静态同构沙箱",
      };
    case "local_sage_hub_dev":
      return {
        pillLabel: "本地实盘 · 三仓锁同步 PASS",
        title: "本地 SAGE_HUB 联动研发模式",
      };
    case "degraded_readonly_fallback":
      return {
        pillLabel: "降级保底 · 本地快照只读",
        title: "断连降级只读保底态",
      };
  }
}

export const GLOSSARY_HINTS: Record<string, string> = {
  five_tuple: "把业务规矩固定拆成 5 张表：管哪些商品、各平台怎么叫、公式怎么算、老板红线是多少、AI 什么情况必须拦停。",
  bypass_ratchet: "记录老代码里偷偷写死的预算和阈值，只许减少不许新增，防止研发绕过统一规矩。",
  k7_mutation: "像银行验钞机一样，系统故意造 24 种违规改法自己测自己，证明校验门禁不是摆设。",
  parity_lock: "知识库、广告引擎与本系统三处持有的规矩锁包逐字节核对一致，杜绝各说各话。",
  epistemic: "严格区分「客观事实」（如某商品重 500g、法律禁词）与「老板拍板红线」（如 ROAS 绿线 4.0，到期需复审）。",
  todo_confirm: "还没经过财务或业务一号位正式签字的争议条目，系统强制物理锁死，绝不让 AI 当真执行。",
  entailment: "给飞书机器人或 AI 压缩规矩摘要时，必须 100% 保留双口径警告与平台差异说明，不能为了省字把风控警告剪掉。",
  sssom: "跨平台名词对账标准：只要 Shopify/Amazon 的字段和公司内部定义不完全等价，就必须写明差集说明。",
  zero_shared: "负责打包规矩的代码和负责审计验真的代码物理完全隔离，就像记账员和审计员分开，杜绝自己审自己。",
};

export function buildExecutivePitchScript(): string {
  return [
    "【3 分钟高管汇报讲稿｜OntoKit 跨境经营宪法与 AI 真钱风控闸机】",
    "",
    "一、10 秒破题：我们到底建了什么？",
    "过去我们有知识库（存复盘经验）和业务执行工具（管投放、改价格），但中间缺了一层「全公司唯一认准的机器算账宪法与风控闸机」。",
    "现在 OntoKit 把散落在飞书文档、提示词和代码里的 4 大跨境场景、173 条经营规矩锁成防篡改数字契约，让 AI 在每次建议或动真钱之前先过闸机验签，绝不拿错账本乱花钱。",
    "",
    "二、已经验证的 3 场真实止血案例（AD-Growth × AD-Agent 实装验证）：",
    "1. 防乱指挥：知识库 115 张投放卡中，自动识别并隔离 27 张老板未签字的争议草稿，仅放行 88 张正式规矩给飞书机器人；",
    "2. 防算错账：精准锁定爆款 M9 吸奶器相差 53.33% 的两套成本公式（$67.50 vs $103.50），财务一号位签字前物理锁死，严禁冒充唯一自动扣费标准；",
    "3. 防烧冤枉钱：运营输错未登记 SKU 时当场拉闸熔断（VIOLATION_UNKNOWN_SKU），彻底堵死旧系统悄悄套用爆款 M5 预算建广告计划的漏洞；跨三仓已热接线清零 5 处高危出血点。",
    "",
    "三、三笔商业大账（为什么必须建这一层？）：",
    "1. 真钱风控止血账：收口散落 19 处的 $1500 默认预算隐患，医疗禁词（如 prevent SIDS）一票否决，让 AI 敢从陪聊走向受控盯盘；",
    "2. 核心经营资产防锁定账：两年交学费沉淀的毛利、税率、合规规矩全部资产化沉淀在企业自有契约锁包里，底层大模型随时换，公司规矩 0 丢失；",
    "3. 极低成本横向复制账：零图数据库服务器采购、零重型专家团队，已横向覆盖广告归因、联盟防劫持、营销合规、全渠道毛利库存 4 大域，新业务 30 分钟表单接入，日常维护 < 0.5 小时/周。",
    "",
    "四、在 Sage-Native-soul 生态中的战略卡位（L2 底座赋能双产品）：",
    "- 对接灵魂仓 L2 企业经营语义底座与 D07 独立复核红线门，直接补齐 D-22/D-54（D06-01~03 运行时语义校验 GAP）、W-6.1-01 口径确认卡与 D-46/D-47 红线门禁缺口，契约结构与 D-68 contracts-pin.json 同构；",
    "- 向上赋能 Sage.app 卖家桌面端（退居幕后遵守 D04-05 零工程黑话，驱动收件审批卡与知识隔离提示）；",
    "- 向供给侧赋能 Sage Store（对接 /internal/store-official/ 三权分离 Gate 4 准入验真，配合四大跨境确定性核算器，将 4 大语义锁升级为高毛利行业风控语义包）。",
  ].join("\n");
}
