#!/usr/bin/env node
/**
 * Static Craft Gate Checker (`npm run lint:craft`).
 * Recursively scans web/src (or an optional CLI directory override) for banned styles:
 *   - CSS gradients & Tailwind gradient utilities
 *   - Glassmorphism backdrop filters & heavy/neon shadows
 *   - Translucent disabled buttons (`disabled:opacity-` or `opacity-40`/`opacity-50` on `<button`)
 *   - Inverted dark-mode bright white borders (`dark:border-white`, `border-white/`)
 *   - Sub-12px micro typography (`text-[10px]`, `text-[11px]`, `font-size: 10px`, `font-size: 11px`)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SCAN_DIR = path.resolve(__dirname, "../src");
const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SCAN_DIR;
const ALLOWED_EXTS = new Set([".ts", ".tsx", ".css"]);

const LINE_RULES = [
  { id: "NO_CSS_GRADIENT", pattern: /\b(?:linear-gradient|radial-gradient|conic-gradient)\s*\(/i, hint: "CSS gradients are forbidden" },
  { id: "NO_TW_GRADIENT", pattern: /\bbg-gradient-to-[a-z]+\b/, hint: "Tailwind gradient utilities are forbidden" },
  { id: "NO_BACKDROP_FILTER", pattern: /\b(?:backdrop-blur|backdrop-filter)\b/, hint: "Glassmorphism / backdrop-filter is forbidden" },
  { id: "NO_HEAVY_SHADOW", pattern: /\b(?:shadow-xl|shadow-2xl|drop-shadow-)/, hint: "Heavy or drop shadows are forbidden" },
  { id: "NO_DISABLED_OPACITY", pattern: /\bdisabled:opacity-\d+/, hint: "Use solid --disabled-bg / --disabled-fg instead of disabled:opacity-*" },
  { id: "NO_INVERTED_WHITE_BORDER", pattern: /\b(?:dark:border-white|border-white\/)/, hint: "Dark mode must use low-luminance slate borders (--border-outline)" },
  { id: "NO_SUB_12PX_TW", pattern: /\btext-\[(?:[0-9]|1[01])px\]/, hint: "Minimum allowed font size is 12px" },
  { id: "NO_SUB_12PX_CSS", pattern: /font-size\s*:\s*(?:[0-9]|1[01])px\b/i, hint: "Minimum allowed CSS font-size is 12px" },
];

function collectFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".vite") continue;
      collectFiles(full, acc);
    } else if (ALLOWED_EXTS.has(path.extname(entry.name))) {
      acc.push(full);
    }
  }
  return acc;
}

function scanButtonOpacityViolations(text, fileLabel, violations) {
  const btnOpenRe = /<button\b[\s\S]*?>/g;
  let match;
  while ((match = btnOpenRe.exec(text)) !== null) {
    const snippet = match[0];
    if (/\bopacity-(?:40|50)\b/.test(snippet)) {
      const lineNo = text.slice(0, match.index).split(/\r?\n/).length;
      violations.push({
        file: fileLabel,
        line: lineNo,
        rule: "NO_BUTTON_TRANSLUCENT_DISABLED",
        hint: "Do not use opacity-40/opacity-50 on <button>; use solid --disabled-bg/--disabled-fg",
      });
    }
  }
}

const files = collectFiles(targetDir);
const violations = [];

for (const file of files) {
  const rel = path.relative(process.cwd(), file) || path.basename(file);
  const content = fs.readFileSync(file, "utf-8");
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of LINE_RULES) {
      if (rule.pattern.test(line)) {
        violations.push({
          file: rel,
          line: i + 1,
          rule: rule.id,
          hint: rule.hint,
        });
      }
    }
  }
  scanButtonOpacityViolations(content, rel, violations);
}

if (violations.length > 0) {
  console.error(`CRAFT_GATES: FAIL (${violations.length} violation(s) across ${files.length} files)`);
  for (const v of violations) {
    console.error(`  [${v.rule}] ${v.file}:${v.line} — ${v.hint}`);
  }
  process.exit(1);
}

console.log(`CRAFT_GATES: PASS (0 violations across ${files.length} files)`);
