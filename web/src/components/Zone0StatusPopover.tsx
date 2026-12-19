import { CheckCircle2, Cloud, Laptop, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RuntimeSnapshot } from "../runtime/engineClient";
import type { RuntimeEngineState } from "../types/workbench";
import { Badge, type BadgeTone } from "./ui/Badge";
import { SolidButton } from "./ui/SolidButton";

export function getEngineStateMeta(state: RuntimeEngineState, primaryPrefix: string): {
  pillLabel: string;
  title: string;
  tone: BadgeTone;
} {
  switch (state) {
    case "tencent_cloud_live":
      return {
        pillLabel: `腾讯云实盘 · 已验签 ${primaryPrefix}`,
        title: "腾讯云纯标准库守护服务",
        tone: "pass",
      };
    case "gh_pages_static":
      return {
        pillLabel: "公开演示沙箱 · Pages 同构核",
        title: "GitHub Pages 静态同构沙箱",
        tone: "neutral",
      };
    case "local_sage_hub_dev":
      return {
        pillLabel: "本地实盘 · 三仓锁同步 PASS",
        title: "本地 SAGE_HUB 联动研发模式",
        tone: "pass",
      };
    case "degraded_readonly_fallback":
      return {
        pillLabel: "降级保底 · 本地快照只读",
        title: "断连降级只读保底态",
        tone: "warn",
      };
  }
}

interface Zone0StatusPopoverProps {
  snapshot: RuntimeSnapshot;
  busy: boolean;
  onReverify: () => void;
  onToggleStatic: (pinned: boolean) => void;
  onOpenRuntimeSpec: () => void;
}

export function Zone0StatusPopover({
  snapshot,
  busy,
  onReverify,
  onToggleStatic,
  onOpenRuntimeSpec,
}: Zone0StatusPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (evt: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(evt.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const primaryPrefix = snapshot.bundle.portfolio_summary.tri_repo_lock_parity.primary_bundle_sha256_prefix;
  const primarySha = snapshot.bundle.portfolio_summary.tri_repo_lock_parity.primary_bundle_sha256;
  const meta = getEngineStateMeta(snapshot.engineState, primaryPrefix);
  const StateIcon =
    snapshot.engineState === "degraded_readonly_fallback"
      ? ShieldAlert
      : snapshot.engineState === "gh_pages_static"
        ? Cloud
        : snapshot.engineState === "local_sage_hub_dev"
          ? Laptop
          : ShieldCheck;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-outline-strong bg-container-low px-2.5 py-1 text-xs font-medium text-ink-primary hover:bg-container"
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <StateIcon className="h-3.5 w-3.5 shrink-0" />
        <span className="tabular-nums">{meta.pillLabel}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="运行引擎与验签状态舱"
          className="absolute right-0 top-full z-50 mt-2 w-[360px] max-w-[calc(100vw-24px)] rounded-lg border border-outline-strong bg-container p-4 text-ink-primary"
        >
          <div className="flex items-start justify-between gap-2 border-b border-outline pb-3">
            <div>
              <p className="font-display text-sm font-semibold">{meta.title}</p>
              <p className="mt-0.5 text-xs text-ink-secondary">{snapshot.endpointLabel}</p>
            </div>
            <Badge tone={meta.tone}>{snapshot.integrity.ok ? "验签 PASS" : "异常"}</Badge>
          </div>

          <dl className="divide-y divide-outline text-xs">
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-secondary">握手延迟 / 校验耗时</dt>
              <dd className="font-mono tabular-nums text-ink-primary">
                {snapshot.latencyMs !== null ? `${snapshot.latencyMs} ms` : "—"} / {snapshot.integrity.verifiedAtMs} ms
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-secondary">受控资产 / 领域锁</dt>
              <dd className="font-mono tabular-nums text-ink-primary">
                {snapshot.bundle.portfolio_summary.total_governed_items} 项 · {snapshot.integrity.domainLockResults.filter((r) => r.ok).length}/{snapshot.integrity.domainLockResults.length} 锁通过
              </dd>
            </div>
            <div className="py-2">
              <dt className="mb-1 text-ink-secondary">主域锁指纹 (`ad_performance_attribution`)</dt>
              <dd className="break-all rounded border border-outline bg-code px-2 py-1 font-mono text-xs tabular-nums text-ink-primary">
                {primarySha}
              </dd>
            </div>
            <div className="py-2">
              <dt className="mb-1 text-ink-secondary">工作台快照 SHA-256</dt>
              <dd className="break-all rounded border border-outline bg-code px-2 py-1 font-mono text-xs tabular-nums text-ink-primary">
                {snapshot.bundle.workbench_sha256}
              </dd>
            </div>
          </dl>

          <div className="mt-2 border-t border-outline pt-3">
            <p className="mb-2 text-xs font-medium text-ink-secondary">运行引擎切换</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onToggleStatic(false)}
                className={`rounded border px-2 py-1.5 text-xs font-medium ${
                  !snapshot.userPinnedStatic && snapshot.engineState !== "gh_pages_static"
                    ? "border-outline-strong bg-container-low text-ink-primary"
                    : "border-outline bg-container text-ink-secondary hover:bg-container-low"
                }`}
              >
                连接后端 API
              </button>
              <button
                type="button"
                onClick={() => onToggleStatic(true)}
                className={`rounded border px-2 py-1.5 text-xs font-medium ${
                  snapshot.userPinnedStatic || snapshot.engineState === "gh_pages_static"
                    ? "border-outline-strong bg-container-low text-ink-primary"
                    : "border-outline bg-container text-ink-secondary hover:bg-container-low"
                }`}
              >
                静态同构沙箱
              </button>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-outline pt-3">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenRuntimeSpec();
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-ink-secondary underline hover:text-ink-primary"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              打开四态真值对照
            </button>
            <SolidButton variant="primary" disabled={busy} onClick={onReverify}>
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              立即重新验签
            </SolidButton>
          </div>
        </div>
      )}
    </div>
  );
}
