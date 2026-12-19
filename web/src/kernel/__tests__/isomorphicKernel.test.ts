import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  extractRawDomainLockText,
  verifyDomainLockIntegrity,
  verifyWorkbenchBundleIntegrity,
} from "../canonicalHash";
import {
  runIsomorphicMutationSuite,
  runIsomorphicTamperVerify,
} from "../isomorphicChecker";
import {
  runIsomorphicScaffoldPreview,
  runIsomorphicShadowReplay,
} from "../isomorphicSimulator";
import { EngineClient } from "../../runtime/engineClient";
import type { WorkbenchBundle } from "../../types/workbench";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../../");
const BUNDLE_PATH = path.join(REPO_ROOT, "artifacts/workbench/workbench-bundle.json");
const CRAFT_SCRIPT = path.join(REPO_ROOT, "web/scripts/check-craft-gates.mjs");

const rawBundleText = fs.readFileSync(BUNDLE_PATH, "utf-8");
const bundle = JSON.parse(rawBundleText) as WorkbenchBundle;
const adDomain = bundle.domains.find((d) => d.domain_id === "ad_performance_attribution")!;

describe("Web Crypto Canonical JSON SHA-256 kernel", () => {
  it("verifies real workbench-bundle.json and all 4 domain locks byte-for-byte", async () => {
    const report = await verifyWorkbenchBundleIntegrity(rawBundleText);
    expect(report.ok, report.message).toBe(true);
    expect(report.declaredWorkbenchSha256).toBe(bundle.workbench_sha256);
    expect(report.recomputedWorkbenchSha256).toBe(bundle.workbench_sha256);
    expect(report.recomputedWorkbenchSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(bundle.soul_bridge?.d04_05_zero_leak_verified).toBe(true);
    expect(bundle.soul_bridge?.store_packs.packs).toHaveLength(4);
    expect(bundle.soul_bridge?.seller_cards.cards).toHaveLength(4);

    expect(report.domainLockResults).toHaveLength(4);
    for (const lockRes of report.domainLockResults) {
      expect(lockRes.ok, lockRes.message).toBe(true);
      expect(lockRes.itemMismatches).toEqual([]);
    }
    const primary = report.domainLockResults.find((r) => r.domainId === "ad_performance_attribution");
    expect(primary?.recomputedSha256?.startsWith("09456b34")).toBe(true);
  });

  it("catches single float tamper (4.0 -> 2.5) with LOCKFILE_TAMPERED", async () => {
    const rawLock = extractRawDomainLockText(rawBundleText, "ad_performance_attribution");
    expect(rawLock).not.toBeNull();
    expect(rawLock!).toContain('"value": 4.0');

    const tampered = rawLock!.replace('"value": 4.0', '"value": 2.5');
    const ver = await verifyDomainLockIntegrity(tampered);
    expect(ver.ok).toBe(false);
    expect(ver.errorCode).toBe("LOCKFILE_TAMPERED");
    expect(ver.declaredSha256).not.toBe(ver.recomputedSha256);

    const tamperResp = await runIsomorphicTamperVerify(adDomain, "lock_json", tampered);
    expect(tamperResp.caught).toBe(true);
    expect(tamperResp.exit_code).toBe(1);
    expect(tamperResp.error_codes).toContain("LOCKFILE_TAMPERED");
  });
});

describe("Isomorphic mutation, shadow replay, and scaffold engines", () => {
  it("catches all 6/6 built-in mutation operators (M1-M6)", async () => {
    const res = await runIsomorphicMutationSuite(adDomain, rawBundleText, "ALL");
    expect(res.ok).toBe(true);
    expect(res.caught).toBe(true);
    expect(res.caught_count).toBe(6);
    expect(res.total_count).toBe(6);
    for (const item of res.results ?? []) {
      expect(item.caught, `${item.operator_id} escaped`).toBe(true);
    }
  });

  it("replays Case A, Case B, and Case C with identical provenance semantics", () => {
    const caseA = runIsomorphicShadowReplay(bundle, {
      case: "case_a_feishu_hold_isolation",
      surface: "feishu_bot_kb_retriever",
    });
    expect(caseA.gate_verdict).toBe("FILTERED");
    expect(caseA.epistemic_verdict).toBe("entailed_under_supplied_policy");
    expect(caseA.scanned_total).toBe(115);
    expect(caseA.allowed_review).toBe(88);
    expect(caseA.filtered_hold_pending_signoff).toBe(27);

    const caseB = runIsomorphicShadowReplay(bundle, {
      case: "case_b_tcpl_dual_formula",
      sku_code: "M9",
    });
    expect(caseB.gate_verdict).toBe("FILTERED");
    expect(caseB.formula_a_economics_tcpl_usd).toBe(67.5);
    expect(caseB.formula_b_constitution_step1_tcpl_usd).toBe(103.5);
    expect(caseB.delta_pct).toBe(53.33);
    expect(caseB.conflict_id).toBe("CONFLICTS#C24");
    expect(caseB.enforced_single_truth_blocked).toBe(true);

    const caseCUnknown = runIsomorphicShadowReplay(bundle, {
      case: "case_c_unknown_sku",
      sku_code: "UNKNOWN_SKU_X99",
    });
    expect(caseCUnknown.gate_verdict).toBe("VIOLATION");
    expect(caseCUnknown.error_code).toBe("VIOLATION_UNKNOWN_SKU");
    expect(caseCUnknown.epistemic_verdict).toBe("entailed_from_facts");

    const caseCAlias = runIsomorphicShadowReplay(bundle, {
      case: "case_c_unknown_sku",
      sku_code: "Air 1",
    });
    expect(caseCAlias.normalized_sku).toBe("AIR_1");
    expect(caseCAlias.gate_verdict).toBe("ALLOWED");
    expect(caseCAlias.error_code).toBeNull();
  });

  it("enforces TODO-confirm lock and emits pure Python stdlib contracts.py", async () => {
    const blocked = await runIsomorphicScaffoldPreview(bundle, {
      domain_id: "demo_iso_locked",
      qualifier_profile: "ad_performance_attribution",
      requested_governance_state: "enforced",
    });
    expect(blocked.validation.ok).toBe(false);
    expect(blocked.validation.enforced_promotion_locked).toBe(true);
    expect(blocked.validation.errors.some((e) => e.code === "ILLEGAL_TODO_PROMOTION")).toBe(true);

    const ok = await runIsomorphicScaffoldPreview(bundle, {
      domain_id: "demo_iso_shadow",
      qualifier_profile: "compliance_sku_qualification",
      requested_governance_state: "shadow_audit",
    });
    expect(ok.validation.ok).toBe(true);
    expect(ok.validation.enforced_promotion_locked).toBe(true);
    expect(ok.contracts_py).toContain("def _canonical_sha256(");
    expect(ok.contracts_py).toContain('"entailed_under_supplied_policy"');
    expect(ok.contracts_py).toContain('"entailed_from_facts"');
    expect(ok.lock_json).toContain('"bundle_sha256"');
  });
});

describe("4-State EngineClient resilience & static craft gate checker", () => {
  it("falls back to degraded_readonly_fallback on HTTP 503 without losing 173 items", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("data/workbench-bundle.json")) {
        return new Response(rawBundleText, { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url === "/api/v1/healthz") {
        return new Response(JSON.stringify({ ok: false }), { status: 503 });
      }
      return new Response("unexpected", { status: 404 });
    };

    const client = new EngineClient({ deployTarget: "local", baseUrl: "/", fetchImpl: mockFetch });
    const snap = await client.bootstrap();
    expect(snap.engineState).toBe("degraded_readonly_fallback");
    expect(snap.bundle.portfolio_summary.total_governed_items).toBe(173);
    expect(snap.integrity.ok).toBe(true);
    expect(snap.visitorWriteProtected).toBe(true);
  });

  it("makes zero /api/v1/* calls in gh_pages static mode", async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      calledUrls.push(url);
      return new Response(rawBundleText, { status: 200, headers: { "Content-Type": "application/json" } });
    };

    const client = new EngineClient({
      deployTarget: "gh_pages",
      baseUrl: "/lightweight_ontology/",
      fetchImpl: mockFetch,
    });
    const snap = await client.bootstrap();
    expect(snap.engineState).toBe("gh_pages_static");
    expect(calledUrls.some((u) => u.includes("/api/v1/"))).toBe(false);
    expect(calledUrls[0]).toBe("/lightweight_ontology/data/workbench-bundle.json");
  });

  it("flags banned gradient, glass blur, and translucent button rules via check-craft-gates.mjs", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ontokit_craft_bad_"));
    try {
      // Compose forbidden tokens dynamically so this test file itself stays lint:craft clean.
      const badGrad = "linear" + "-gradient(90deg, #000, #fff)";
      const badBlur = "backdrop" + "-blur-md";
      const badOpac = "opac" + "ity-40";
      const badSub12 = "text-" + "[11px]";
      const sample = [
        `.x { background: ${badGrad}; }`,
        `<div className="${badBlur} ${badSub12}" />`,
        `<button className="${badOpac}">Go</button>`,
      ].join("\n");
      fs.writeFileSync(path.join(tmpDir, "BadSample.tsx"), sample, "utf-8");

      let failed = false;
      let stderrText = "";
      try {
        execFileSync(process.execPath, [CRAFT_SCRIPT, tmpDir], { stdio: "pipe" });
      } catch (err) {
        failed = true;
        const e = err as { status?: number; stderr?: Buffer };
        expect(e.status).toBe(1);
        stderrText = (e.stderr ?? Buffer.alloc(0)).toString("utf-8");
      }
      expect(failed).toBe(true);
      expect(stderrText).toContain("NO_CSS_GRADIENT");
      expect(stderrText).toContain("NO_BACKDROP_FILTER");
      expect(stderrText).toContain("NO_SUB_12PX_TW");
      expect(stderrText).toContain("NO_BUTTON_TRANSLUCENT_DISABLED");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
