"use client";

import React, { useMemo } from "react";
import {
  Button,
  IconArrowUpRight,
  IconChart,
  IconStar,
  IconXMark,
} from "@/components/ui";
import { getEntityBySlug, type FabnowEntity } from "@/lib/data/fabnow";
import { useWatchlist } from "@/context/WatchlistContext";
import { useModal } from "@/context/OverlayContext";
import { triggerHaptic } from "@/lib/haptics";
import { EntityCompareModalContent } from "./EntityCompareModalContent";
import { EntityMonogram, RiskBadge, SignedDelta } from "./FabnowPrimitives";

const WATCHLIST_PRESETS = [
  {
    id: "preset-bottlenecks",
    label: "핵심 병목 Top 3",
    slugs: ["cowos-l", "hbm3e-12hi", "hbm4-base-die"],
  },
  {
    id: "preset-fabs",
    label: "선단 파운드리·HBM",
    slugs: ["tsmc-n2-ramp", "tsmc-cowos-l", "sk-hynix-hbm4"],
  },
  {
    id: "preset-ai",
    label: "AI 수요 Top 3",
    slugs: ["openai", "anthropic", "coreweave"],
  },
];

function getEntityHeadlineMetric(entity: FabnowEntity): {
  primary: string;
  delta?: number;
  invertPolarity?: boolean;
} {
  if (entity.kind === "fab") {
    return {
      primary: `${entity.record.monthlyOutputValue} ${entity.record.unitLabel}`,
      delta: entity.record.momDeltaPct,
    };
  }
  if (entity.kind === "customer") {
    return {
      primary: `${entity.record.monthlyGpuEquivalentK}k GPUeq/월`,
      delta: entity.record.supplyGapPct,
    };
  }
  return {
    primary: `포화 ${entity.record.saturationPct.toFixed(1)}% · ${entity.record.leadTimeWeeks}주`,
    delta: entity.record.momPressureDeltaPct,
    invertPolarity: true,
  };
}

export function WatchlistStrip({
  onOpenEntity,
}: {
  onOpenEntity: (slug: string, title: string, subtitle?: string) => void;
}) {
  const { watchlistSlugs, togglePin, applyPreset, clearWatchlist } =
    useWatchlist();
  const { openModal, closeModal } = useModal();

  const handleOpenCompareWorkbench = () => {
    triggerHaptic("selection");
    openModal({
      id: "fabnow-entity-compare",
      title: "반도체·AI 엔티티 나란히 비교 분석",
      description:
        "추천 프리셋 또는 선택한 엔티티(최대 3개)의 6분기 궤적과 핵심 수급 지표를 비교합니다.",
      size: "lg",
      content: <EntityCompareModalContent onClose={() => closeModal(true)} />,
    });
  };

  const pinnedEntities = useMemo(() => {
    return watchlistSlugs
      .map((slug) => getEntityBySlug(slug))
      .filter((entity): entity is FabnowEntity => entity !== null);
  }, [watchlistSlugs]);

  return (
    <section
      aria-labelledby="watchlist-strip-heading"
      className="material-regular rounded-[32px] p-5 sm:p-7 border border-[var(--separator)] shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl surface-pastel-blush border border-[var(--separator)] inline-flex items-center justify-center text-accent-primary shrink-0">
            <IconStar className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="watchlist-strip-heading"
                className="text-base sm:text-lg font-extrabold tracking-tight text-base-content"
              >
                나의 관심 워치리스트
              </h2>
              <span
                className="rounded-full px-2.5 py-0.5 surface-pastel-lilac border border-[var(--separator)] text-xs font-bold tabular-nums"
                style={{ color: "var(--label-secondary)" }}
              >
                {pinnedEntities.length}개 핀
              </span>
            </div>
            <p
              className="text-xs font-medium"
              style={{ color: "var(--label-secondary)" }}
            >
              핵심 팹·AI 수요처·병목 공정을 핀 고정하여 현황 상단과 ⌘K 팔레트에서 즉시 추적합니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="xs"
            variant="outline"
            opensModal
            leadingIcon={<IconChart className="w-3.5 h-3.5" />}
            className="rounded-full px-3.5 border-[var(--border-control,var(--separator))] control-border bg-base-100 text-base-content"
            onClick={handleOpenCompareWorkbench}
          >
            나란히 비교
          </Button>
          {pinnedEntities.length > 0 && (
            <Button
              size="xs"
              variant="ghost"
              className="rounded-full border border-[var(--border-control,var(--separator))] control-border px-3.5"
              onClick={clearWatchlist}
            >
              전체 해제
            </Button>
          )}
        </div>
      </div>

      {pinnedEntities.length === 0 ? (
        <div className="rounded-[22px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <p
            className="text-xs sm:text-[13px] font-medium leading-relaxed break-keep"
            style={{ color: "var(--label-secondary)" }}
          >
            아직 핀 고정한 엔티티가 없습니다. 각 표나 상세 시트의{" "}
            <strong className="font-bold text-base-content">별표(★)</strong>를
            누르거나 아래 추천 프리셋으로 바로 시작해 보세요.
          </p>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {WATCHLIST_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                size="xs"
                variant="soft"
                className="rounded-full px-3.5"
                onClick={() => applyPreset(preset.slugs, preset.label)}
              >
                + {preset.label}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {pinnedEntities.map((entity) => {
            const metric = getEntityHeadlineMetric(entity);
            return (
              <div
                key={entity.slug}
                className="rounded-[22px] p-4 bg-base-100 border border-[var(--border-control,var(--separator))] control-border hover:border-primary transition-colors flex flex-col justify-between gap-3 min-w-0"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      onOpenEntity(entity.slug, entity.title, entity.subtitle);
                    }}
                    className="min-h-[44px] flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer group"
                  >
                    <EntityMonogram name={entity.title} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-[13px] font-extrabold text-base-content truncate group-hover:text-accent-primary transition-colors">
                        {entity.title}
                      </p>
                      <p
                        className="text-[11px] font-medium truncate"
                        style={{ color: "var(--label-secondary)" }}
                      >
                        {entity.kind === "fab"
                          ? "팹 출하"
                          : entity.kind === "customer"
                          ? "AI 수요처"
                          : "병목 공정"}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePin(entity.slug, entity.title)}
                    aria-label={`${entity.title} 워치리스트에서 제거`}
                    title="워치리스트에서 제거"
                    className="pst-press -mt-1.5 -me-1.5 min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center hover:bg-base-content/10 text-base-content/70 hover:text-base-content transition-colors cursor-pointer shrink-0"
                  >
                    <IconXMark className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-extrabold tabular-nums text-base-content truncate">
                    {metric.primary}
                  </span>
                  {metric.delta !== undefined && (
                    <SignedDelta
                      value={metric.delta}
                      invertPolarity={metric.invertPolarity}
                      className="text-xs shrink-0"
                    />
                  )}
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-1 border-t"
                  style={{ borderColor: "var(--separator)" }}
                >
                  <RiskBadge risk={entity.riskLevel} size="xs" />
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      onOpenEntity(entity.slug, entity.title, entity.subtitle);
                    }}
                    className="pst-press min-h-[44px] px-2.5 -my-1.5 -me-2 rounded-xl inline-flex items-center gap-1 text-xs font-bold text-accent-primary hover:underline cursor-pointer"
                  >
                    <span>상세…</span>
                    <IconArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
