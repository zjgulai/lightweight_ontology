import { Check, Copy, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { SearchIndexEntry, StudioNavTarget } from "../types/workbench";
import { copyToClipboard, resolveTabForKind } from "../utils/contractHelpers";
import { Badge } from "./ui/Badge";

type SearchCategory =
  | "all"
  | "conflicts"
  | "calibers"
  | "policies_gates"
  | "entities_bypasses"
  | "code_mcp";

const CATEGORIES: Array<{ id: SearchCategory; label: string }> = [
  { id: "all", label: "全部命中" },
  { id: "conflicts", label: "冲突台账 CONFLICTS" },
  { id: "calibers", label: "度量口径 Calibers" },
  { id: "policies_gates", label: "策略与门禁" },
  { id: "entities_bypasses", label: "实体映射与棘轮" },
  { id: "code_mcp", label: "代码探针与 MCP URI" },
];

interface CommandPaletteModalProps {
  open: boolean;
  initialQuery?: string;
  entries: SearchIndexEntry[];
  onClose: () => void;
  onSelectTarget: (target: StudioNavTarget) => void;
}

export function CommandPaletteModal({
  open,
  initialQuery = "",
  entries,
  onClose,
  onSelectTarget,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<SearchCategory>("all");
  const [focusIdx, setFocusIdx] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
    setFocusIdx(0);
  }, [open, initialQuery]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((entry) => {
        if (category === "conflicts" && entry.conflict_ids.length === 0) return false;
        if (category === "calibers" && entry.item_kind !== "caliber") return false;
        if (category === "policies_gates" && entry.item_kind !== "policy" && entry.item_kind !== "action_gate") {
          return false;
        }
        if (
          category === "entities_bypasses" &&
          entry.item_kind !== "entity" &&
          entry.item_kind !== "crosswalk" &&
          entry.item_kind !== "forbidden_bypass"
        ) {
          return false;
        }
        if (category === "code_mcp" && !entry.mcp_uri && entry.code_bindings.length === 0) return false;

        if (!q) return true;
        const hay = [
          entry.domain_id,
          entry.item_id,
          entry.title,
          entry.description,
          entry.mcp_uri ?? "",
          ...entry.conflict_ids,
          ...entry.code_bindings,
          ...entry.keywords,
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 30);
  }, [entries, query, category]);

  useEffect(() => {
    setFocusIdx(0);
  }, [query, category]);

  if (!open) return null;

  const activateEntry = (entry: SearchIndexEntry) => {
    onSelectTarget({
      route: "contracts",
      domainId: entry.domain_id,
      tab: resolveTabForKind(entry.item_kind),
      itemId: entry.item_id,
    });
    onClose();
  };

  const handleCopyEntry = (entry: SearchIndexEntry) => {
    const copyVal = entry.mcp_uri && query.includes("ontology://") ? entry.mcp_uri : entry.item_id;
    void copyToClipboard(copyVal).then((ok) => {
      if (!ok) return;
      setCopiedId(entry.doc_id);
      window.setTimeout(() => setCopiedId((cur) => (cur === entry.doc_id ? null : cur)), 1400);
    });
  };

  const handleKeyDown = (evt: React.KeyboardEvent<HTMLDivElement>) => {
    if (evt.key === "Escape") {
      evt.preventDefault();
      onClose();
      return;
    }
    if (evt.key === "ArrowDown") {
      evt.preventDefault();
      setFocusIdx((cur) => (matches.length === 0 ? 0 : (cur + 1) % matches.length));
      return;
    }
    if (evt.key === "ArrowUp") {
      evt.preventDefault();
      setFocusIdx((cur) => (matches.length === 0 ? 0 : (cur - 1 + matches.length) % matches.length));
      return;
    }
    if (evt.key === "Tab") {
      evt.preventDefault();
      const idx = CATEGORIES.findIndex((c) => c.id === category);
      const next = CATEGORIES[(idx + (evt.shiftKey ? -1 : 1) + CATEGORIES.length) % CATEGORIES.length];
      setCategory(next.id);
      return;
    }
    if (evt.key === "Enter" && matches[focusIdx]) {
      evt.preventDefault();
      activateEntry(matches[focusIdx]);
      return;
    }
    if ((evt.metaKey || evt.ctrlKey) && evt.key.toLowerCase() === "c" && matches[focusIdx] && !window.getSelection()?.toString()) {
      evt.preventDefault();
      handleCopyEntry(matches[focusIdx]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[rgba(17,24,39,0.38)] px-4 pt-16"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        role="dialog"
        aria-label="全局五元组语义检索"
        className="w-full max-w-[680px] overflow-hidden rounded-lg border border-outline-strong bg-container"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-outline px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-ink-secondary" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入 C24、SKU、prevent sids、1500.0 或 ontology:// 检索全部 173 项…"
            className="w-full bg-transparent text-sm text-ink-primary outline-none placeholder:text-ink-secondary"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭检索面板"
            className="rounded p-1 text-ink-secondary hover:bg-container-low"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline bg-container-low px-4 py-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`whitespace-nowrap rounded border px-2.5 py-1 text-xs ${
                category === cat.id
                  ? "border-outline-strong bg-container font-semibold text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-container"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <ul className="max-h-[380px] divide-y divide-outline overflow-y-auto">
          {matches.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-ink-secondary">未找到匹配条目</li>
          ) : (
            matches.map((entry, idx) => {
              const focused = idx === focusIdx;
              const copied = copiedId === entry.doc_id;
              return (
                <li
                  key={entry.doc_id}
                  className={`flex items-center justify-between gap-2 px-4 py-2.5 ${
                    focused ? "bg-container-low" : "hover:bg-container-low"
                  }`}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setFocusIdx(idx)}
                    onClick={() => activateEntry(entry)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-ink-primary">
                        {entry.item_id}
                      </span>
                      <span className="font-mono text-xs text-ink-secondary">{entry.domain_id}</span>
                      {entry.conflict_ids.map((cid) => (
                        <Badge key={cid} tone="danger">{cid}</Badge>
                      ))}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-secondary">{entry.title}</p>
                    {(entry.mcp_uri || entry.code_bindings.length > 0) && (
                      <p className="mt-0.5 truncate font-mono text-xs text-ink-secondary">
                        {entry.mcp_uri ?? ""}
                        {entry.code_bindings[0] ? ` · ${entry.code_bindings[0]}` : ""}
                      </p>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge tone="neutral">{entry.item_kind}</Badge>
                    <button
                      type="button"
                      onClick={() => handleCopyEntry(entry)}
                      title="复制 ID / URI (⌘C)"
                      className="rounded p-1 text-ink-secondary hover:bg-container hover:text-ink-primary"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-pass-fg" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-outline bg-container-low px-4 py-2 text-xs text-ink-secondary">
          <span className="tabular-nums">命中 {matches.length} 条（共 {entries.length} 项索引）</span>
          <span className="font-mono">↑↓ 移动 · Tab 切类 · Enter 跳转抽屉 · ⌘C 复制 · Esc 关闭</span>
        </div>
      </div>
    </div>
  );
}
