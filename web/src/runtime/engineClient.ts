/**
 * 4-State Dual-Engine Runtime Client (`web/src/runtime/engineClient.ts`, Artboard 11).
 *
 * States:
 *   A. `tencent_cloud_live`         — Live `/api/v1/*` backend in `tencent_cloud_sandbox` mode
 *   B. `gh_pages_static`            — Static Pages mode (or user-pinned isomorphic sandbox), zero `/api/v1/*` calls
 *   C. `local_sage_hub_dev`         — Live `/api/v1/*` backend with `sage_hub_connected: true`
 *   D. `degraded_readonly_fallback` — Empty != Unreachable resilience fallback keeping 173 items intact
 */
import {
  verifyWorkbenchBundleIntegrity,
  type BundleIntegrityReport,
} from "../kernel/canonicalHash";
import {
  runIsomorphicMutationSuite,
  runIsomorphicTamperVerify,
} from "../kernel/isomorphicChecker";
import {
  runIsomorphicScaffoldPreview,
  runIsomorphicShadowReplay,
} from "../kernel/isomorphicSimulator";
import type {
  HealthzResponse,
  LayeredBlastRadius,
  MutateVerifyResponse,
  ProjectionName,
  ProjectionReport,
  RuntimeEngineState,
  ScaffoldPreviewInput,
  ScaffoldPreviewResponse,
  ShadowReplayResponse,
  WorkbenchBundle,
} from "../types/workbench";

export interface RuntimeSnapshot {
  engineState: RuntimeEngineState;
  bundle: WorkbenchBundle;
  rawBundleText: string;
  integrity: BundleIntegrityReport;
  healthz: HealthzResponse | null;
  endpointLabel: string;
  latencyMs: number | null;
  visitorWriteProtected: boolean;
  degradedReason: string | null;
  simulatedOutage: boolean;
  userPinnedStatic: boolean;
  lastVerifiedIso: string;
}

export interface EngineClientOptions {
  deployTarget?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  forceStatic?: boolean;
}

const DEFAULT_TIMEOUT_MS = 4500;

function joinBase(baseUrl: string, relPath: string): string {
  const b = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const r = relPath.startsWith("/") ? relPath.slice(1) : relPath;
  return `${b}${r}`;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export class EngineClient {
  private readonly deployTarget: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private userPinnedStatic: boolean;
  private simulatedOutage = false;
  private snapshot: RuntimeSnapshot | null = null;

  constructor(opts: EngineClientOptions = {}) {
    this.deployTarget = opts.deployTarget ?? import.meta.env.VITE_DEPLOY_TARGET ?? "local";
    this.baseUrl = opts.baseUrl ?? import.meta.env.BASE_URL ?? "/";
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.userPinnedStatic = Boolean(opts.forceStatic);
  }

  getSnapshot(): RuntimeSnapshot | null {
    return this.snapshot;
  }

  private isStaticTarget(): boolean {
    return this.deployTarget === "gh_pages" || this.userPinnedStatic;
  }

  async bootstrap(): Promise<RuntimeSnapshot> {
    // 1. Always load and Web Crypto verify the controlled snapshot bundle (never empty/zero on API outage).
    const bundleUrl = joinBase(this.baseUrl, "data/workbench-bundle.json");
    const t0Bundle = performance.now();
    const bundleResp = await fetchWithTimeout(this.fetchImpl, bundleUrl, undefined, this.timeoutMs * 2);
    if (!bundleResp.ok) {
      throw new Error(`Failed to load workbench bundle (${bundleResp.status}) from ${bundleUrl}`);
    }
    const rawBundleText = await bundleResp.text();
    const bundle = JSON.parse(rawBundleText) as WorkbenchBundle;
    const integrity = await verifyWorkbenchBundleIntegrity(rawBundleText);
    const bundleLatency = Math.round((performance.now() - t0Bundle) * 100) / 100;

    return this.resolveRuntimeState(bundle, rawBundleText, integrity, bundleLatency);
  }

  private async resolveRuntimeState(
    bundle: WorkbenchBundle,
    rawBundleText: string,
    integrity: BundleIntegrityReport,
    bundleLatencyMs: number,
  ): Promise<RuntimeSnapshot> {
    const nowIso = new Date().toISOString();

    if (this.simulatedOutage) {
      this.snapshot = {
        engineState: "degraded_readonly_fallback",
        bundle,
        rawBundleText,
        integrity,
        healthz: null,
        endpointLabel: "本地快照只读保底 (演练 503)",
        latencyMs: bundleLatencyMs,
        visitorWriteProtected: true,
        degradedReason: "模拟后端 HTTP 503 断连演练：已无缝切换至 Web Crypto 已验签快照 + 浏览器同构微内核，173 项资产保持完整。",
        simulatedOutage: true,
        userPinnedStatic: this.userPinnedStatic,
        lastVerifiedIso: nowIso,
      };
      return this.snapshot;
    }

    if (this.isStaticTarget()) {
      this.snapshot = {
        engineState: "gh_pages_static",
        bundle,
        rawBundleText,
        integrity,
        healthz: null,
        endpointLabel: this.userPinnedStatic
          ? "浏览器同构沙箱 (手动切换)"
          : "GitHub Pages 静态包 (data/workbench-bundle.json)",
        latencyMs: bundleLatencyMs,
        visitorWriteProtected: true,
        degradedReason: null,
        simulatedOutage: false,
        userPinnedStatic: this.userPinnedStatic,
        lastVerifiedIso: nowIso,
      };
      return this.snapshot;
    }

    // Attempt live backend `/api/v1/healthz` handshake
    const t0 = performance.now();
    try {
      const resp = await fetchWithTimeout(this.fetchImpl, "/api/v1/healthz", undefined, this.timeoutMs);
      const latency = Math.round((performance.now() - t0) * 100) / 100;
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} from /api/v1/healthz`);
      }
      const health = (await resp.json()) as HealthzResponse;
      const engineState: RuntimeEngineState =
        health.runtime_mode === "local_sage_hub_dev" ? "local_sage_hub_dev" : "tencent_cloud_live";
      this.snapshot = {
        engineState,
        bundle,
        rawBundleText,
        integrity,
        healthz: health,
        endpointLabel:
          engineState === "local_sage_hub_dev"
            ? "/api/v1/* (本地三仓联动研发)"
            : "/api/v1/* (腾讯云纯标准库沙箱)",
        latencyMs: latency,
        visitorWriteProtected: Boolean(health.visitor_write_protected),
        degradedReason: null,
        simulatedOutage: false,
        userPinnedStatic: false,
        lastVerifiedIso: nowIso,
      };
      return this.snapshot;
    } catch (err) {
      const latency = Math.round((performance.now() - t0) * 100) / 100;
      const reason = err instanceof Error ? err.message : String(err);
      this.snapshot = {
        engineState: "degraded_readonly_fallback",
        bundle,
        rawBundleText,
        integrity,
        healthz: null,
        endpointLabel: "本地快照只读保底 (API 不可达)",
        latencyMs: latency,
        visitorWriteProtected: true,
        degradedReason: `后端健康检查失败（${reason}），已自动降级为已验签快照 + 浏览器同构微内核，数据绝不归零。`,
        simulatedOutage: false,
        userPinnedStatic: false,
        lastVerifiedIso: nowIso,
      };
      return this.snapshot;
    }
  }

  async reverify(): Promise<RuntimeSnapshot> {
    if (!this.snapshot) return this.bootstrap();
    const integrity = await verifyWorkbenchBundleIntegrity(this.snapshot.rawBundleText);
    return this.resolveRuntimeState(
      this.snapshot.bundle,
      this.snapshot.rawBundleText,
      integrity,
      this.snapshot.latencyMs ?? 0,
    );
  }

  async setStaticSandbox(pinned: boolean): Promise<RuntimeSnapshot> {
    this.userPinnedStatic = pinned;
    this.simulatedOutage = false;
    return this.reverify();
  }

  async setSimulatedOutage(enabled: boolean): Promise<RuntimeSnapshot> {
    this.simulatedOutage = enabled;
    return this.reverify();
  }

  async retryConnection(): Promise<RuntimeSnapshot> {
    this.simulatedOutage = false;
    this.userPinnedStatic = false;
    return this.reverify();
  }

  private degradeFromApiError(err: unknown): void {
    if (!this.snapshot) return;
    const reason = err instanceof Error ? err.message : String(err);
    this.snapshot = {
      ...this.snapshot,
      engineState: "degraded_readonly_fallback",
      healthz: null,
      visitorWriteProtected: true,
      endpointLabel: "本地快照只读保底 (运行时降级)",
      degradedReason: `实时 API 调用失败（${reason}），已保持已验签快照并切换至同构微内核响应。`,
      lastVerifiedIso: new Date().toISOString(),
    };
  }

  private shouldUseBackend(): boolean {
    return (
      !this.isStaticTarget() &&
      !this.simulatedOutage &&
      this.snapshot !== null &&
      (this.snapshot.engineState === "tencent_cloud_live" ||
        this.snapshot.engineState === "local_sage_hub_dev")
    );
  }

  async fetchBlastRadius(domainId: string, itemId: string): Promise<LayeredBlastRadius> {
    if (!this.snapshot) throw new Error("EngineClient not bootstrapped");
    if (this.shouldUseBackend()) {
      try {
        const url = `/api/v1/blast-radius?domain=${encodeURIComponent(domainId)}&item=${encodeURIComponent(itemId)}`;
        const resp = await fetchWithTimeout(this.fetchImpl, url, undefined, this.timeoutMs);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} from blast-radius`);
        return (await resp.json()) as LayeredBlastRadius;
      } catch (err) {
        this.degradeFromApiError(err);
      }
    }
    const dom = this.snapshot.bundle.domains.find((d) => d.domain_id === domainId);
    const hit = dom?.blast_radius_index[itemId];
    if (!hit) throw new Error(`Item ${itemId} not found in ${domainId}`);
    return hit;
  }

  async fetchLossReport(domainId: string, projection: ProjectionName): Promise<ProjectionReport> {
    if (!this.snapshot) throw new Error("EngineClient not bootstrapped");
    if (this.shouldUseBackend()) {
      try {
        const url = `/api/v1/loss-report?domain=${encodeURIComponent(domainId)}&projection=${encodeURIComponent(projection)}`;
        const resp = await fetchWithTimeout(this.fetchImpl, url, undefined, this.timeoutMs);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} from loss-report`);
        return (await resp.json()) as ProjectionReport;
      } catch (err) {
        this.degradeFromApiError(err);
      }
    }
    const dom = this.snapshot.bundle.domains.find((d) => d.domain_id === domainId);
    const hit = dom?.projections[projection];
    if (!hit) throw new Error(`Projection ${projection} not found in ${domainId}`);
    return hit;
  }

  async runMutateVerify(params: {
    domain_id: string;
    operator?: string;
    tamper_target?: "lock_json" | "domain_yaml";
    content?: string;
  }): Promise<MutateVerifyResponse> {
    if (!this.snapshot) throw new Error("EngineClient not bootstrapped");
    if (this.shouldUseBackend()) {
      try {
        const resp = await fetchWithTimeout(
          this.fetchImpl,
          "/api/v1/mutate-verify",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(params),
          },
          this.timeoutMs * 4,
        );
        if (!resp.ok) throw new Error(`HTTP ${resp.status} from mutate-verify`);
        return (await resp.json()) as MutateVerifyResponse;
      } catch (err) {
        this.degradeFromApiError(err);
      }
    }
    const dom = this.snapshot.bundle.domains.find((d) => d.domain_id === params.domain_id);
    if (!dom) throw new Error(`Domain ${params.domain_id} not found`);
    if (params.tamper_target && typeof params.content === "string") {
      return runIsomorphicTamperVerify(dom, params.tamper_target, params.content);
    }
    return runIsomorphicMutationSuite(dom, this.snapshot.rawBundleText, params.operator ?? "ALL");
  }

  async runShadowReplay(params: {
    case: "case_c_unknown_sku" | "case_a_feishu_hold_isolation" | "case_b_tcpl_dual_formula";
    sku_code?: string;
    surface?: string;
  }): Promise<ShadowReplayResponse> {
    if (!this.snapshot) throw new Error("EngineClient not bootstrapped");
    if (this.shouldUseBackend()) {
      try {
        const resp = await fetchWithTimeout(
          this.fetchImpl,
          "/api/v1/shadow-replay",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(params),
          },
          this.timeoutMs * 2,
        );
        if (!resp.ok) throw new Error(`HTTP ${resp.status} from shadow-replay`);
        return (await resp.json()) as ShadowReplayResponse;
      } catch (err) {
        this.degradeFromApiError(err);
      }
    }
    return runIsomorphicShadowReplay(this.snapshot.bundle, params);
  }

  async previewScaffold(input: ScaffoldPreviewInput): Promise<ScaffoldPreviewResponse> {
    if (!this.snapshot) throw new Error("EngineClient not bootstrapped");
    if (this.shouldUseBackend()) {
      try {
        const resp = await fetchWithTimeout(
          this.fetchImpl,
          "/api/v1/scaffold-preview",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          },
          this.timeoutMs * 3,
        );
        if (!resp.ok) throw new Error(`HTTP ${resp.status} from scaffold-preview`);
        return (await resp.json()) as ScaffoldPreviewResponse;
      } catch (err) {
        this.degradeFromApiError(err);
      }
    }
    return runIsomorphicScaffoldPreview(this.snapshot.bundle, input);
  }
}
