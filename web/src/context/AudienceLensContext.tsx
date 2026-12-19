import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AudienceLens } from "../types/workbench";

const STORAGE_KEY = "ontokit_audience_lens";

interface AudienceLensContextValue {
  lens: AudienceLens;
  isBusiness: boolean;
  setLens: (next: AudienceLens) => void;
  toggleLens: () => void;
}

const AudienceLensContext = createContext<AudienceLensContextValue>({
  lens: "business",
  isBusiness: true,
  setLens: () => undefined,
  toggleLens: () => undefined,
});

function parseLensParam(raw: string | null): AudienceLens | null {
  if (raw === "business" || raw === "architect") return raw;
  return null;
}

export function resolveInitialLens(explicit?: AudienceLens): AudienceLens {
  if (explicit) return explicit;
  if (typeof window === "undefined") return "business";

  const searchLens = parseLensParam(new URLSearchParams(window.location.search).get("lens"));
  if (searchLens) return searchLens;

  const hashParts = window.location.hash.split("?");
  if (hashParts.length > 1) {
    const hashLens = parseLensParam(new URLSearchParams(hashParts[1]).get("lens"));
    if (hashLens) return hashLens;
  }

  try {
    const stored = parseLensParam(window.localStorage.getItem(STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // Ignore storage errors in restricted environments.
  }

  return "business";
}

interface AudienceLensProviderProps {
  initialLens?: AudienceLens;
  children: ReactNode;
}

export function AudienceLensProvider({ initialLens, children }: AudienceLensProviderProps) {
  const [lens, setLensState] = useState<AudienceLens>(() => resolveInitialLens(initialLens));

  useEffect(() => {
    if (initialLens) {
      setLensState(initialLens);
    }
  }, [initialLens]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    document.documentElement.dataset.audienceLens = lens;
    try {
      window.localStorage.setItem(STORAGE_KEY, lens);
    } catch {
      // Ignore storage errors.
    }
  }, [lens]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHashChange = () => {
      const hashParts = window.location.hash.split("?");
      if (hashParts.length > 1) {
        const hashLens = parseLensParam(new URLSearchParams(hashParts[1]).get("lens"));
        if (hashLens) setLensState(hashLens);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const setLens = useCallback((next: AudienceLens) => {
    setLensState(next);
  }, []);

  const toggleLens = useCallback(() => {
    setLensState((prev) => (prev === "business" ? "architect" : "business"));
  }, []);

  const value = useMemo<AudienceLensContextValue>(
    () => ({
      lens,
      isBusiness: lens === "business",
      setLens,
      toggleLens,
    }),
    [lens, setLens, toggleLens],
  );

  return <AudienceLensContext.Provider value={value}>{children}</AudienceLensContext.Provider>;
}

export function useAudienceLens(): AudienceLensContextValue {
  return useContext(AudienceLensContext);
}
