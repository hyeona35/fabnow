"use client";

import React, { useMemo, useState } from "react";
import {
  Button,
  IconArrowPath,
  IconDownload,
  Progress,
  RadialProgress,
  Slider,
} from "@/components/ui";
import {
  BASELINE_SCENARIO_INPUTS,
  SCENARIO_PRESETS,
  runSupplyDemandScenario,
  type ScenarioInputs,
} from "@/lib/data/scenarioSimulator";
import { DATA_SYNC_LABEL } from "@/lib/data/fabnow";
import { useToast } from "@/context/OverlayContext";
import { triggerHaptic } from "@/lib/haptics";
import { triggerFileDownload } from "@/lib/download";
import { EntityMonogram, RiskBadge, SignedDelta } from "./FabnowPrimitives";

export function ScenarioSimulatorPanel({
  onOpenEntity,
}: {
  onOpenEntity?: (slug: string, title: string, subtitle?: string) => void;
}) {
  const { showToast } = useToast();
  const [inputs, setInputs] = useState<ScenarioInputs>({
    ...BASELINE_SCENARIO_INPUTS,
  });
  const [activePresetId, setActivePresetId] = useState<string>("baseline");

  const result = useMemo(() => runSupplyDemandScenario(inputs), [inputs]);

  const isModified =
    inputs.cowosExpansionPct !== 0 ||
    inputs.hbmYieldShiftPct !== 0 ||
    inputs.waferCapacityShiftPct !== 0 ||
    inputs.aiDemandShiftPct !== 0;

  const updateLever = <K extends keyof ScenarioInputs>(
    key: K,
    value: number
  ) => {
    setActivePresetId("custom");
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    triggerHaptic("selection");
    setActivePresetId(preset.id);
    setInputs({ ...preset.inputs });
  };

  const handleReset = () => {
    triggerHaptic("light");
    setActivePresetId("baseline");
    setInputs({ ...BASELINE_SCENARIO_INPUTS });
  };

  const handleExportScenario = () => {
    triggerHaptic("medium");
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `fabnow-scenario-${activePresetId}-${dateStamp}.json`;
    const payload = JSON.stringify(
      {
        asOf: DATA_SYNC_LABEL,
        preset: activePresetId,
        inputs,
        projection: result,
      },
      null,
      2
    );
    triggerFileDownload(filename, payload, "application/json;charset=utf-8");
    showToast({
      title: "시나리오 시뮬레이션 결과 저장됨",
      description: `${filename} (충족률 ${result.projectedFulfillmentPct.toFixed(1)}% · 피크 리드타임 ${result.projectedPeakLeadTimeWeeks}주)`,
      variant: "success",
    });
  };

  const fulfillmentColor =
    result.projectedFulfillmentPct >= 92
      ? "success"
      : result.projectedFulfillmentPct >= 82
      ? "warning"
      : "error";

  const saturationColor =
    result.projectedPeakSaturationPct >= 95
      ? "error"
      : result.projectedPeakSaturationPct >= 88
      ? "warning"
      : "success";

  return (
    <section
      id="scenario-simulator"
      aria-labelledby="scenario-simulator-heading"
      className="material-regular rounded-[32px] p-6 sm:p-8 border border-[var(--separator)] shadow-xs space-y-6"
    >
      {/* Header */}
      <div
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b"
        style={{ borderColor: "var(--separator)" }}
      >
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="scenario-simulator-heading"
              className="text-lg sm:text-xl font-extrabold tracking-tight text-base-content"
            >
              What-If 반도체 수급 시나리오 시뮬레이터
            </h2>
            <RiskBadge risk={result.overallRisk} size="sm" />
          </div>
          <p
            className="text-xs sm:text-sm font-medium leading-relaxed break-keep"
            style={{ color: "var(--label-secondary)" }}
          >
            CoWoS-L 증설, HBM4 수율, 선단 웨이퍼 가동률 및 프론티어·네오클라우드 AI 수요 변동을 직접 조절하여 공급 충족률과 공정 리드타임 변화를 즉시 시뮬레이션합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isModified && (
            <Button
              size="sm"
              variant="ghost"
              className="rounded-full px-4 border border-[var(--border-control,var(--separator))] control-border"
              leadingIcon={<IconArrowPath className="w-4 h-4" />}
              onClick={handleReset}
            >
              기준값 복원
            </Button>
          )}
          <Button
            size="sm"
            variant="soft"
            className="rounded-full px-4"
            leadingIcon={<IconDownload className="w-4 h-4" />}
            onClick={handleExportScenario}
          >
            시나리오 JSON
          </Button>
        </div>
      </div>

      {/* Curated Scenario Presets */}
      <div
        role="group"
        aria-label="시나리오 프리셋 선택"
        className="flex flex-wrap items-center gap-2"
      >
        {SCENARIO_PRESETS.map((preset) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              title={preset.description}
              onClick={() => handleApplyPreset(preset.id)}
              className={`pst-press min-h-[44px] px-4 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                active
                  ? "bg-primary text-primary-content border-primary shadow-xs"
                  : "bg-base-100 border-[var(--border-control,var(--separator))] control-border text-base-content hover:border-primary"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Main Split: Levers (Left) + Live Equilibrium Projection (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left (6 cols): Interactive Sliders with Numeric Input + Steppers */}
        <div className="lg:col-span-6 grid grid-cols-1 gap-4 min-w-0">
          <div className="rounded-[22px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)]">
            <Slider
              label="CoWoS-L / 2.5D 패키징 증설률"
              value={inputs.cowosExpansionPct}
              min={-15}
              max={50}
              step={5}
              unit="%"
              onChange={(val) => updateLever("cowosExpansionPct", val)}
            />
          </div>
          <div className="rounded-[22px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)]">
            <Slider
              label="HBM3E · HBM4 양산 수율 변동"
              value={inputs.hbmYieldShiftPct}
              min={-15}
              max={25}
              step={1}
              unit="%"
              onChange={(val) => updateLever("hbmYieldShiftPct", val)}
            />
          </div>
          <div className="rounded-[22px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)]">
            <Slider
              label="선단 웨이퍼(N2/N3P/18A) 가동 변동"
              value={inputs.waferCapacityShiftPct}
              min={-15}
              max={30}
              step={5}
              unit="%"
              onChange={(val) => updateLever("waferCapacityShiftPct", val)}
            />
          </div>
          <div className="rounded-[22px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)]">
            <Slider
              label="프론티어·네오클라우드 AI 수요 증감"
              value={inputs.aiDemandShiftPct}
              min={-20}
              max={60}
              step={5}
              unit="%"
              onChange={(val) => updateLever("aiDemandShiftPct", val)}
            />
          </div>
        </div>

        {/* Right (6 cols): Projected Outcomes */}
        <div className="lg:col-span-6 space-y-5 min-w-0">
          {/* Top Radial Gauges */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="surface-pastel-lilac rounded-[24px] p-5 border border-[var(--separator)] flex items-center gap-4 min-w-0">
              <RadialProgress
                value={result.projectedFulfillmentPct}
                sizeRem={5}
                thicknessPx={7.5}
                color={fulfillmentColor}
                label="예상 충족률"
              />
              <div className="min-w-0 space-y-1">
                <p
                  className="text-xs font-bold"
                  style={{ color: "var(--label-secondary)" }}
                >
                  예상 공급 충족률
                </p>
                <p className="text-xl font-extrabold tabular-nums text-base-content">
                  {result.projectedFulfillmentPct.toFixed(1)}%
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span style={{ color: "var(--label-secondary)" }}>
                    기준 {result.baselineFulfillmentPct.toFixed(1)}%
                  </span>
                  <SignedDelta value={result.fulfillmentDeltaPct} />
                </div>
              </div>
            </div>

            <div className="surface-pastel-blush rounded-[24px] p-5 border border-[var(--separator)] flex items-center gap-4 min-w-0">
              <RadialProgress
                value={result.projectedPeakSaturationPct}
                sizeRem={5}
                thicknessPx={7.5}
                color={saturationColor}
                label="피크 포화도"
              />
              <div className="min-w-0 space-y-1">
                <p
                  className="text-xs font-bold"
                  style={{ color: "var(--label-secondary)" }}
                >
                  CoWoS-L 예상 리드타임
                </p>
                <p className="text-xl font-extrabold tabular-nums text-base-content">
                  {result.projectedPeakLeadTimeWeeks}주
                </p>
                <p
                  className="text-xs font-bold tabular-nums"
                  style={{ color: "var(--label-secondary)" }}
                >
                  기준 {result.baselinePeakLeadTimeWeeks}주 (
                  {result.leadTimeDeltaWeeks > 0
                    ? `+${result.leadTimeDeltaWeeks}주`
                    : `${result.leadTimeDeltaWeeks}주`}
                  )
                </p>
              </div>
            </div>
          </div>

          {/* Projected GPU & HBM Balance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-[20px] p-4 bg-base-100 border border-[var(--separator)] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span style={{ color: "var(--label-secondary)" }}>
                  월간 GPU 환산 수급
                </span>
                <span className="tabular-nums text-base-content">
                  {result.projectedGpuSupplyK.toLocaleString("en-US")}k /{" "}
                  {result.projectedGpuDemandK.toLocaleString("en-US")}k
                </span>
              </div>
              <Progress
                value={result.projectedGpuSupplyK}
                max={Math.max(1, result.projectedGpuDemandK)}
                taskDescription="GPU 환산 공급 대비 수요 비율"
                color={fulfillmentColor}
              />
            </div>

            <div className="rounded-[20px] p-4 bg-base-100 border border-[var(--separator)] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span style={{ color: "var(--label-secondary)" }}>
                  월간 HBM 대역폭 수급
                </span>
                <span className="tabular-nums text-base-content">
                  {result.projectedHbmSupplyPB.toFixed(1)} /{" "}
                  {result.projectedHbmDemandPB.toFixed(1)} PB
                </span>
              </div>
              <Progress
                value={result.projectedHbmSupplyPB}
                max={Math.max(0.1, result.projectedHbmDemandPB)}
                taskDescription="HBM 공급 대비 수요 비율"
                color={
                  result.projectedHbmSupplyPB /
                    Math.max(0.1, result.projectedHbmDemandPB) >=
                  0.92
                    ? "success"
                    : "warning"
                }
              />
            </div>
          </div>

          {/* Top 4 Impacted AI Demand Customers */}
          <div className="rounded-[24px] p-4 sm:p-5 bg-base-100 border border-[var(--separator)] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-extrabold text-base-content">
                시나리오 영향도 상위 AI 수요처 Top 4
              </h3>
              <span
                className="text-xs font-semibold tabular-nums"
                style={{ color: "var(--label-secondary)" }}
              >
                가중 수급 갭 {result.projectedWeightedGapPct.toFixed(1)}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.impactedCustomers.map((cust) => (
                <button
                  key={cust.slug}
                  type="button"
                  onClick={() => {
                    if (onOpenEntity) {
                      triggerHaptic("selection");
                      onOpenEntity(
                        cust.slug,
                        `${cust.name} (${cust.nameKo})`,
                        `예상 수급 갭 ${cust.projectedGapPct.toFixed(1)}% · 예상 잔고 ${cust.projectedBacklogMonths.toFixed(1)}개월`
                      );
                    }
                  }}
                  className="rounded-[18px] p-3.5 bg-base-200/70 hover:bg-base-200 border border-[var(--separator)] text-start transition-colors space-y-2 cursor-pointer pst-press min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityMonogram name={cust.name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-base-content truncate">
                          {cust.name}
                        </p>
                        <p
                          className="text-[11px] font-medium tabular-nums"
                          style={{ color: "var(--label-secondary)" }}
                        >
                          예상 잔고 {cust.projectedBacklogMonths.toFixed(1)}개월
                        </p>
                      </div>
                    </div>
                    <SignedDelta value={cust.projectedGapPct} className="text-xs shrink-0" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                    <span style={{ color: "var(--label-secondary)" }}>
                      기준 {cust.baselineGapPct.toFixed(1)}%
                    </span>
                    <RiskBadge risk={cust.riskLevel} size="xs" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
