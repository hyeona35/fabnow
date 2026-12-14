import {
  BOTTLENECK_STAGES,
  DEMAND_CUSTOMERS,
  getSupplyDemandSummary,
  type RiskLevel,
} from "./fabnow";

export interface ScenarioInputs {
  /** CoWoS / 2.5D advanced packaging capacity shift in percent (-15 to +50). */
  cowosExpansionPct: number;
  /** HBM3E & HBM4 effective yield shift in percent (-15 to +25). */
  hbmYieldShiftPct: number;
  /** Leading-edge wafer (N2 / N3P / 18A) output shift in percent (-15 to +30). */
  waferCapacityShiftPct: number;
  /** Frontier Lab & Neocloud AI GPU compute demand shift in percent (-20 to +60). */
  aiDemandShiftPct: number;
}

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
  inputs: ScenarioInputs;
}

export const BASELINE_SCENARIO_INPUTS: ScenarioInputs = {
  cowosExpansionPct: 0,
  hbmYieldShiftPct: 0,
  waferCapacityShiftPct: 0,
  aiDemandShiftPct: 0,
};

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "baseline",
    label: "현재 기준 (Baseline)",
    description: "실시간 기준 데이터 그대로 유지",
    inputs: { ...BASELINE_SCENARIO_INPUTS },
  },
  {
    id: "cowos-breakthrough",
    label: "CoWoS-L 증설 돌파",
    description: "TSMC·OSAT 패키징 +35% 증설 및 HBM4 수율 +10% 개선",
    inputs: {
      cowosExpansionPct: 35,
      hbmYieldShiftPct: 10,
      waferCapacityShiftPct: 10,
      aiDemandShiftPct: 10,
    },
  },
  {
    id: "hbm4-yield-shock",
    label: "HBM4 수율 쇼크",
    description: "HBM4 베이스 다이 수율 -12% 지연 속 AI 수요 +15% 지속",
    inputs: {
      cowosExpansionPct: 0,
      hbmYieldShiftPct: -12,
      waferCapacityShiftPct: 0,
      aiDemandShiftPct: 15,
    },
  },
  {
    id: "ai-demand-surge",
    label: "AI 수요 급증 (+45%)",
    description: "차세대 추론·에이전트 클러스터 수요가 공급 증설을 압도",
    inputs: {
      cowosExpansionPct: 10,
      hbmYieldShiftPct: 5,
      waferCapacityShiftPct: 5,
      aiDemandShiftPct: 45,
    },
  },
];

export interface SimulatedCustomerImpact {
  slug: string;
  name: string;
  nameKo: string;
  segment: "frontier-lab" | "neocloud";
  baselineGapPct: number;
  projectedGapPct: number;
  deltaGapPct: number;
  projectedBacklogMonths: number;
  riskLevel: RiskLevel;
}

export interface ScenarioSimulationResult {
  baselineFulfillmentPct: number;
  projectedFulfillmentPct: number;
  fulfillmentDeltaPct: number;
  baselineWeightedGapPct: number;
  projectedWeightedGapPct: number;
  effectiveSupplyMultiplier: number;
  demandMultiplier: number;
  projectedGpuDemandK: number;
  projectedGpuSupplyK: number;
  projectedHbmDemandPB: number;
  projectedHbmSupplyPB: number;
  baselinePeakSaturationPct: number;
  projectedPeakSaturationPct: number;
  baselinePeakLeadTimeWeeks: number;
  projectedPeakLeadTimeWeeks: number;
  leadTimeDeltaWeeks: number;
  overallRisk: RiskLevel;
  impactedCustomers: SimulatedCustomerImpact[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Deterministic supply-demand equilibrium model for semiconductor fab supply
 * vs Frontier Lab & Neocloud AI compute demand.
 *
 * Effective AI accelerator delivery is bounded by weighted capacity across:
 * - 45% CoWoS / 2.5D advanced packaging
 * - 35% HBM3E/HBM4 memory stack yield & output
 * - 20% Leading-edge logic wafer starts
 */
export function runSupplyDemandScenario(
  inputs: ScenarioInputs
): ScenarioSimulationResult {
  const summary = getSupplyDemandSummary();

  const cowosFactor = 1 + inputs.cowosExpansionPct / 100;
  const hbmFactor = 1 + inputs.hbmYieldShiftPct / 100;
  const waferFactor = 1 + inputs.waferCapacityShiftPct / 100;
  const demandMultiplier = 1 + inputs.aiDemandShiftPct / 100;

  // Weighted supply capacity factor with bottleneck drag (min-stage penalty)
  const weightedSupply =
    0.45 * cowosFactor + 0.35 * hbmFactor + 0.2 * waferFactor;
  const bottleneckFloor = Math.min(cowosFactor, hbmFactor, waferFactor);
  const effectiveSupplyMultiplier =
    0.72 * weightedSupply + 0.28 * bottleneckFloor;

  const baselineWeightedGapPct = round1(summary.weightedSupplyGapPct);
  const baselineFulfillmentPct = round1(
    clamp(100 + baselineWeightedGapPct, 25, 100)
  );

  // Baseline effective supply ratio = baselineFulfillmentPct / 100
  const rawProjectedRatio =
    (baselineFulfillmentPct / 100) *
    (effectiveSupplyMultiplier / Math.max(0.4, demandMultiplier));

  const projectedFulfillmentPct = round1(clamp(rawProjectedRatio * 100, 35, 100));
  const projectedWeightedGapPct = round1(
    Math.min(0, projectedFulfillmentPct - 100)
  );
  const fulfillmentDeltaPct = round1(
    projectedFulfillmentPct - baselineFulfillmentPct
  );

  const projectedGpuDemandK = Math.round(
    summary.totalMonthlyGpuEquivalentK * demandMultiplier
  );
  const projectedGpuSupplyK = Math.round(
    projectedGpuDemandK * (projectedFulfillmentPct / 100)
  );

  const baselineHbmDemandPB = summary.totalMonthlyHbmDemandTB / 1000;
  const projectedHbmDemandPB = round1(baselineHbmDemandPB * demandMultiplier);
  const hbmFulfillmentRatio = clamp(
    (baselineFulfillmentPct / 100) * (hbmFactor / Math.max(0.4, demandMultiplier)),
    0.35,
    1
  );
  const projectedHbmSupplyPB = round1(
    projectedHbmDemandPB * hbmFulfillmentRatio
  );

  // Peak bottleneck (CoWoS-L) saturation & lead time response
  const peakStage =
    [...BOTTLENECK_STAGES].sort((a, b) => b.saturationPct - a.saturationPct)[0] ??
    BOTTLENECK_STAGES[0];
  const baselinePeakSaturationPct = round1(peakStage.saturationPct);
  const baselinePeakLeadTimeWeeks = peakStage.leadTimeWeeks;

  const pressureDelta =
    inputs.aiDemandShiftPct * 0.22 -
    inputs.cowosExpansionPct * 0.32 -
    inputs.hbmYieldShiftPct * 0.12;
  const projectedPeakSaturationPct = round1(
    clamp(baselinePeakSaturationPct + pressureDelta, 62, 99.8)
  );
  const leadTimeDeltaWeeks = Math.round(
    (projectedPeakSaturationPct - baselinePeakSaturationPct) * 0.75
  );
  const projectedPeakLeadTimeWeeks = clamp(
    baselinePeakLeadTimeWeeks + leadTimeDeltaWeeks,
    14,
    52
  );

  const overallRisk: RiskLevel =
    projectedWeightedGapPct <= -16 || projectedPeakSaturationPct >= 95
      ? "tight"
      : projectedWeightedGapPct <= -8 || projectedPeakSaturationPct >= 88
      ? "constrained"
      : "balanced";

  const impactedCustomers: SimulatedCustomerImpact[] = [...DEMAND_CUSTOMERS]
    .map((cust) => {
      const custBaselineFulfill = clamp(100 + cust.supplyGapPct, 30, 100) / 100;
      // Frontier labs lean heavier on HBM4 + CoWoS-L; neoclouds lean heavier on CoWoS + wafer
      const segmentSupplyFactor =
        cust.segment === "frontier-lab"
          ? 0.45 * cowosFactor + 0.4 * hbmFactor + 0.15 * waferFactor
          : 0.5 * cowosFactor + 0.25 * hbmFactor + 0.25 * waferFactor;

      const projFulfill = clamp(
        custBaselineFulfill *
          (segmentSupplyFactor / Math.max(0.4, demandMultiplier)) *
          100,
        35,
        100
      );
      const projectedGapPct = round1(Math.min(0, projFulfill - 100));
      const deltaGapPct = round1(projectedGapPct - cust.supplyGapPct);
      const backlogRatio = Math.max(
        0.55,
        (100 - projectedGapPct) / Math.max(60, 100 - cust.supplyGapPct)
      );
      const projectedBacklogMonths = round1(
        clamp(cust.backlogMonths * backlogRatio, 3, 28)
      );

      const riskLevel: RiskLevel =
        projectedGapPct <= -18
          ? "tight"
          : projectedGapPct <= -9
          ? "constrained"
          : "balanced";

      return {
        slug: cust.slug,
        name: cust.name,
        nameKo: cust.nameKo,
        segment: cust.segment,
        baselineGapPct: cust.supplyGapPct,
        projectedGapPct,
        deltaGapPct,
        projectedBacklogMonths,
        riskLevel,
      };
    })
    .sort((a, b) => a.projectedGapPct - b.projectedGapPct)
    .slice(0, 4);

  return {
    baselineFulfillmentPct,
    projectedFulfillmentPct,
    fulfillmentDeltaPct,
    baselineWeightedGapPct,
    projectedWeightedGapPct,
    effectiveSupplyMultiplier: round1(effectiveSupplyMultiplier * 100) / 100,
    demandMultiplier: round1(demandMultiplier * 100) / 100,
    projectedGpuDemandK,
    projectedGpuSupplyK,
    projectedHbmDemandPB,
    projectedHbmSupplyPB,
    baselinePeakSaturationPct,
    projectedPeakSaturationPct,
    baselinePeakLeadTimeWeeks,
    projectedPeakLeadTimeWeeks,
    leadTimeDeltaWeeks,
    overallRisk,
    impactedCustomers,
  };
}
