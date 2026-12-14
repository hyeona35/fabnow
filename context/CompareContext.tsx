"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { getEntityBySlug } from "@/lib/data/fabnow";
import { useToast } from "@/context/OverlayContext";
import { triggerHaptic } from "@/lib/haptics";

export type ComparableEntityKind = "fab" | "customer";

export const MAX_COMPARE_ITEMS = 3;

export interface ComparePreset {
  id: string;
  label: string;
  kind: ComparableEntityKind;
  slugs: string[];
}

export const COMPARE_PRESETS: ComparePreset[] = [
  {
    id: "preset-foundry-leaders",
    label: "선단 파운드리 3사",
    kind: "fab",
    slugs: ["tsmc-n2-ramp", "samsung-sf4x-sf2", "intel-18a-foveros"],
  },
  {
    id: "preset-hbm4-race",
    label: "HBM4 3사 비교",
    kind: "fab",
    slugs: ["sk-hynix-hbm4", "samsung-hbm3e-hbm4", "micron-hbm3e-hbm4"],
  },
  {
    id: "preset-frontier-labs",
    label: "프론티어 랩 Top 3",
    kind: "customer",
    slugs: ["openai", "anthropic", "xai"],
  },
  {
    id: "preset-neoclouds",
    label: "네오클라우드 Top 3",
    kind: "customer",
    slugs: ["coreweave", "nebius", "lambda"],
  },
];

export interface CompareContextValue {
  compareSlugs: string[];
  compareKind: ComparableEntityKind | null;
  isInCompare: (slug: string) => boolean;
  toggleCompare: (slug: string) => void;
  removeCompare: (slug: string) => void;
  applyComparePreset: (preset: ComparePreset) => void;
  clearCompare: () => void;
}

const CompareContext = createContext<CompareContextValue | null>(null);

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [compareKind, setCompareKind] = useState<ComparableEntityKind | null>(
    null
  );

  const compareSet = useMemo(() => new Set(compareSlugs), [compareSlugs]);

  const isInCompare = useCallback(
    (slug: string) => compareSet.has(slug),
    [compareSet]
  );

  const toggleCompare = useCallback(
    (slug: string) => {
      const entity = getEntityBySlug(slug);
      if (!entity || (entity.kind !== "fab" && entity.kind !== "customer")) {
        return;
      }

      if (compareSlugs.includes(slug)) {
        const next = compareSlugs.filter((s) => s !== slug);
        setCompareSlugs(next);
        if (next.length === 0) setCompareKind(null);
        triggerHaptic("light");
        return;
      }

      // Switching entity category resets the comparison queue seamlessly
      if (compareKind !== null && compareKind !== entity.kind) {
        setCompareKind(entity.kind);
        setCompareSlugs([slug]);
        triggerHaptic("selection");
        showToast({
          title: "비교 카테고리 전환됨",
          description: `${
            entity.kind === "fab" ? "팹·메모리 출하" : "AI 수요처"
          } 비교 목록으로 전환하고 ${entity.title} 항목을 담았습니다.`,
          variant: "info",
        });
        return;
      }

      if (compareSlugs.length >= MAX_COMPARE_ITEMS) {
        triggerHaptic("error");
        showToast({
          title: `최대 ${MAX_COMPARE_ITEMS}개까지 비교 가능합니다`,
          description:
            "하단 비교 트레이에서 기존 항목을 하나 제거한 뒤 추가해 주세요.",
          variant: "warning",
        });
        return;
      }

      setCompareKind(entity.kind);
      setCompareSlugs((prev) => [...prev, slug]);
      triggerHaptic("selection");
    },
    [compareKind, compareSlugs, showToast]
  );

  const removeCompare = useCallback((slug: string) => {
    setCompareSlugs((prev) => {
      const next = prev.filter((s) => s !== slug);
      if (next.length === 0) setCompareKind(null);
      return next;
    });
    triggerHaptic("light");
  }, []);

  const applyComparePreset = useCallback(
    (preset: ComparePreset) => {
      setCompareKind(preset.kind);
      setCompareSlugs(preset.slugs.slice(0, MAX_COMPARE_ITEMS));
      triggerHaptic("selection");
      showToast({
        title: `${preset.label} 프리셋 로드됨`,
        description: `${preset.slugs.length}개 엔티티 비교가 준비되었습니다.`,
        variant: "info",
        durationMs: 2200,
      });
    },
    [showToast]
  );

  const clearCompare = useCallback(() => {
    setCompareSlugs([]);
    setCompareKind(null);
    triggerHaptic("light");
  }, []);

  const value = useMemo<CompareContextValue>(
    () => ({
      compareSlugs,
      compareKind,
      isInCompare,
      toggleCompare,
      removeCompare,
      applyComparePreset,
      clearCompare,
    }),
    [
      compareSlugs,
      compareKind,
      isInCompare,
      toggleCompare,
      removeCompare,
      applyComparePreset,
      clearCompare,
    ]
  );

  return (
    <CompareContext.Provider value={value}>{children}</CompareContext.Provider>
  );
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error("useCompare must be used within CompareProvider");
  }
  return ctx;
}
