import { CheckCircle2, CloudOff, Cpu, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import type { RuntimeSnapshot } from "../runtime/engineClient";
import type { RuntimeEngineState } from "../types/workbench";
import { Badge } from "./ui/Badge";
import { FlatPanel } from "./ui/FlatPanel";
import { SolidButton } from "./ui/SolidButton";

interface RuntimeTruthViewProps {
  snapshot: RuntimeSnapshot;
  busy: boolean;
  onReverify: () => void;
  onToggleStatic: (pinned: boolean) => void;
  onToggleSimulatedOutage: (enabled: boolean) => void;
}

const STATE_CARDS: Array<{
  state: RuntimeEngineState;
  code: string;
  title: string;
  dataSource: string;
  apiTraffic: string;
  writeProtection: string;
  resilience: string;
}> = [
  {
    state: "tencent_cloud_live",
    code: "态 A · tencent_cloud_live",
    title: "腾讯云实盘容器托管态",
    dataSource: "workbench-bundle.json + 真实 Python /api/v1/* 双核",
    apiTraffic: "优先调用 /api/v1/{healthz,blast-radius,loss-report,mutate-verify,shadow-replay,scaffold-preview}",
    writeProtection: "visitor_write_protected = true（临时沙箱销毁）",
    resilience: "API 超时或 5xx 时零白屏降级至态 D",
  },
  {
    state: "gh_pages_static",
    code: "态 B · gh_pages_static",
    title: "GitHub Pages 静态同构态",
    dataSource: "data/workbench-bundle.json（Web Crypto SHA-256 验签）",
    apiTraffic: "零 /api/v1/* 请求（100% 浏览器同构微内核本地计算）",
    writeProtection: "纯只读静态部署 · 零磁盘副作用",
    resilience: "任意 Hash 路由刷新零 404（/lightweight_ontology/）",
  },
  {
    state: "local_sage_hub_dev",
    code: "态 C · local_sage_hub_dev",
    title: "本地 SAGE_HUB 三仓联动研发态",
    dataSource: "实时挂载 AD-Growth + AD-Agent 只读扫描与三仓锁验签",
    apiTraffic: "连接 /api/v1/*（sage_hub_connected = true）",
    writeProtection: "跨仓 100% 只读，变异演练仅在 TemporaryDirectory",
    resilience: "实时复核 115 张飞书卡与 37/37 旁路棘轮水位",
  },
  {
    state: "degraded_readonly_fallback",
    code: "态 D · degraded_readonly_fallback",
    title: "断连降级只读保底态（空 ≠ 读不到）",
    dataSource: "保留已验签 workbench-bundle.json 快照 + 同构校验核",
    apiTraffic: "后端不可达期间暂停写探针，提供 [重试连接] 手动恢复",
    writeProtection: "强制只读保底（173 项资产绝不归零）",
    resilience: "顶栏常驻琥珀色保底横幅明确提示降级原因",
  },
];

export function RuntimeTruthView({
  snapshot,
  busy,
  onReverify,
  onToggleStatic,
  onToggleSimulatedOutage,
}: RuntimeTruthViewProps) {
  const { bundle, integrity } = snapshot;
  const kp = bundle.kernel_proof;
  const ps = bundle.portfolio_summary;

  return (
    <div className="space-y-6">
      {/* Control Action Bar */}
      <FlatPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={integrity.ok ? "pass" : "danger"}>
                {integrity.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                {integrity.ok ? "Web Crypto SHA-256 验签通过" : "验签失败"}
              </Badge>
              <Badge tone={snapshot.engineState === "degraded_readonly_fallback" ? "warn" : "neutral"}>
                当前运行态：{snapshot.engineState}
              </Badge>
              <span className="font-mono text-xs tabular-nums text-ink-secondary">
                校验耗时 {integrity.verifiedAtMs} ms · 最近复核 {snapshot.lastVerifiedIso.slice(11, 19)} UTC
              </span>
            </div>
            <p className="text-sm text-ink-secondary">{integrity.message}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SolidButton
              variant="secondary"
              disabled={busy}
              onClick={() => onToggleStatic(!snapshot.userPinnedStatic)}
            >
              <Cpu className="h-4 w-4" />
              {snapshot.userPinnedStatic ? "切回后端 API 检测" : "切换静态同构沙箱"}
            </SolidButton>
            <SolidButton
              variant="secondary"
              disabled={busy}
              onClick={() => onToggleSimulatedOutage(!snapshot.simulatedOutage)}
            >
              <CloudOff className="h-4 w-4" />
              {snapshot.simulatedOutage ? "结束 503 演练并恢复" : "模拟 503 断连降级演练"}
            </SolidButton>
            <SolidButton variant="primary" disabled={busy} onClick={onReverify}>
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              实时重新验签
            </SolidButton>
          </div>
        </div>
      </FlatPanel>

      {/* 2x2 Four-State Truth Cards */}
      <div>
        <h2 className="mb-3 font-display text-base font-semibold text-ink-primary">
          双端运行引擎四态真值对照（画板 11）
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {STATE_CARDS.map((card) => {
            const active = snapshot.engineState === card.state;
            return (
              <FlatPanel
                key={card.state}
                className={`p-4 ${active ? "border-outline-strong bg-container-low" : ""}`}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-outline pb-2.5">
                  <div>
                    <p className="font-mono text-xs text-ink-secondary">{card.code}</p>
                    <h3 className="mt-0.5 font-display text-base font-semibold text-ink-primary">
                      {card.title}
                    </h3>
                  </div>
                  <Badge tone={active ? (card.state === "degraded_readonly_fallback" ? "warn" : "pass") : "neutral"}>
                    {active ? "当前激活" : "待命"}
                  </Badge>
                </div>
                <dl className="divide-y divide-outline text-xs">
                  <div className="py-1.5">
                    <dt className="font-medium text-ink-secondary">数据与验签来源</dt>
                    <dd className="mt-0.5 text-ink-primary">{card.dataSource}</dd>
                  </div>
                  <div className="py-1.5">
                    <dt className="font-medium text-ink-secondary">网络请求策略</dt>
                    <dd className="mt-0.5 text-ink-primary">{card.apiTraffic}</dd>
                  </div>
                  <div className="py-1.5">
                    <dt className="font-medium text-ink-secondary">只读与写保护</dt>
                    <dd className="mt-0.5 text-ink-primary">{card.writeProtection}</dd>
                  </div>
                  <div className="py-1.5">
                    <dt className="font-medium text-ink-secondary">韧性与回退不变量</dt>
                    <dd className="mt-0.5 text-ink-primary">{card.resilience}</dd>
                  </div>
                </dl>
              </FlatPanel>
            );
          })}
        </div>
      </div>

      {/* Zero-Shared-Logic Kernel Proof + Live Domain Lock Verification Table */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <FlatPanel className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-outline pb-2.5">
            <h2 className="font-display text-base font-semibold text-ink-primary">
              双核零共享闭包证明（kernel_proof）
            </h2>
            <Badge tone={kp.zero_shared_logic_verified ? "pass" : "danger"}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {kp.zero_shared_logic_verified ? "交集 = ∅" : "发现违规共享"}
            </Badge>
          </div>
          <dl className="divide-y divide-outline text-xs">
            <div className="py-2">
              <dt className="text-ink-secondary">编译核闭包（compiler_closure）</dt>
              <dd className="mt-1 font-mono text-ink-primary">{kp.compiler_closure.join(", ")}</dd>
            </div>
            <div className="py-2">
              <dt className="text-ink-secondary">独立校验核闭包（checker_closure）</dt>
              <dd className="mt-1 font-mono text-ink-primary">{kp.checker_closure.join(", ")}</dd>
            </div>
            <div className="py-2">
              <dt className="text-ink-secondary">传递 import 交集（intersection）</dt>
              <dd className="mt-1 font-mono text-ink-primary">
                {kp.intersection.length === 0 ? "[]（严格为空集）" : kp.intersection.join(", ")}
              </dd>
            </div>
            <div className="py-2">
              <dt className="text-ink-secondary">上层编排隔离模块</dt>
              <dd className="mt-1 font-mono text-ink-primary">{kp.orchestration_modules.join(", ")}</dd>
            </div>
            <div className="py-2">
              <dt className="text-ink-secondary">工作台快照 SHA-256（声明 vs 重算）</dt>
              <dd className="mt-1 break-all rounded border border-outline bg-code px-2 py-1 font-mono tabular-nums text-ink-primary">
                {integrity.declaredWorkbenchSha256 ?? "—"}
                {integrity.declaredWorkbenchSha256 === integrity.recomputedWorkbenchSha256
                  ? " (== 重算一致)"
                  : ` (!= ${integrity.recomputedWorkbenchSha256 ?? "missing"})`}
              </dd>
            </div>
          </dl>
        </FlatPanel>

        <FlatPanel className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-outline px-4 py-3">
            <h2 className="font-display text-base font-semibold text-ink-primary">
              4 大业务域锁 Web Crypto 实测重算
            </h2>
            <span className="font-mono text-xs tabular-nums text-ink-secondary">
              {ps.total_governed_items} 项资产 · 旁路 {ps.bypass_ratchet.current_actual_total ?? "—"}/{ps.bypass_ratchet.current_max_allowed_total}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline bg-container-low text-ink-secondary">
                <tr>
                  <th className="px-4 py-2 font-medium">域 ID</th>
                  <th className="px-4 py-2 font-medium">bundle_sha256（前 12 位）</th>
                  <th className="px-4 py-2 font-medium">重算结果</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {integrity.domainLockResults.map((res) => (
                  <tr key={res.domainId ?? "unknown"}>
                    <td className="px-4 py-2.5 font-mono text-ink-primary">{res.domainId ?? "—"}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-ink-secondary">
                      {res.recomputedSha256 ? `${res.recomputedSha256.slice(0, 12)}…` : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={res.ok ? "pass" : "danger"}>
                        {res.ok ? "PASS" : res.errorCode ?? "FAIL"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </FlatPanel>
      </div>
    </div>
  );
}
