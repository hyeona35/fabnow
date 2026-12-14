"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { getAllEntitySlugs } from "@/lib/data/fabnow";
import { useToast } from "@/context/OverlayContext";
import { triggerHaptic } from "@/lib/haptics";

const WATCHLIST_STORAGE_KEY = "fabnow:watchlist";
const WATCHLIST_EVENT = "fabnow:watchlist-change";
const VALID_SLUGS = new Set(getAllEntitySlugs());
const EMPTY_SLUGS: string[] = [];

let cachedRaw: string | null = null;
let cachedSnapshot: string[] = EMPTY_SLUGS;

function parseSlugs(raw: string | null): string[] {
  if (!raw) return EMPTY_SLUGS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_SLUGS;
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && VALID_SLUGS.has(item) && !seen.has(item)) {
        seen.add(item);
        valid.push(item);
      }
    }
    return valid;
  } catch {
    return EMPTY_SLUGS;
  }
}

function subscribeWatchlist(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === null || ev.key === WATCHLIST_STORAGE_KEY) {
      callback();
    }
  };
  const onLocal = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(WATCHLIST_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(WATCHLIST_EVENT, onLocal);
  };
}

function getWatchlistSnapshot(): string[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    cachedSnapshot = parseSlugs(raw);
    return cachedSnapshot;
  } catch {
    return EMPTY_SLUGS;
  }
}

function getWatchlistServerSnapshot(): string[] {
  return EMPTY_SLUGS;
}

function writeWatchlist(nextSlugs: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(nextSlugs);
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = nextSlugs;
    window.dispatchEvent(new Event(WATCHLIST_EVENT));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export interface WatchlistContextValue {
  watchlistSlugs: string[];
  isPinned: (slug: string) => boolean;
  togglePin: (slug: string, label?: string) => void;
  applyPreset: (slugs: string[], presetLabel: string) => void;
  clearWatchlist: () => void;
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

export function WatchlistProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { showToast } = useToast();
  const watchlistSlugs = useSyncExternalStore(
    subscribeWatchlist,
    getWatchlistSnapshot,
    getWatchlistServerSnapshot
  );

  const pinnedSet = useMemo(() => new Set(watchlistSlugs), [watchlistSlugs]);

  const isPinned = useCallback(
    (slug: string) => pinnedSet.has(slug),
    [pinnedSet]
  );

  const togglePin = useCallback(
    (slug: string, label?: string) => {
      if (!VALID_SLUGS.has(slug)) return;
      const current = getWatchlistSnapshot();
      const exists = current.includes(slug);
      const displayLabel = label ?? slug;

      if (exists) {
        const previous = current;
        const next = current.filter((item) => item !== slug);
        writeWatchlist(next);
        triggerHaptic("light");
        showToast({
          title: "워치리스트에서 해제됨",
          description: displayLabel,
          variant: "info",
          undoLabel: "실행 취소",
          onUndo: () => {
            writeWatchlist(previous);
          },
        });
      } else {
        const next = [slug, ...current];
        writeWatchlist(next);
        triggerHaptic("selection");
        showToast({
          title: "워치리스트에 핀 고정됨",
          description: `${displayLabel} · ⌘K 및 현황 상단에서 빠르게 확인할 수 있습니다.`,
          variant: "success",
        });
      }
    },
    [showToast]
  );

  const applyPreset = useCallback(
    (slugs: string[], presetLabel: string) => {
      const current = getWatchlistSnapshot();
      const merged = Array.from(
        new Set([...slugs.filter((s) => VALID_SLUGS.has(s)), ...current])
      );
      writeWatchlist(merged);
      triggerHaptic("medium");
      showToast({
        title: `${presetLabel} 핀 적용 완료`,
        description: `총 ${merged.length}개 엔티티가 워치리스트에 등록되었습니다.`,
        variant: "success",
      });
    },
    [showToast]
  );

  const clearWatchlist = useCallback(() => {
    const previous = getWatchlistSnapshot();
    if (previous.length === 0) return;
    writeWatchlist([]);
    triggerHaptic("medium");
    showToast({
      title: "워치리스트를 비웠습니다",
      description: `${previous.length}개 핀 항목이 해제되었습니다.`,
      variant: "info",
      undoLabel: "복원",
      onUndo: () => {
        writeWatchlist(previous);
      },
    });
  }, [showToast]);

  const value = useMemo<WatchlistContextValue>(
    () => ({
      watchlistSlugs,
      isPinned,
      togglePin,
      applyPreset,
      clearWatchlist,
    }),
    [watchlistSlugs, isPinned, togglePin, applyPreset, clearWatchlist]
  );

  return (
    <WatchlistContext.Provider value={value}>
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext);
  if (!ctx) {
    throw new Error("useWatchlist must be used within WatchlistProvider");
  }
  return ctx;
}
