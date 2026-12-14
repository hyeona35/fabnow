"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  Button,
  EmptyState,
  IconArrowUpRight,
  IconXMark,
} from "@/components/ui";
import {
  getEntityBySlug,
  type DemandCustomerRecord,
  type FabShipmentRecord,
} from "@/lib/data/fabnow";
import { COMPARE_PRESETS, useCompare } from "@/context/CompareContext";
import { triggerHaptic } from "@/lib/haptics";
import { EntityMonogram, RiskBadge, SignedDelta } from "./FabnowPrimitives";

const COMPARE_SERIES_STYLES = [
  { color: "var(--color-primary)", dash: undefined, label: "실선" },
  { color: "var(--color-secondary)", dash: "6 3", label: "파선" },
  { color: "var(--status-info-text)", dash: "2 3", label: "점선" },
];

const SVG_W = 640;
const SVG_H = 210;
const PAD_L = 52;
const PAD_R = 24;
const PAD_T = 18;
const PAD_B = 34;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export function EntityCompareModalContent({
  onClose,
}: {
  onClose: () => void;
}) {
  const {
    compareSlugs,
    compareKind,
    removeCompare,
    applyComparePreset,
    clearCompare,
  } = useCompare();

  const fabRecords = useMemo<FabShipmentRecord[]>(() => {
    if (compareKind !== "fab") return [];
    return compareSlugs
      .map((slug) => getEntityBySlug(slug))
      .filter(
        (e): e is Extract<NonNullable<typeof e>, { kind: "fab" }> =>
          e !== null && e.kind === "fab"
      )
      .map((e) => e.record);
  }, [compareKind, compareSlugs]);

  const customerRecords = useMemo<DemandCustomerRecord[]>(() => {
    if (compareKind !== "customer") return [];
    return compareSlugs
      .map((slug) => getEntityBySlug(slug))
      .filter(
        (e): e is Extract<NonNullable<typeof e>, { kind: "customer" }> =>
          e !== null && e.kind === "customer"
      )
      .map((e) => e.record);
  }, [compareKind, compareSlugs]);

  const chartSeries = useMemo(() => {
    if (compareKind === "fab") {
      return fabRecords.map((r, idx) => ({
        id: r.slug,
        title: `${r.company} · ${r.nodeOrProduct}`,
        unit: r.unitLabel,
        style: COMPARE_SERIES_STYLES[idx % COMPARE_SERIES_STYLES.length],
        points: r.quarterlyHistory.map((pt) => ({
          quarter: pt.quarter,
          value: pt.shipmentOrDemand,
        })),
      }));
    }
    return customerRecords.map((r, idx) => ({
      id: r.slug,
      title: r.name,
      unit: "k GPUeq",
      style: COMPARE_SERIES_STYLES[idx % COMPARE_SERIES_STYLES.length],
      points: r.quarterlyDemand.map((pt) => ({
        quarter: pt.quarter,
        value: pt.shipmentOrDemand,
      })),
    }));
  }, [compareKind, fabRecords, customerRecords]);

  const maxVal = useMemo(() => {
    const all = chartSeries.flatMap((s) => s.points.map((p) => p.value));
    return Math.max(10, ...all);
  }, [chartSeries]);

  const quarters = chartSeries[0]?.points.map((p) => p.quarter) ?? [
    "2025 Q1",
    "2025 Q2",
    "2025 Q3",
    "2025 Q4",
    "2026 Q1",
    "2026 Q2",
  ];

  const activeCount =
    compareKind === "fab" ? fabRecords.length : customerRecords.length;

  return (
    <div className="space-y-5 text-base-content">
      {/* Quick Preset Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs font-bold"
            style={{ color: "var(--label-secondary)" }}
          >
            추천 비교 프리셋 (즉시 전환)
          </span>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="text-xs font-bold text-accent-primary hover:underline cursor-pointer"
            >
              비교 목록 비우기
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {COMPARE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="xs"
              variant="soft"
              className="rounded-full px-3.5"
              onClick={() => applyComparePreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      {activeCount === 0 ? (
        <EmptyState
          size="sm"
          title="비교할 엔티티를 선택해 주세요"
          description="상단의 추천 비교 프리셋을 선택하거나, 파운드리·AI 수요처 표에서 '비교' 버튼을 눌러 최대 3개까지 비교할 수 있습니다."
        />
      ) : (
        <>
          {/* Multi-Series 6-Quarter Trajectory Chart */}
          <div className="rounded-[22px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-bold text-base-content">
                {compareKind === "fab"
                  ? "6분기 출하량 궤적 비교 (2025 Q1 – 2026 Q2)"
                  : "6분기 GPU 환산 수요 궤적 비교 (k GPUeq/월)"}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {chartSeries.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 bg-base-200 border border-[var(--separator)] text-xs font-bold"
                  >
                    <svg
                      width="18"
                      height="6"
                      viewBox="0 0 18 6"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <line
                        x1="0"
                        y1="3"
                        x2="18"
                        y2="3"
                        stroke={s.style.color}
                        strokeWidth="2.5"
                        strokeDasharray={s.style.dash}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="truncate max-w-[140px]">{s.title}</span>
                    <button
                      type="button"
                      onClick={() => removeCompare(s.id)}
                      aria-label={`${s.title} 비교에서 제거`}
                      className="ms-0.5 rounded-full p-0.5 hover:bg-base-content/10 cursor-pointer"
                    >
                      <IconXMark className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                role="img"
                aria-label="선택된 엔티티 6분기 수급 비교 차트"
                className="w-full min-w-[420px] h-auto"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = PAD_T + PLOT_H * (1 - ratio);
                  const val = Math.round(maxVal * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={PAD_L}
                        y1={y}
                        x2={SVG_W - PAD_R}
                        y2={y}
                        stroke="var(--separator)"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={PAD_L - 8}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--label-secondary)"
                        className="tabular-nums font-semibold"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {quarters.map((q, idx) => {
                  const x =
                    PAD_L +
                    (PLOT_W * idx) / Math.max(1, quarters.length - 1);
                  return (
                    <text
                      key={q}
                      x={x}
                      y={SVG_H - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--label-secondary)"
                      className="font-semibold"
                    >
                      {q}
                    </text>
                  );
                })}

                {chartSeries.map((series) => {
                  const coords = series.points.map((pt, idx) => {
                    const x =
                      PAD_L +
                      (PLOT_W * idx) /
                        Math.max(1, series.points.length - 1);
                    const y = PAD_T + PLOT_H * (1 - pt.value / maxVal);
                    return { x, y, value: pt.value };
                  });
                  const pathD = coords
                    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x} ${c.y}`)
                    .join(" ");

                  return (
                    <g key={series.id}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={series.style.color}
                        strokeWidth={2.5}
                        strokeDasharray={series.style.dash}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {coords.map((c, idx) => (
                        <circle
                          key={idx}
                          cx={c.x}
                          cy={c.y}
                          r={3.5}
                          fill="var(--color-base-100)"
                          stroke={series.style.color}
                          strokeWidth={2.2}
                        />
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Side-by-Side Structured Comparison Table */}
          {compareKind === "fab" && fabRecords.length > 0 && (
            <div className="overflow-x-auto rounded-[22px] border border-[var(--border-control,var(--separator))] control-border bg-base-100">
              <table className="table table-sm w-full">
                <caption className="sr-only">
                  선택된 반도체 팹·메모리 출하 라인 핵심 지표 나란히 비교
                </caption>
                <thead className="bg-base-200 border-b" style={{ borderColor: "var(--separator)" }}>
                  <tr>
                    <th scope="col" className="text-xs font-bold">
                      비교 항목
                    </th>
                    {fabRecords.map((r) => (
                      <th key={r.slug} scope="col" className="min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <EntityMonogram name={r.company} size="sm" />
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold text-base-content block truncate">
                              {r.company}
                            </span>
                            <span
                              className="text-[11px] font-semibold block truncate"
                              style={{ color: "var(--label-secondary)" }}
                            >
                              {r.nodeOrProduct}
                            </span>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-xs">
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      월간 출하 규모
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug} className="font-extrabold tabular-nums">
                        {r.monthlyOutputValue} {r.unitLabel}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      MoM / QoQ 증감
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug}>
                        <div className="inline-flex items-center gap-1.5">
                          <SignedDelta value={r.momDeltaPct} />
                          <span style={{ color: "var(--label-tertiary)" }}>/</span>
                          <SignedDelta value={r.qoqDeltaPct} />
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      가동률 · 양산 수율
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug} className="font-bold tabular-nums">
                        {r.utilizationPct.toFixed(1)}% · {r.yieldPct.toFixed(1)}%
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      리드타임 · AI 배정률
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug} className="font-bold tabular-nums">
                        {r.leadTimeWeeks}주 · {r.aiAllocationPct}%
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      수급 리스크
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug}>
                        <RiskBadge risk={r.riskLevel} size="xs" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      핵심 병목 공정
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug} className="font-medium break-keep">
                        {r.bottleneckStage}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      전용 리포트
                    </th>
                    {fabRecords.map((r) => (
                      <td key={r.slug}>
                        <Link
                          href={`/preview/${r.slug}`}
                          onClick={() => {
                            triggerHaptic("selection");
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-accent-primary hover:underline"
                        >
                          <span>리포트 열기</span>
                          <IconArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {compareKind === "customer" && customerRecords.length > 0 && (
            <div className="overflow-x-auto rounded-[22px] border border-[var(--border-control,var(--separator))] control-border bg-base-100">
              <table className="table table-sm w-full">
                <caption className="sr-only">
                  선택된 AI 수요처 핵심 지표 나란히 비교
                </caption>
                <thead className="bg-base-200 border-b" style={{ borderColor: "var(--separator)" }}>
                  <tr>
                    <th scope="col" className="text-xs font-bold">
                      비교 항목
                    </th>
                    {customerRecords.map((c) => (
                      <th key={c.slug} scope="col" className="min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <EntityMonogram name={c.name} size="sm" />
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold text-base-content block truncate">
                              {c.name}
                            </span>
                            <span
                              className="text-[11px] font-semibold block truncate"
                              style={{ color: "var(--label-secondary)" }}
                            >
                              {c.segment === "frontier-lab" ? "프론티어 랩" : "네오클라우드"}
                            </span>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-xs">
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      월간 GPU 환산 수요
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug} className="font-extrabold tabular-nums">
                        {c.monthlyGpuEquivalentK.toLocaleString("en-US")}k /월
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      월간 HBM 소요량
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug} className="font-bold tabular-nums">
                        {c.monthlyHbmDemandTB.toLocaleString("en-US")} TB
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      MoM / QoQ 수요 증가
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug}>
                        <div className="inline-flex items-center gap-1.5">
                          <SignedDelta value={c.momDemandDeltaPct} />
                          <span style={{ color: "var(--label-tertiary)" }}>/</span>
                          <SignedDelta value={c.qoqDemandDeltaPct} />
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      미충족 수급 갭
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug}>
                        <SignedDelta value={c.supplyGapPct} />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      수주 잔고 · 약정 전력
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug} className="font-bold tabular-nums">
                        {c.backlogMonths.toFixed(1)}개월 · {c.committedPowerMW.toLocaleString("en-US")} MW
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      주요 가속기·공정
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug} className="font-medium break-keep">
                        {c.focusCompute}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className="font-bold" style={{ color: "var(--label-secondary)" }}>
                      전용 리포트
                    </th>
                    {customerRecords.map((c) => (
                      <td key={c.slug}>
                        <Link
                          href={`/preview/${c.slug}`}
                          onClick={() => {
                            triggerHaptic("selection");
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-accent-primary hover:underline"
                        >
                          <span>리포트 열기</span>
                          <IconArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
