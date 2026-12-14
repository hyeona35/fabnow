"use client";

import React, { useMemo } from "react";
import { Button, IconChart, IconXMark } from "@/components/ui";
import { getEntityBySlug } from "@/lib/data/fabnow";
import { MAX_COMPARE_ITEMS, useCompare } from "@/context/CompareContext";
import { useModal } from "@/context/OverlayContext";
import { triggerHaptic } from "@/lib/haptics";
import { EntityCompareModalContent } from "./EntityCompareModalContent";

/**
 * Floating Liquid Glass Comparison Tray.
 * Appears at viewport bottom only when >= 1 entity is queued for side-by-side analysis.
 */
export function CompareFloatingTray() {
  const { compareSlugs, compareKind, removeCompare, clearCompare } =
    useCompare();
  const { openModal, closeModal } = useModal();

  const items = useMemo(() => {
    return compareSlugs
      .map((slug) => getEntityBySlug(slug))
      .filter((e): e is NonNullable<typeof e> => e !== null);
  }, [compareSlugs]);

  if (items.length === 0) return null;

  const handleOpenCompare = () => {
    triggerHaptic("selection");
    openModal({
      id: "fabnow-entity-compare",
      title:
        compareKind === "fab"
          ? "파운드리·메모리 나란히 비교 분석"
          : "AI 수요처 나란히 비교 분석",
      description: `선택된 ${items.length}개 엔티티의 6분기 궤적과 핵심 수급 지표 비교`,
      size: "lg",
      content: <EntityCompareModalContent onClose={() => closeModal(true)} />,
    });
  };

  return (
    <div
      role="region"
      aria-label="엔티티 비교 분석 트레이"
      style={{
        bottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
      }}
      className="fixed inset-x-0 z-30 flex justify-center px-3 sm:px-4 pointer-events-none"
    >
      <div className="pointer-events-auto liquid-glass-elevated rounded-[28px] px-3.5 py-2.5 sm:px-4 sm:py-3 border control-border border-[var(--border-control,rgba(80,70,95,0.32))] shadow-xl max-w-4xl w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-primary shrink-0">
            <IconChart className="w-4 h-4" />
            <span>
              비교 ({items.length}/{MAX_COMPARE_ITEMS})
            </span>
          </span>

          {items.map((item) => (
            <span
              key={item.slug}
              className="inline-flex items-center gap-1.5 rounded-full ps-3 pe-1.5 py-1 bg-base-100/90 border border-[var(--separator)] text-xs font-bold text-base-content max-w-[180px]"
            >
              <span className="truncate">{item.title}</span>
              <button
                type="button"
                onClick={() => removeCompare(item.slug)}
                aria-label={`${item.title} 비교 트레이에서 제거`}
                className="pst-press w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-base-content/10 cursor-pointer shrink-0"
              >
                <IconXMark className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <Button
            size="xs"
            variant="ghost"
            className="rounded-full px-3 border border-[var(--border-control,var(--separator))] control-border"
            onClick={clearCompare}
          >
            비우기
          </Button>
          <Button
            size="sm"
            variant="primary"
            opensModal
            className="rounded-full px-4"
            onClick={handleOpenCompare}
          >
            비교 분석 열기
          </Button>
        </div>
      </div>
    </div>
  );
}
