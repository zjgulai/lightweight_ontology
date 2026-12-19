/**
 * Cross-language zero-drift Canonical JSON SHA-256 verifier (Web Crypto API).
 *
 * Solves Python `json.dumps(4.0) -> "4.0"` vs JS `JSON.stringify(4) -> "4"` drift by parsing
 * raw JSON text into an AST that preserves exact original numeric lexemes, sorts object keys
 * strictly by Unicode code points, uses compact `,`/`:` separators, and preserves UTF-8 chars
 * identically to Python `ensure_ascii=False`.
 */

export type JsonAstNode =
  | { kind: "null" }
  | { kind: "boolean"; value: boolean }
  | { kind: "number"; raw: string }
  | { kind: "string"; value: string }
  | { kind: "array"; items: JsonAstNode[] }
  | { kind: "object"; entries: Array<[string, JsonAstNode]> };

class JsonAstParser {
  private readonly src: string;
  private pos = 0;

  constructor(src: string) {
    this.src = src;
  }

  parse(): JsonAstNode {
    this.skipWs();
    const node = this.parseValue();
    this.skipWs();
    if (this.pos !== this.src.length) {
      throw new SyntaxError(`Unexpected trailing token at offset ${this.pos}`);
    }
    return node;
  }

  private skipWs(): void {
    while (this.pos < this.src.length) {
      const ch = this.src.charCodeAt(this.pos);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) {
        this.pos += 1;
      } else {
        break;
      }
    }
  }

  private parseValue(): JsonAstNode {
    if (this.pos >= this.src.length) {
      throw new SyntaxError("Unexpected end of JSON input");
    }
    const ch = this.src[this.pos];
    if (ch === "{") return this.parseObject();
    if (ch === "[") return this.parseArray();
    if (ch === '"') return { kind: "string", value: this.parseString() };
    if (ch === "t") return this.parseLiteral("true", { kind: "boolean", value: true });
    if (ch === "f") return this.parseLiteral("false", { kind: "boolean", value: false });
    if (ch === "n") return this.parseLiteral("null", { kind: "null" });
    if (ch === "-" || (ch >= "0" && ch <= "9")) return this.parseNumber();
    throw new SyntaxError(`Unexpected character ${JSON.stringify(ch)} at offset ${this.pos}`);
  }

  private parseLiteral(lit: string, node: JsonAstNode): JsonAstNode {
    if (this.src.slice(this.pos, this.pos + lit.length) !== lit) {
      throw new SyntaxError(`Expected ${lit} at offset ${this.pos}`);
    }
    this.pos += lit.length;
    return node;
  }

  private parseString(): string {
    const start = this.pos;
    this.pos += 1; // opening quote
    while (this.pos < this.src.length) {
      const ch = this.src.charCodeAt(this.pos);
      if (ch === 0x5c) {
        this.pos += 2;
        continue;
      }
      if (ch === 0x22) {
        this.pos += 1;
        return JSON.parse(this.src.slice(start, this.pos)) as string;
      }
      this.pos += 1;
    }
    throw new SyntaxError(`Unterminated string starting at offset ${start}`);
  }

  private parseNumber(): JsonAstNode {
    const start = this.pos;
    if (this.src[this.pos] === "-") this.pos += 1;
    if (this.pos >= this.src.length) throw new SyntaxError(`Invalid number at offset ${start}`);
    if (this.src[this.pos] === "0") {
      this.pos += 1;
    } else if (this.src[this.pos] >= "1" && this.src[this.pos] <= "9") {
      while (this.pos < this.src.length && this.src[this.pos] >= "0" && this.src[this.pos] <= "9") {
        this.pos += 1;
      }
    } else {
      throw new SyntaxError(`Invalid number at offset ${start}`);
    }
    if (this.src[this.pos] === ".") {
      this.pos += 1;
      const fracStart = this.pos;
      while (this.pos < this.src.length && this.src[this.pos] >= "0" && this.src[this.pos] <= "9") {
        this.pos += 1;
      }
      if (this.pos === fracStart) throw new SyntaxError(`Invalid fractional number at offset ${start}`);
    }
    if (this.src[this.pos] === "e" || this.src[this.pos] === "E") {
      this.pos += 1;
      if (this.src[this.pos] === "+" || this.src[this.pos] === "-") this.pos += 1;
      const expStart = this.pos;
      while (this.pos < this.src.length && this.src[this.pos] >= "0" && this.src[this.pos] <= "9") {
        this.pos += 1;
      }
      if (this.pos === expStart) throw new SyntaxError(`Invalid exponent at offset ${start}`);
    }
    return { kind: "number", raw: this.src.slice(start, this.pos) };
  }

  private parseArray(): JsonAstNode {
    this.pos += 1; // '['
    const items: JsonAstNode[] = [];
    this.skipWs();
    if (this.src[this.pos] === "]") {
      this.pos += 1;
      return { kind: "array", items };
    }
    while (true) {
      this.skipWs();
      items.push(this.parseValue());
      this.skipWs();
      const sep = this.src[this.pos];
      if (sep === ",") {
        this.pos += 1;
        continue;
      }
      if (sep === "]") {
        this.pos += 1;
        return { kind: "array", items };
      }
      throw new SyntaxError(`Expected ',' or ']' at offset ${this.pos}`);
    }
  }

  private parseObject(): JsonAstNode {
    this.pos += 1; // '{'
    const entries: Array<[string, JsonAstNode]> = [];
    this.skipWs();
    if (this.src[this.pos] === "}") {
      this.pos += 1;
      return { kind: "object", entries };
    }
    while (true) {
      this.skipWs();
      if (this.src[this.pos] !== '"') {
        throw new SyntaxError(`Expected object key string at offset ${this.pos}`);
      }
      const key = this.parseString();
      this.skipWs();
      if (this.src[this.pos] !== ":") {
        throw new SyntaxError(`Expected ':' at offset ${this.pos}`);
      }
      this.pos += 1;
      this.skipWs();
      const val = this.parseValue();
      entries.push([key, val]);
      this.skipWs();
      const sep = this.src[this.pos];
      if (sep === ",") {
        this.pos += 1;
        continue;
      }
      if (sep === "}") {
        this.pos += 1;
        return { kind: "object", entries };
      }
      throw new SyntaxError(`Expected ',' or '}' at offset ${this.pos}`);
    }
  }
}

export function compareUnicodeCodePoints(a: string, b: string): number {
  let ia = 0;
  let ib = 0;
  while (ia < a.length && ib < b.length) {
    const ca = a.codePointAt(ia)!;
    const cb = b.codePointAt(ib)!;
    if (ca !== cb) return ca < cb ? -1 : 1;
    ia += ca > 0xffff ? 2 : 1;
    ib += cb > 0xffff ? 2 : 1;
  }
  if (ia < a.length) return 1;
  if (ib < b.length) return -1;
  return 0;
}

export function parseJsonAst(rawJsonText: string): JsonAstNode {
  return new JsonAstParser(rawJsonText).parse();
}

export function serializeCanonicalAst(node: JsonAstNode, excludeTopKey?: string): string {
  switch (node.kind) {
    case "null":
      return "null";
    case "boolean":
      return node.value ? "true" : "false";
    case "number":
      return node.raw;
    case "string":
      return JSON.stringify(node.value);
    case "array":
      return `[${node.items.map((elt) => serializeCanonicalAst(elt)).join(",")}]`;
    case "object": {
      const filtered = excludeTopKey
        ? node.entries.filter(([k]) => k !== excludeTopKey)
        : node.entries.slice();
      filtered.sort(([ka], [kb]) => compareUnicodeCodePoints(ka, kb));
      return `{${filtered.map(([k, v]) => `${JSON.stringify(k)}:${serializeCanonicalAst(v)}`).join(",")}}`;
    }
  }
}

export function astGetObjectField(node: JsonAstNode | undefined, key: string): JsonAstNode | undefined {
  if (!node || node.kind !== "object") return undefined;
  const found = node.entries.find(([k]) => k === key);
  return found ? found[1] : undefined;
}

export async function sha256Hex(canonicalText: string): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalText);
  const digestBuffer = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const view = new Uint8Array(digestBuffer);
  let hex = "";
  for (let i = 0; i < view.length; i += 1) {
    hex += view[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export interface LockVerificationResult {
  ok: boolean;
  domainId: string | null;
  declaredSha256: string | null;
  recomputedSha256: string | null;
  itemMismatches: Array<{ itemId: string; declared: string | null; actual: string }>;
  errorCode: string | null;
  message: string;
}

export async function verifyDomainLockAst(lockNode: JsonAstNode): Promise<LockVerificationResult> {
  if (lockNode.kind !== "object") {
    return {
      ok: false,
      domainId: null,
      declaredSha256: null,
      recomputedSha256: null,
      itemMismatches: [],
      errorCode: "LOCKFILE_CORRUPT",
      message: "ontology.lock.json root must be a JSON object",
    };
  }
  const domNode = astGetObjectField(lockNode, "domain_id");
  const domainId = domNode?.kind === "string" ? domNode.value : null;
  const declNode = astGetObjectField(lockNode, "bundle_sha256");
  const declaredSha = declNode?.kind === "string" ? declNode.value : null;
  const recomputedSha = await sha256Hex(serializeCanonicalAst(lockNode, "bundle_sha256"));

  const itemMismatches: Array<{ itemId: string; declared: string | null; actual: string }> = [];
  const itemHashesNode = astGetObjectField(lockNode, "item_sha256");
  const itemHashMap = new Map<string, string>();
  if (itemHashesNode?.kind === "object") {
    for (const [k, v] of itemHashesNode.entries) {
      if (v.kind === "string") itemHashMap.set(k, v.value);
    }
  }

  const ecNode = astGetObjectField(lockNode, "entities_and_crosswalks");
  const sections: Array<JsonAstNode | undefined> = [
    astGetObjectField(ecNode, "entities"),
    astGetObjectField(ecNode, "crosswalks"),
    astGetObjectField(lockNode, "calibers"),
    astGetObjectField(lockNode, "policies"),
    astGetObjectField(lockNode, "action_gates"),
    astGetObjectField(lockNode, "forbidden_bypasses"),
  ];
  for (const sec of sections) {
    if (sec?.kind !== "object") continue;
    for (const [itemId, itemObj] of sec.entries) {
      const actualItem = await sha256Hex(serializeCanonicalAst(itemObj));
      const declaredItem = itemHashMap.get(itemId) ?? null;
      if (declaredItem !== actualItem) {
        itemMismatches.push({ itemId, declared: declaredItem, actual: actualItem });
      }
    }
  }

  if (!declaredSha || declaredSha !== recomputedSha) {
    return {
      ok: false,
      domainId,
      declaredSha256: declaredSha,
      recomputedSha256: recomputedSha,
      itemMismatches,
      errorCode: "LOCKFILE_TAMPERED",
      message: `bundle_sha256 mismatch: declared=${declaredSha ?? "missing"} recomputed=${recomputedSha}`,
    };
  }
  if (itemMismatches.length > 0) {
    return {
      ok: false,
      domainId,
      declaredSha256: declaredSha,
      recomputedSha256: recomputedSha,
      itemMismatches,
      errorCode: "LOCKFILE_ITEM_TAMPERED",
      message: `${itemMismatches.length} item_sha256 mismatch(es): ${itemMismatches[0].itemId}`,
    };
  }
  return {
    ok: true,
    domainId,
    declaredSha256: declaredSha,
    recomputedSha256: recomputedSha,
    itemMismatches: [],
    errorCode: null,
    message: "SHA-256 verified",
  };
}

export async function verifyDomainLockIntegrity(rawLockText: string): Promise<LockVerificationResult> {
  try {
    const ast = parseJsonAst(rawLockText);
    return await verifyDomainLockAst(ast);
  } catch (err) {
    return {
      ok: false,
      domainId: null,
      declaredSha256: null,
      recomputedSha256: null,
      itemMismatches: [],
      errorCode: "LOCKFILE_CORRUPT",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface BundleIntegrityReport {
  ok: boolean;
  declaredWorkbenchSha256: string | null;
  recomputedWorkbenchSha256: string | null;
  domainLockResults: LockVerificationResult[];
  verifiedAtMs: number;
  errorCode: string | null;
  message: string;
}

export async function verifyWorkbenchBundleIntegrity(rawBundleText: string): Promise<BundleIntegrityReport> {
  const t0 = performance.now();
  try {
    const root = parseJsonAst(rawBundleText);
    if (root.kind !== "object") {
      return {
        ok: false,
        declaredWorkbenchSha256: null,
        recomputedWorkbenchSha256: null,
        domainLockResults: [],
        verifiedAtMs: Math.round((performance.now() - t0) * 100) / 100,
        errorCode: "BUNDLE_CORRUPT",
        message: "workbench-bundle.json root must be an object",
      };
    }

    const declaredNode = astGetObjectField(root, "workbench_sha256");
    const declaredSha = declaredNode?.kind === "string" ? declaredNode.value : null;
    const recomputedSha = await sha256Hex(serializeCanonicalAst(root, "workbench_sha256"));

    const domainLockResults: LockVerificationResult[] = [];
    const domainsNode = astGetObjectField(root, "domains");
    if (domainsNode?.kind === "array") {
      for (const domNode of domainsNode.items) {
        const lockNode = astGetObjectField(domNode, "lock");
        if (lockNode) {
          domainLockResults.push(await verifyDomainLockAst(lockNode));
        }
      }
    }

    const bundleOk = Boolean(declaredSha) && declaredSha === recomputedSha;
    const locksOk = domainLockResults.length > 0 && domainLockResults.every((r) => r.ok);
    const ok = bundleOk && locksOk;
    const errorCode = !bundleOk
      ? "WORKBENCH_BUNDLE_TAMPERED"
      : !locksOk
        ? domainLockResults.find((r) => !r.ok)?.errorCode ?? "LOCKFILE_TAMPERED"
        : null;
    const message = ok
      ? `Verified workbench bundle & ${domainLockResults.length} domain locks via Web Crypto SHA-256`
      : !bundleOk
        ? `workbench_sha256 mismatch: declared=${declaredSha ?? "missing"} recomputed=${recomputedSha}`
        : `Domain lock verification failed: ${domainLockResults.find((r) => !r.ok)?.message ?? "unknown"}`;

    return {
      ok,
      declaredWorkbenchSha256: declaredSha,
      recomputedWorkbenchSha256: recomputedSha,
      domainLockResults,
      verifiedAtMs: Math.round((performance.now() - t0) * 100) / 100,
      errorCode,
      message,
    };
  } catch (err) {
    return {
      ok: false,
      declaredWorkbenchSha256: null,
      recomputedWorkbenchSha256: null,
      domainLockResults: [],
      verifiedAtMs: Math.round((performance.now() - t0) * 100) / 100,
      errorCode: "BUNDLE_CORRUPT",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export function extractRawDomainLockText(rawBundleText: string, domainId: string): string | null {
  const root = parseJsonAst(rawBundleText);
  const domainsNode = astGetObjectField(root, "domains");
  if (domainsNode?.kind !== "array") return null;
  for (const domNode of domainsNode.items) {
    const idNode = astGetObjectField(domNode, "domain_id");
    if (idNode?.kind === "string" && idNode.value === domainId) {
      const lockNode = astGetObjectField(domNode, "lock");
      if (!lockNode) return null;
      return prettyPrintAst(lockNode, 0);
    }
  }
  return null;
}

function prettyPrintAst(node: JsonAstNode, depth: number): string {
  const indent = "  ".repeat(depth);
  const inner = "  ".repeat(depth + 1);
  switch (node.kind) {
    case "null":
      return "null";
    case "boolean":
      return node.value ? "true" : "false";
    case "number":
      return node.raw;
    case "string":
      return JSON.stringify(node.value);
    case "array":
      if (node.items.length === 0) return "[]";
      return `[\n${node.items.map((x) => `${inner}${prettyPrintAst(x, depth + 1)}`).join(",\n")}\n${indent}]`;
    case "object": {
      if (node.entries.length === 0) return "{}";
      const sorted = node.entries.slice().sort(([ka], [kb]) => compareUnicodeCodePoints(ka, kb));
      return `{\n${sorted.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${prettyPrintAst(v, depth + 1)}`).join(",\n")}\n${indent}}`;
    }
  }
}
