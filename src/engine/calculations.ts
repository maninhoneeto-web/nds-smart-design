import type {
  AuditFormula,
  CameraGroup,
  DiagnosticFinding,
  MaterialItem,
  PoEStandard,
  ProjectRecord,
  RaidLevel,
  SwitchSpec,
} from '../types/project';
import {
  formatDiskAllocation,
  formatIntBR,
  formatNumberBR,
  roundUpCableMeters,
} from '../lib/formatters';

export const STANDARD_HDD_SIZES_TB = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];

export const POE_STANDARDS = {
  af: { label: 'IEEE 802.3af' as PoEStandard, pseW: 15.4, pdW: 12.95 },
  at: { label: 'IEEE 802.3at' as PoEStandard, pseW: 30.0, pdW: 25.5 },
  bt3: { label: 'IEEE 802.3bt (Tipo 3)' as PoEStandard, pseW: 60.0, pdW: 51.0 },
  bt4: { label: 'IEEE 802.3bt (Tipo 4)' as PoEStandard, pseW: 90.0, pdW: 71.3 },
};

export const CABLE_PERMANENT_LIMIT_M = 90;
export const CABLE_CHANNEL_LIMIT_M = 100;

export function getRequiredPoEStandard(pdWatts: number): {
  standard: PoEStandard;
  maxPortW: number;
  maxPdW: number;
} {
  if (pdWatts <= 12.95) {
    return { standard: POE_STANDARDS.af.label, maxPortW: POE_STANDARDS.af.pseW, maxPdW: POE_STANDARDS.af.pdW };
  }
  if (pdWatts <= 25.5) {
    return { standard: POE_STANDARDS.at.label, maxPortW: POE_STANDARDS.at.pseW, maxPdW: POE_STANDARDS.at.pdW };
  }
  if (pdWatts <= 51.0) {
    return { standard: POE_STANDARDS.bt3.label, maxPortW: POE_STANDARDS.bt3.pseW, maxPdW: POE_STANDARDS.bt3.pdW };
  }
  return { standard: POE_STANDARDS.bt4.label, maxPortW: POE_STANDARDS.bt4.pseW, maxPdW: POE_STANDARDS.bt4.pdW };
}

export function computeRaidUsableTB(raid: RaidLevel, diskCount: number, diskCapacityTB: number): number {
  if (diskCount <= 0 || diskCapacityTB <= 0) return 0;
  switch (raid) {
    case 'Sem RAID':
    case 'RAID 0':
      return diskCount * diskCapacityTB;
    case 'RAID 1':
      return Math.floor(diskCount / 2) * diskCapacityTB;
    case 'RAID 5':
      return diskCount >= 3 ? (diskCount - 1) * diskCapacityTB : 0;
    case 'RAID 6':
      return diskCount >= 4 ? (diskCount - 2) * diskCapacityTB : 0;
    case 'RAID 10':
      return diskCount >= 4 ? Math.floor(diskCount / 2) * diskCapacityTB : 0;
    default:
      return diskCount * diskCapacityTB;
  }
}

export function computeRecommendedDiskCount(
  requiredTB: number,
  diskCapacityTB: number,
  raid: RaidLevel
): number {
  if (diskCapacityTB <= 0) return 1;
  const minByRaid =
    raid === 'RAID 1' ? 2 : raid === 'RAID 5' ? 3 : raid === 'RAID 6' || raid === 'RAID 10' ? 4 : 1;

  let count = minByRaid;
  while (count < 64 && computeRaidUsableTB(raid, count, diskCapacityTB) < requiredTB) {
    count += raid === 'RAID 1' || raid === 'RAID 10' ? 2 : 1;
  }
  return count;
}

export interface GroupPoEMetrics {
  group: CameraGroup;
  isPoE: boolean;
  pdTotalW: number;
  psePerCamW: number;
  pseTotalW: number;
  requiredStandard: PoEStandard;
  maxPortW: number;
  trafficMbps: number;
}

export interface SwitchEvaluation {
  sw: SwitchSpec;
  unitCount: number;
  totalPortsForLine: number;
  totalPoEBudgetForLine: number;
  assignedCameras: number;
  portsRequired: number; // cameras + 1 uplink per physical switch
  portsAvailable: number;
  portUtilizationPct: number;
  estimatedPoELoadW: number;
  poeRemainingW: number;
  poeUtilizationPct: number;
  requiredPortMaxW: number;
  portPowerOk: boolean;
  poeBudgetOk: boolean;
  portsOk: boolean;
  trafficMbps: number;
  uplinkCapacityMbps: number; // global uplink reference used for consistent %
  physicalPortSpeedMbps: number; // hardware SFP+/2.5G/1G port speed per switch unit
  uplinkUtilizationPct: number;
  requiredSwitchingGbps: number;
  switchingOk: boolean;
}

export interface ProjectCalculations {
  cameras: {
    totalCameras: number;
    poeCameras: number;
    individualPowerCameras: number;
    groupMetrics: GroupPoEMetrics[];
    highestSingleCameraPseW: number;
    highestSingleCameraPdW: number;
    highestPoEStandard: PoEStandard;
  };
  cabling: {
    totalPoints: number;
    distanceSource: 'smart_plan' | 'custom' | 'average' | 'manual';
    pointDistancesM: number[];
    averageEffectiveDistanceM: number;
    maxDistanceM: number;
    totalPermanentCableM: number;
    totalWithSlackM: number;
    totalWithSlackRoundedM: number;
    boxes305m: number;
    rj45Connectors: number;
    keystoneJacks: number;
    patchPanels24p: number;
    patchCords: number;
    exceededPermanentCount: number; // > 90m
    exceededChannelCount: number; // > 100m
    intermediateSwitchesSuggested: number;
    fiberRecommended: boolean;
    totalSmartPlanCablesM: number;
  };
  poe: {
    totalPdNominalW: number;
    totalCableLossW: number;
    totalPseBeforeMarginW: number;
    requiredBudgetWithMarginsW: number;
    installedPoEBudgetW: number;
    poeBalanceW: number;
    poeUtilizationPct: number;
    recommendedMinSwitchesByPoE370W: number;
    recommendedMinSwitchesByPorts24: number;
    recommendedSwitchCount24x370W: number;
  };
  switches: {
    evaluations: SwitchEvaluation[];
    totalSwitchUnits: number;
    totalInstalledPorts: number;
    totalAssignedCameras: number;
    unassignedCameras: number;
    totalInstalledPoEBudgetW: number;
    totalSwitchingCapacityGbps: number;
    recommendedMinSwitchingGbps: number;
  };
  network: {
    rawVideoTrafficMbps: number;
    growthTrafficMbps: number;
    totalEstimatedTrafficMbps: number;
    monitoringTrafficMbps: number;
    totalAggregatedMbps: number;
    uplinkCapacityMbps: number;
    uplinkUtilizationPct: number;
    fiberBackboneRecommended: boolean;
    vlanRecommended: boolean;
  };
  storage: {
    dutyCycle: number;
    dailyStorageGB: number;
    dailyStorageTB: number;
    monthlyStorageTB: number;
    rawRetentionTB: number;
    requiredNetStorageTB: number;
    recommendedDiskCount: number;
    autoRecommendedDiskCount: number;
    isManualDisks: boolean;
    diskCountCappedToBays: boolean;
    usableCapacityTB: number;
    installedDiskBays: number;
    nvrTotalChannels: number;
    nvrTotalIncomingMbps: number;
    nvrBandwidthUtilizationPct: number;
    nvrChannelsOk: boolean;
    nvrBandwidthOk: boolean;
    nvrBaysOk: boolean;
    retentionEstimateWithRecommendedDisksDays: number;
  };
  commercial: {
    materialsCostSubtotal: number;
    equipmentSubtotal: number;
    servicesSubtotal: number;
    effectiveMarginPercent: number;
    baseCost: number;
    marginValue: number;
    priceBeforeDiscount: number;
    discountValue: number;
    finalPrice: number;
  };
  diagnostics: DiagnosticFinding[];
  materials: MaterialItem[];
  formulas: AuditFormula[];
}

export function getEffectiveMaterialMarginPercent(
  commercial: Pick<ProjectRecord['commercial'], 'applyMaterialMargin' | 'marginPercent'>
): number {
  if (commercial.applyMaterialMargin === false) return 0;
  return Math.max(0, Number(commercial.marginPercent) || 0);
}

export function computeSaleUnitPrice(
  unitCost: number,
  commercial: Pick<ProjectRecord['commercial'], 'applyMaterialMargin' | 'marginPercent'>
): number {
  const marginPct = getEffectiveMaterialMarginPercent(commercial);
  return Math.max(0, Number(unitCost) || 0) * (1 + marginPct / 100);
}

export function sanitizeBitrateMbps(raw: number | undefined | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  // Guard against accidental * 128 (1024/8) conversion turning 4 Mbps -> 512 Mbps, 3 -> 384, 6 -> 768, 8 -> 1024
  if (n >= 128 && n <= 4096 && Math.abs(n % 128) < 0.001) {
    return Number((n / 128).toFixed(2));
  }
  return n;
}

export function calculateProject(project: ProjectRecord): ProjectCalculations {
  const { cameraGroups, cabling, switches, network, storage, floorPlan, commercial } = project;
  const cableLossFactor = Math.min(Math.max(network.cableLossPercent, 0), 40) / 100;
  const poeMarginFactor = 1 + Math.max(network.poeMarginPercent, 0) / 100;
  const growthFactor = 1 + Math.max(network.growthMarginPercent, 0) / 100;
  const overheadFactor = 1 + Math.max(network.trafficOverheadPercent, 0) / 100;

  // 1. Cameras & PoE per group
  let totalCameras = 0;
  let poeCameras = 0;
  let individualPowerCameras = 0;
  let totalPdNominalW = 0;
  let totalPseBeforeMarginW = 0;
  let highestSingleCameraPseW = 0;
  let highestSingleCameraPdW = 0;
  let rawVideoTrafficMbps = 0;

  const groupMetrics: GroupPoEMetrics[] = cameraGroups.map((group) => {
    const qty = Math.max(0, Math.round(group.quantity || 0));
    const isPoE = group.powerMethod === 'PoE' || group.powerMethod === 'PoE+';
    const pdW = Math.max(0, group.powerWatts || 0);
    const psePerCamW = isPoE ? pdW / Math.max(0.5, 1 - cableLossFactor) : 0;
    const std = getRequiredPoEStandard(pdW);
    const safeBitrateMbps = sanitizeBitrateMbps(group.bitrateMbps);
    const trafficMbps = qty * Math.max(0, safeBitrateMbps);

    totalCameras += qty;
    rawVideoTrafficMbps += trafficMbps;

    if (isPoE) {
      poeCameras += qty;
      totalPdNominalW += qty * pdW;
      totalPseBeforeMarginW += qty * psePerCamW;
      if (psePerCamW > highestSingleCameraPseW) highestSingleCameraPseW = psePerCamW;
      if (pdW > highestSingleCameraPdW) highestSingleCameraPdW = pdW;
    } else {
      individualPowerCameras += qty;
    }

    return {
      group,
      isPoE,
      pdTotalW: qty * pdW,
      psePerCamW,
      pseTotalW: qty * psePerCamW,
      requiredStandard: std.standard,
      maxPortW: std.maxPortW,
      trafficMbps,
    };
  });

  const highestStd = getRequiredPoEStandard(highestSingleCameraPdW);

  // 2. Structured Cabling
  const isManualCabling = cabling.cablingMode === 'manual';
  const extraPoints = Math.max(0, Math.round(cabling.extraNetworkPoints || 0));
  const autoTotalPoints = totalCameras + extraPoints;
  const totalPoints =
    isManualCabling && cabling.manualTotalPoints !== undefined && cabling.manualTotalPoints > 0
      ? Math.round(cabling.manualTotalPoints)
      : autoTotalPoints;
  const allSheets =
    Array.isArray(floorPlan.sheets) && floorPlan.sheets.length > 0
      ? floorPlan.sheets
      : [{ cables: floorPlan.cables || [], scaleMetersPerPx: floorPlan.scaleMetersPerPx }];
  const allSheetCables = allSheets.flatMap((s) => s.cables || []);
  const hasCalibratedSheet = allSheets.some((s) => Boolean(s.scaleMetersPerPx));
  const smartPlanCopperCables = allSheetCables.filter((c) => c.category !== 'Fibra Óptica');

  let distanceSource: 'smart_plan' | 'custom' | 'average' | 'manual' = 'average';
  let pointDistancesM: number[] = [];

  if (cabling.useSmartPlanDistances && smartPlanCopperCables.length > 0 && hasCalibratedSheet) {
    distanceSource = isManualCabling ? 'manual' : 'smart_plan';
    const mapped = smartPlanCopperCables.map((c) => c.estimatedLengthM);
    // Fill remaining unmapped points with average distance so total stays honest
    while (mapped.length < totalPoints) {
      mapped.push(Math.max(1, cabling.averageDistanceM || 35));
    }
    pointDistancesM = mapped;
  } else if (cabling.customDistancesM && cabling.customDistancesM.length > 0) {
    distanceSource = isManualCabling ? 'manual' : 'custom';
    pointDistancesM = Array.from({ length: totalPoints }, (_, idx) =>
      cabling.customDistancesM[idx] !== undefined
        ? Math.max(1, cabling.customDistancesM[idx])
        : Math.max(1, cabling.averageDistanceM || 35)
    );
  } else {
    distanceSource = isManualCabling ? 'manual' : 'average';
    pointDistancesM = Array.from({ length: totalPoints }, () => Math.max(1, cabling.averageDistanceM || 35));
  }

  const totalSmartPlanCablesM = allSheetCables.reduce((acc, c) => acc + c.estimatedLengthM, 0);
  const autoPermanentCableM = pointDistancesM.reduce((acc, d) => acc + d, 0);
  const maxDistanceM = pointDistancesM.length > 0 ? Math.max(...pointDistancesM) : 0;
  const termPerLinkM = Math.max(0, cabling.terminationAllowanceM || 0) * 2;
  const slackFactor = 1 + Math.max(0, cabling.slackPercent || 0) / 100;
  const autoTotalWithSlackM = (autoPermanentCableM + totalPoints * termPerLinkM) * slackFactor;
  const autoTotalWithSlackRoundedM = roundUpCableMeters(autoTotalWithSlackM);
  const autoBoxes305m = autoTotalWithSlackRoundedM > 0 ? Math.ceil(autoTotalWithSlackRoundedM / 305) : 0;

  const boxes305m = isManualCabling
    ? Math.max(0, Math.round(cabling.manualBoxes305m ?? autoBoxes305m))
    : autoBoxes305m;
  const totalWithSlackRoundedM = isManualCabling
    ? Math.max(0, Math.round(cabling.manualTotalMeters ?? (boxes305m > 0 ? boxes305m * 305 : autoTotalWithSlackRoundedM)))
    : autoTotalWithSlackRoundedM;
  const totalWithSlackM = isManualCabling ? totalWithSlackRoundedM : autoTotalWithSlackM;
  const totalPermanentCableM = isManualCabling ? totalWithSlackRoundedM : autoPermanentCableM;
  const averageEffectiveDistanceM = totalPoints > 0 ? totalPermanentCableM / totalPoints : 0;

  const rj45Connectors = totalPoints > 0 ? Math.ceil(totalPoints * 2 * 1.05) : 0;
  const keystoneJacks = totalPoints;
  const patchPanels24p = totalPoints > 0 ? Math.ceil(totalPoints / 24) : 0;
  const patchCords = totalPoints * 2;
  const exceededPermanentCount = pointDistancesM.filter((d) => d > CABLE_PERMANENT_LIMIT_M).length;
  const exceededChannelCount = pointDistancesM.filter((d) => d > CABLE_CHANNEL_LIMIT_M).length;
  const intermediateSwitchesSuggested =
    exceededPermanentCount > 0 ? Math.ceil(exceededPermanentCount / 8) : 0;
  const fiberRecommended =
    cabling.fiberBackboneNeeded || cabling.racksCount > 1 || exceededPermanentCount > 0 || maxDistanceM > 90;

  // 3. PoE Budget
  const totalCableLossW = Math.max(0, totalPseBeforeMarginW - totalPdNominalW);
  const requiredBudgetWithMarginsW = totalPseBeforeMarginW * poeMarginFactor * growthFactor;
  const installedPoEBudgetW = switches.reduce(
    (acc, s) => acc + Math.max(0, s.poeBudgetW || 0) * Math.max(1, Math.round(s.quantity || 1)),
    0
  );
  const poeBalanceW = installedPoEBudgetW - requiredBudgetWithMarginsW;
  const poeUtilizationPct =
    installedPoEBudgetW > 0 ? (requiredBudgetWithMarginsW / installedPoEBudgetW) * 100 : requiredBudgetWithMarginsW > 0 ? 999 : 0;

  const avgCamPseW = poeCameras > 0 ? totalPseBeforeMarginW / poeCameras : 0;
  const recommendedMinSwitchesByPoE370W =
    requiredBudgetWithMarginsW > 0 ? Math.ceil(requiredBudgetWithMarginsW / 370) : 0;
  const recommendedMinSwitchesByPorts24 =
    totalCameras > 0 ? Math.ceil((totalCameras * growthFactor) / 22) : 0; // reserve 2 ports for uplinks
  const recommendedSwitchCount24x370W = Math.max(
    recommendedMinSwitchesByPoE370W,
    recommendedMinSwitchesByPorts24
  );

  // 4. Network Traffic (computed before switch evaluations so uplink rules are 100% unified)
  const avgBitratePerCamMbps = totalCameras > 0 ? rawVideoTrafficMbps / totalCameras : 0;
  const uplinkCapacityMbps = Math.max(100, network.uplinkSpeedMbps || 1000);
  const growthTrafficMbps = rawVideoTrafficMbps * growthFactor;
  const totalEstimatedTrafficMbps = growthTrafficMbps * overheadFactor;
  const monitoringTrafficMbps =
    Math.max(0, network.monitoringStations || 0) *
    Math.max(0, network.streamsPerStation || 0) *
    Math.max(avgBitratePerCamMbps, 1);
  const totalAggregatedMbps = totalEstimatedTrafficMbps + monitoringTrafficMbps;
  const uplinkUtilizationPct =
    uplinkCapacityMbps > 0 ? (totalAggregatedMbps / uplinkCapacityMbps) * 100 : 999;

  // 5. Switches Evaluation (same PoE loss + margin + growth rule & same uplink reference as global summary)
  let totalSwitchUnits = 0;
  let totalInstalledPorts = 0;
  let totalAssignedCameras = 0;
  let totalSwitchingCapacityGbps = 0;
  const assignedSumPreview = switches.reduce(
    (acc, sw) => acc + Math.max(0, Math.round(sw.assignedCameraCount || 0)),
    0
  );

  const evaluations: SwitchEvaluation[] = switches.map((sw) => {
    const unitCount = Math.max(1, Math.round(sw.quantity || 1));
    const totalPortsForLine = Math.max(0, sw.totalPorts || 0) * unitCount;
    const totalPoEBudgetForLine = Math.max(0, sw.poeBudgetW || 0) * unitCount;
    const totalSwitchingForLine = Math.max(0, sw.switchingCapacityGbps || 0) * unitCount;

    const assigned = Math.max(0, Math.round(sw.assignedCameraCount || 0));
    totalSwitchUnits += unitCount;
    totalAssignedCameras += assigned;
    totalInstalledPorts += totalPortsForLine;
    totalSwitchingCapacityGbps += totalSwitchingForLine;

    const portsRequired = assigned + unitCount; // +1 uplink minimum per switch unit
    const portsAvailable = Math.max(0, totalPortsForLine - assigned);
    const portUtilizationPct = totalPortsForLine > 0 ? (assigned / totalPortsForLine) * 100 : 999;

    // Unified PoE formula: includes cable loss + PoE margin + growth margin
    const estimatedPoELoadW =
      sw.assignedPoELoadOverrideW !== undefined && sw.assignedPoELoadOverrideW > 0
        ? sw.assignedPoELoadOverrideW
        : assigned * avgCamPseW * poeMarginFactor * growthFactor;
    const poeRemainingW = totalPoEBudgetForLine - estimatedPoELoadW;
    const poeUtilizationPct =
      totalPoEBudgetForLine > 0 ? (estimatedPoELoadW / totalPoEBudgetForLine) * 100 : estimatedPoELoadW > 0 ? 999 : 0;

    // Unified Uplink formula: evaluate against the configured global uplink speed and proportional monitoring traffic
    const physicalPortSpeedMbps =
      sw.sfpPlusPorts > 0 ? 10000 : sw.ports2_5G > 0 ? 2500 : sw.sfpPorts > 0 || sw.gigabitPorts > 0 ? 1000 : uplinkCapacityMbps;
    const shareOfMonitoring =
      assignedSumPreview > 0
        ? assigned / assignedSumPreview
        : switches.length > 0
        ? 1 / switches.length
        : 0;
    const trafficMbps =
      assigned * avgBitratePerCamMbps * growthFactor * overheadFactor +
      monitoringTrafficMbps * shareOfMonitoring;
    const swUplinkUtilizationPct =
      uplinkCapacityMbps > 0 ? (trafficMbps / uplinkCapacityMbps) * 100 : 999;

    const requiredSwitchingPerUnit =
      (sw.gigabitPorts * 2 + sw.ports2_5G * 5 + sw.sfpPorts * 2 + sw.sfpPlusPorts * 20) || sw.totalPorts * 2;
    const requiredSwitchingGbps = requiredSwitchingPerUnit * unitCount;
    const switchingOk = totalSwitchingForLine >= requiredSwitchingGbps * 0.8;

    return {
      sw,
      unitCount,
      totalPortsForLine,
      totalPoEBudgetForLine,
      assignedCameras: assigned,
      portsRequired,
      portsAvailable,
      portUtilizationPct,
      estimatedPoELoadW,
      poeRemainingW,
      poeUtilizationPct,
      requiredPortMaxW: highestSingleCameraPseW,
      portPowerOk: poeCameras === 0 || sw.maxWattsPerPort >= highestSingleCameraPdW,
      poeBudgetOk: totalPoEBudgetForLine >= estimatedPoELoadW,
      portsOk: totalPortsForLine >= portsRequired,
      trafficMbps,
      uplinkCapacityMbps,
      physicalPortSpeedMbps,
      uplinkUtilizationPct: swUplinkUtilizationPct,
      requiredSwitchingGbps,
      switchingOk,
    };
  });

  const unassignedCameras = totalCameras - totalAssignedCameras;
  const recommendedMinSwitchingGbps = evaluations.reduce((acc, e) => acc + e.requiredSwitchingGbps, 0);
  const fiberBackboneRecommended = fiberRecommended || totalAggregatedMbps > 700 || cabling.racksCount > 1;
  const vlanRecommended = !network.vlanSegmented && totalCameras >= 8;

  // 6. Storage & NVR
  const dutyCycle =
    storage.recordingMode === 'Contínua'
      ? 1
      : Math.min(100, Math.max(5, storage.motionDutyCyclePercent || 40)) / 100;
  // Formula (decimal SI): bitrate (Mbps) * 86400s / 8 = MB/day; / 1000 = GB/day; / 1000 = TB/day
  const dailyStorageGB = (rawVideoTrafficMbps * 86400 * dutyCycle) / 8000;
  const dailyStorageTB = dailyStorageGB / 1000;
  const monthlyStorageTB = dailyStorageTB * 30;
  const rawRetentionTB = dailyStorageTB * Math.max(1, storage.retentionDays || 30);
  const storageMarginFactor = 1 + Math.max(0, storage.storageMarginPercent || 0) / 100;
  const fsOverheadDivisor = Math.max(0.5, 1 - Math.max(0, storage.filesystemOverheadPercent || 0) / 100);
  const requiredNetStorageTB = (rawRetentionTB * storageMarginFactor) / fsOverheadDivisor;
  const isManualDisks = storage.storageMode === 'manual';
  const nvrCount = Math.max(1, Math.round(storage.nvrCount || 1));
  const installedDiskBays = nvrCount * Math.max(1, storage.nvrBays || 1);
  const autoRecommendedDiskCount = computeRecommendedDiskCount(
    requiredNetStorageTB,
    Math.max(1, storage.diskCapacityTB || 4),
    storage.raidLevel
  );
  const diskCountCappedToBays = !isManualDisks && autoRecommendedDiskCount > installedDiskBays;
  const recommendedDiskCount = isManualDisks
    ? Math.max(0, Math.round(storage.manualDiskCount ?? Math.min(autoRecommendedDiskCount, installedDiskBays)))
    : Math.min(autoRecommendedDiskCount, installedDiskBays);
  const usableCapacityTB = computeRaidUsableTB(
    storage.raidLevel,
    recommendedDiskCount,
    Math.max(1, storage.diskCapacityTB || 4)
  );
  const nvrTotalChannels = nvrCount * Math.max(1, storage.nvrChannels || 1);
  const nvrTotalIncomingMbps = nvrCount * Math.max(1, storage.nvrIncomingMbps || 1);
  const nvrBandwidthUtilizationPct =
    nvrTotalIncomingMbps > 0 ? (totalEstimatedTrafficMbps / nvrTotalIncomingMbps) * 100 : 999;
  const nvrChannelsOk = totalCameras <= nvrTotalChannels;
  const nvrBandwidthOk = totalEstimatedTrafficMbps <= nvrTotalIncomingMbps;
  const nvrBaysOk = isManualDisks
    ? recommendedDiskCount <= installedDiskBays
    : autoRecommendedDiskCount <= installedDiskBays;
  const retentionEstimateWithRecommendedDisksDays =
    dailyStorageTB > 0
      ? (usableCapacityTB * fsOverheadDivisor) / (dailyStorageTB * storageMarginFactor)
      : 0;

  // 7. Commercial Totals (100% user-entered costs; margin applies only to materials/equipment when enabled)
  const effectiveMarginPercent = getEffectiveMaterialMarginPercent(commercial);
  const materialsCostSubtotal = commercial.items.reduce(
    (acc, item) => acc + Math.max(0, item.quantity || 0) * Math.max(0, item.unitPrice || 0),
    0
  );
  const equipmentSubtotal = materialsCostSubtotal * (1 + effectiveMarginPercent / 100);
  const servicesSubtotal =
    Math.max(0, commercial.installationCost || 0) + Math.max(0, commercial.laborCost || 0);
  const baseCost = materialsCostSubtotal + servicesSubtotal;
  const marginValue = equipmentSubtotal - materialsCostSubtotal;
  const priceBeforeDiscount = equipmentSubtotal + servicesSubtotal;
  const discountValue = priceBeforeDiscount * (Math.min(100, Math.max(0, commercial.discountPercent || 0)) / 100);
  const finalPrice = Math.max(0, priceBeforeDiscount - discountValue);

  // 8. Intelligent Diagnostics
  const diagnostics: DiagnosticFinding[] = [];

  if (exceededChannelCount > 0) {
    diagnostics.push({
      id: 'cable-100m',
      severity: 'critical',
      category: 'Cabeamento',
      title: `${exceededChannelCount} ponto(s) ultrapassam o canal Ethernet de 100 m`,
      consequence:
        'Atenuação severa de sinal, perda de pacotes, desconexão intermitente de câmeras e queda de tensão PoE abaixo do mínimo operacional.',
      recommendation:
        'Instalar rack/switch PoE intermediário ou enlace em fibra óptica com conversor/SFP próximo ao setor remoto.',
      fixSuggestion: `Reposicione ou adicione ${intermediateSwitchesSuggested} switch(es) de borda com uplink em fibra óptica.`,
      metric: `Máx: ${formatNumberBR(maxDistanceM, 1)} m`,
    });
  } else if (exceededPermanentCount > 0) {
    diagnostics.push({
      id: 'cable-90m',
      severity: 'warning',
      category: 'Cabeamento',
      title: `${exceededPermanentCount} ponto(s) ultrapassam o enlace permanente de 90 m`,
      consequence:
        'Ao somar patch cords no rack e na ponta da câmera, o canal total pode exceder o limite normativo de 100 m da norma TIA-568 / NBR 14565.',
      recommendation:
        'Validar comprimento real com certificador de cabeamento ou prever switch intermediário/extensor PoE.',
      fixSuggestion: 'Limite cada trecho permanente a até 90 m ou utilize backbone óptico entre setores.',
      metric: `Máx: ${formatNumberBR(maxDistanceM, 1)} m`,
    });
  }

  const externalCameraGroups = cameraGroups.filter((g) => {
    if (g.quantity <= 0) return false;
    const text = `${g.name} ${g.brand} ${g.model}`.toLowerCase();
    return /extern|fachada|per[ií]metr|rua|port[aã]o|p[aá]tio|estacion|muro|poste|jardim|cobertura|ip6[5-8]|\blpr\b/.test(text);
  });
  const hasBulletOrExternal =
    externalCameraGroups.length > 0 ||
    cameraGroups.some((g) => g.quantity > 0 && (g.cameraType === 'Bullet' || g.cameraType === 'PTZ'));

  if (cabling.environment === 'Externa' && cabling.category === 'Cat5e') {
    diagnostics.push({
      id: 'cable-ext-cat5e',
      severity: 'warning',
      category: 'Cabeamento',
      title: 'Cabeamento externo especificado como Cat5e',
      consequence: 'Menor imunidade a ruído e menor capacidade térmica para tráfego PoE+ contínuo em ambientes externos.',
      recommendation: 'Utilizar cabo Cat6 ou Cat6A com capa resistente a UV, dupla capa ou eletroduto externo.',
      fixSuggestion: 'Altere a categoria para Cat6 (Externo / UV ou em eletroduto; blindado se próximo à rede elétrica).',
    });
  } else if (hasBulletOrExternal && cabling.environment !== 'Externa') {
    diagnostics.push({
      id: 'cable-ext-cameras',
      severity: 'warning',
      category: 'Cabeamento',
      title: 'Câmeras externas detectadas com cabeamento definido como "Interna"',
      consequence: 'Cabos de capa interna ressecam com radiação UV, chuva e variação térmica, causando infiltrações e curto no PoE.',
      recommendation:
        'Para trechos expostos (ex.: Bullet/PTZ/LPR externas), especifique cabo UV / dupla capa ou proteção em eletroduto externo.',
      fixSuggestion: 'Atualize o ambiente em Cabeamento & PoE para "Externa" ou preveja eletroduto vedado para os trechos externos.',
      metric: externalCameraGroups.length > 0 ? `${externalCameraGroups.reduce((a, g) => a + g.quantity, 0)} câm. ext.` : 'Bullet/PTZ',
    });
  } else if (cabling.environment === 'Externa') {
    diagnostics.push({
      id: 'cable-ext-uv-check',
      severity: 'info',
      category: 'Cabeamento',
      title: 'Instalação externa: confirmar cabo UV / dupla capa ou eletroduto',
      consequence: 'Mesmo com Cat6/Cat6A, cabos sem proteção contra raios UV e umidade degradam prematuramente em áreas externas.',
      recommendation: 'Adotar cabo externo com capa UV / dupla capa (ou gel) e eletroduto externo com caixas de passagem IP66.',
      fixSuggestion: 'Valide na lista de materiais e junto ao fornecedor se o cabo escolhido possui certificação externa/UV.',
    });
  }

  if (cabling.shielding === 'Blindado (FTP/STP)') {
    diagnostics.push({
      id: 'cable-shield-ground',
      severity: 'info',
      category: 'Cabeamento',
      title: 'Cabeamento blindado requer aterramento técnico',
      consequence: 'Sem aterramento adequado nos patch panels e conectores blindados, a malha pode atuar como antena de ruído.',
      recommendation: 'Garantir conectores/keystones blindados e barra de aterramento no rack com equipotencialização.',
      fixSuggestion: 'Inclua aterramento e conectores RJ45 blindados na lista de implantação.',
    });
  }

  if (poeCameras > 0 && switches.length === 0) {
    diagnostics.push({
      id: 'no-switches',
      severity: 'critical',
      category: 'PoE',
      title: 'Nenhum switch cadastrado para alimentar as câmeras PoE',
      consequence: `Há ${poeCameras} câmeras PoE demandando ${formatNumberBR(requiredBudgetWithMarginsW, 1)} W sem infraestrutura de comutação/alimentação.`,
      recommendation: `Dimensionar ao menos ${Math.max(1, recommendedSwitchCount24x370W)} switch(es) PoE gerenciáveis de 24 portas / 370 W (referência).`,
      fixSuggestion: 'Adicione switches no módulo de Switches e distribua as câmeras.',
      metric: `${formatNumberBR(requiredBudgetWithMarginsW, 0)} W necessários`,
    });
  }

  if (poeCameras > 0 && switches.length > 0 && poeBalanceW < 0) {
    diagnostics.push({
      id: 'poe-budget-short',
      severity: 'critical',
      category: 'PoE',
      title: 'Orçamento PoE total insuficiente para a carga com margens',
      consequence:
        'Desligamento aleatório de câmeras (principalmente à noite ao ligar infravermelho/PTZ) e instabilidade térmica nos switches.',
      recommendation:
        'Substituir por switches de maior orçamento PoE ou adicionar um switch PoE complementar para balancear a carga.',
      fixSuggestion: `Déficit de ${formatNumberBR(Math.abs(poeBalanceW), 1)} W. Eleve a capacidade PoE instalada para no mínimo ${formatIntBR(Math.ceil(requiredBudgetWithMarginsW))} W.`,
      metric: `${formatNumberBR(poeUtilizationPct, 0)}% de uso`,
    });
  } else if (poeCameras > 0 && switches.length > 0 && poeUtilizationPct > 85) {
    diagnostics.push({
      id: 'poe-budget-high',
      severity: 'warning',
      category: 'PoE',
      title: 'Orçamento PoE acima de 85% da capacidade instalada',
      consequence: 'Pouca margem para picos de consumo de IR, aquecedores de domes ou futuras adições de câmeras.',
      recommendation: 'Manter a utilização ideal abaixo de 75%–80% do orçamento nominal do switch.',
      fixSuggestion: 'Rebalanceie câmeras de maior potência ou adicione um switch com orçamento extra.',
      metric: `${formatNumberBR(poeUtilizationPct, 0)}% de uso`,
    });
  }

  evaluations.forEach((ev) => {
    const labelName = ev.unitCount > 1 ? `${ev.unitCount}× ${ev.sw.name}` : ev.sw.name;
    if (!ev.portsOk) {
      diagnostics.push({
        id: `sw-ports-${ev.sw.id}`,
        severity: 'critical',
        category: 'Switches',
        title: `Switch "${labelName}" sem portas suficientes (${ev.assignedCameras}/${ev.totalPortsForLine})`,
        consequence: 'Falta porta para câmeras ou para o enlace de uplink ao backbone/NVR.',
        recommendation: 'Reservar no mínimo 1–2 portas exclusivas por switch para uplink (SFP/SFP+) e margem de expansão.',
        fixSuggestion: `Aumente a quantidade de switches ou reduza a alocação em "${labelName}".`,
        metric: `${ev.assignedCameras}/${ev.totalPortsForLine} portas`,
      });
    }
    if (!ev.portPowerOk) {
      diagnostics.push({
        id: `sw-portw-${ev.sw.id}`,
        severity: 'critical',
        category: 'PoE',
        title: `Potência por porta do switch "${labelName}" inferior à câmera mais exigente`,
        consequence: `Câmera de ${formatNumberBR(highestSingleCameraPdW, 1)} W não inicializará ou sofrerá reset contínuo (porta limitada a ${ev.sw.maxWattsPerPort} W).`,
        recommendation: `Utilizar switch compatível com ${highestStd.standard} ou injetor/fonte dedicada para câmeras PTZ/alta potência.`,
        fixSuggestion: 'Altere para um switch PoE+/PoE++ ou alimente a câmera PTZ com fonte individual.',
        metric: `${ev.sw.maxWattsPerPort} W vs ${formatNumberBR(highestSingleCameraPdW, 1)} W`,
      });
    }
    if (!ev.poeBudgetOk) {
      diagnostics.push({
        id: `sw-poebudget-${ev.sw.id}`,
        severity: 'critical',
        category: 'PoE',
        title: `Orçamento PoE do switch "${labelName}" excedido`,
        consequence: `Carga estimada (c/ margens e expansão) de ${formatNumberBR(ev.estimatedPoELoadW, 1)} W ultrapassa o orçamento de ${formatIntBR(ev.totalPoEBudgetForLine)} W deste conjunto.`,
        recommendation: 'Aumentar a quantidade de switches, redistribuir câmeras ou usar modelo com maior orçamento PoE.',
        fixSuggestion: 'Adicione unidade(s) ou mova parte das câmeras para outro switch com folga de potência.',
        metric: `${formatNumberBR(ev.poeUtilizationPct, 0)}%`,
      });
    }
    if (ev.uplinkUtilizationPct > 85) {
      diagnostics.push({
        id: `sw-uplink-${ev.sw.id}`,
        severity: ev.uplinkUtilizationPct > 100 ? 'critical' : 'warning',
        category: 'Rede',
        title: `Uplink do switch "${labelName}" saturado ou próximo do limite`,
        consequence: 'Perda de quadros (frame drop), atraso em visualização ao vivo e falhas de gravação em cenas de alto movimento.',
        recommendation: 'Migrar o uplink para SFP+ 10 Gbps ou configurar Link Aggregation (LACP).',
        fixSuggestion: 'Selecione velocidade de uplink superior (2,5G / 10G SFP+) ou reduza a quantidade de câmeras neste switch.',
        metric: `${formatNumberBR(ev.uplinkUtilizationPct, 0)}%`,
      });
    }
  });

  if (unassignedCameras > 0 && switches.length > 0) {
    diagnostics.push({
      id: 'unassigned-cams',
      severity: 'warning',
      category: 'Switches',
      title: `${unassignedCameras} câmera(s) ainda não distribuída(s) nos switches`,
      consequence: 'A carga real de portas e energia por switch pode estar subestimada.',
      recommendation: 'Distribuir todas as câmeras do projeto entre os switches cadastrados (ou vincular no Smart Plan).',
      fixSuggestion: 'Ajuste a distribuição no módulo Switches.',
      metric: `${unassignedCameras} pendentes`,
    });
  }

  if (uplinkUtilizationPct > 80) {
    diagnostics.push({
      id: 'backbone-uplink',
      severity: uplinkUtilizationPct > 95 ? 'critical' : 'warning',
      category: 'Rede',
      title: `Tráfego agregado consome ${formatNumberBR(uplinkUtilizationPct, 0)}% da capacidade do uplink principal`,
      consequence: 'Gargalo na comunicação entre switches de borda, switch central e servidor/NVR.',
      recommendation: 'Dimensionar backbone em fibra óptica de 10 Gbps (SFP+) para tráfego agregado acima de 700 Mbps.',
      fixSuggestion: 'Aumente a velocidade do uplink principal para 2,5 Gbps ou 10 Gbps (SFP+).',
      metric: `${formatNumberBR(totalAggregatedMbps, 0)} Mbps`,
    });
  }

  if (vlanRecommended) {
    diagnostics.push({
      id: 'vlan-missing',
      severity: 'warning',
      category: 'Arquitetura',
      title: 'Rede CFTV sem segmentação por VLAN',
      consequence: 'Tráfego de broadcast corporativo interfere nos fluxos de vídeo e expõe câmeras à rede de usuários.',
      recommendation: 'Criar VLAN exclusiva para CFTV com QoS habilitado e regras de firewall restringindo acesso externo.',
      fixSuggestion: 'Ative a segmentação por VLAN no módulo de Rede e confirme switches gerenciáveis.',
    });
  }

  if (!nvrChannelsOk) {
    diagnostics.push({
      id: 'nvr-channels',
      severity: 'critical',
      category: 'Armazenamento',
      title: 'Quantidade de canais do(s) NVR(s) insuficiente',
      consequence: `${totalCameras} câmeras excedem os ${nvrTotalChannels} canais disponíveis no(s) gravador(es).`,
      recommendation: 'Adicionar novo NVR ou migrar para gravador com maior capacidade de canais.',
      fixSuggestion: `Aumente para ${Math.ceil(totalCameras / Math.max(1, storage.nvrChannels))} NVR(s) de ${storage.nvrChannels} canais ou modelo superior.`,
      metric: `${totalCameras}/${nvrTotalChannels} canais`,
    });
  }

  if (!nvrBandwidthOk) {
    diagnostics.push({
      id: 'nvr-bw',
      severity: 'critical',
      category: 'Armazenamento',
      title: 'Largura de banda de entrada do(s) NVR(s) excedida',
      consequence: 'Queda de gravação, travamento do gravador e lacunas na linha do tempo de vídeo.',
      recommendation: 'Distribuir câmeras entre múltiplos NVRs ou selecionar modelo com maior throughput de entrada.',
      fixSuggestion: `Necessário: ${formatNumberBR(totalEstimatedTrafficMbps, 0)} Mbps; instalado: ${formatIntBR(nvrTotalIncomingMbps)} Mbps.`,
      metric: `${formatNumberBR(nvrBandwidthUtilizationPct, 0)}%`,
    });
  }

  if (!nvrBaysOk) {
    const largerSizes = STANDARD_HDD_SIZES_TB.filter((tb) => tb > storage.diskCapacityTB);
    const suggestionSizes =
      largerSizes.length > 0
        ? `Aumentar a capacidade unitária dos discos para opções maiores (${largerSizes
            .slice(0, 3)
            .map((tb) => `${tb} TB`)
            .join(' / ')}) ou adicionar NVR com mais baias.`
        : 'Adicionar outro gravador/NVR com mais baias ou migrar para storage corporativo (RAID dedicado).';
    diagnostics.push({
      id: 'nvr-bays',
      severity: 'critical',
      category: 'Armazenamento',
      title: 'Baias de disco insuficientes para a retenção desejada',
      consequence: `São necessários ${formatDiskAllocation(recommendedDiskCount, storage.diskCapacityTB, nvrCount)} em ${storage.raidLevel}, mas há apenas ${formatIntBR(installedDiskBays)} baia(s) instalada(s)${nvrCount > 1 ? ` no total (${storage.nvrBays}/NVR)` : ''}.`,
      recommendation: suggestionSizes,
      fixSuggestion:
        largerSizes.length > 0
          ? `Selecione discos maiores (${largerSizes.slice(0, 3).map((tb) => `${tb} TB`).join(', ')}) ou aumente a quantidade de baias/NVRs.`
          : 'Adicione mais NVRs ou baias de armazenamento.',
      metric: `${recommendedDiskCount}/${installedDiskBays} baias`,
    });
  }

  if (storage.raidLevel === 'RAID 0') {
    diagnostics.push({
      id: 'raid0-risk',
      severity: 'warning',
      category: 'Armazenamento',
      title: 'RAID 0 não oferece tolerância a falhas',
      consequence: 'A falha de um único disco rígido causa a perda imediata de 100% das gravações.',
      recommendation: 'Para ambientes corporativos/críticos, adotar RAID 1, RAID 5, RAID 6 ou RAID 10.',
      fixSuggestion: 'Selecione RAID 5 ou RAID 6 no módulo de Armazenamento.',
    });
  }

  if (network.growthMarginPercent < 10) {
    diagnostics.push({
      id: 'growth-low',
      severity: 'info',
      category: 'Arquitetura',
      title: 'Margem de expansão futura reduzida (< 10%)',
      consequence: 'Pequenas expansões exigirão troca prematura de switches, cabeamento ou discos.',
      recommendation: 'Projetar com margem de 15% a 25% em portas, orçamento PoE, uplink e armazenamento.',
      fixSuggestion: 'Ajuste a margem de crescimento no módulo de Rede/PoE.',
    });
  }

  if (diagnostics.filter((d) => d.severity === 'critical' || d.severity === 'warning').length === 0 && totalCameras > 0) {
    diagnostics.push({
      id: 'all-ok',
      severity: 'ok',
      category: 'Arquitetura',
      title: 'Projeto tecnicamente equilibrado e dentro dos parâmetros avaliados',
      consequence: 'Cabeamento, orçamento PoE, capacidade dos switches, tráfego e NVR atendem às margens configuradas.',
      recommendation: 'Revise as especificações de catálogo e valide em campo com certificador antes da entrega final.',
      fixSuggestion: 'Pronto para gerar o relatório técnico em PDF e a proposta comercial.',
    });
  }

  // 9. Automatic Bill of Materials (BOM)
  const materials: MaterialItem[] = [];
  let matIdx = 1;
  cameraGroups.forEach((g) => {
    if (g.quantity > 0) {
      const resLabel = g.resolution === 'Personalizada' ? g.customResolution || '' : g.resolution;
      const brandModel = [g.brand, g.model].filter(Boolean).join(' ').trim();
      materials.push({
        id: `mat-${matIdx++}`,
        category: 'Equipamento',
        description: `Câmera IP ${g.cameraType} ${resLabel}${brandModel ? ` — ${brandModel}` : ` (${g.name})`}`,
        unit: 'un',
        quantity: g.quantity,
        specNote: `${g.codec} · ${g.fps} FPS · ${formatNumberBR(sanitizeBitrateMbps(g.bitrateMbps), 1)} Mbps · ${formatNumberBR(g.powerWatts, 1)} W (${g.powerMethod})`,
      });
    }
  });
  switches.forEach((s) => {
    const qty = Math.max(1, Math.round(s.quantity || 1));
    const swSpec = [
      s.managed ? 'Gerenciável' : '',
      `${s.totalPorts}P`,
      s.poeBudgetW > 0 ? `PoE ${formatIntBR(s.poeBudgetW)}W` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const brandModel = [s.brand, s.model].filter(Boolean).join(' ').trim();
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Equipamento',
      description: `Switch ${swSpec}${brandModel ? ` — ${brandModel}` : ''}`,
      unit: 'un',
      quantity: qty,
      specNote: `${s.location || 'Rack'} · ${formatIntBR(s.switchingCapacityGbps)} Gbps · máx ${formatIntBR(s.maxWattsPerPort)} W/porta`,
    });
  });
  if (totalCameras > 0) {
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Equipamento',
      description: `NVR ${storage.nvrChannels} Canais / ${storage.nvrBays} Baias / ${formatIntBR(storage.nvrIncomingMbps)} Mbps`,
      unit: 'un',
      quantity: nvrCount,
      specNote: `Retenção alvo: ${storage.retentionDays} dias (est. ~${formatNumberBR(retentionEstimateWithRecommendedDisksDays, 0)} dias) · ${storage.recordingMode} · ${storage.raidLevel}`,
    });
    if (recommendedDiskCount > 0) {
      materials.push({
        id: `mat-${matIdx++}`,
        category: 'Equipamento',
        description: `HD Surveillance ${storage.diskCapacityTB} TB`,
        unit: 'un',
        quantity: recommendedDiskCount,
        specNote: isManualDisks
          ? `Modo manual · ~${formatNumberBR(retentionEstimateWithRecommendedDisksDays, 0)} dias estimados`
          : `${formatDiskAllocation(recommendedDiskCount, storage.diskCapacityTB, nvrCount)} · Útil ${storage.raidLevel}: ${formatNumberBR(usableCapacityTB, 1)} TB`,
      });
    }
  }
  if (individualPowerCameras > 0) {
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Equipamento',
      description: 'Fonte de Alimentação Individual 12VDC / 24VAC para Câmeras',
      unit: 'un',
      quantity: individualPowerCameras,
      specNote: 'Para câmeras fora da alimentação PoE',
    });
  }
  if (boxes305m > 0) {
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Cabeamento',
      description: `Cabo de Rede ${cabling.category} ${cabling.shielding} (${cabling.environment}) — Caixa 305 m`,
      unit: 'cx',
      quantity: boxes305m,
      specNote: isManualCabling
        ? `Modo manual · Total informado: ${formatIntBR(totalWithSlackRoundedM)} m`
        : `Total estimado c/ sobras: ${formatIntBR(totalWithSlackRoundedM)} m`,
    });
  }
  if (rj45Connectors > 0) {
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Cabeamento',
      description: `Conector RJ45 Macho ${cabling.category}${cabling.shielding === 'Blindado (FTP/STP)' ? ' Blindado' : ''}`,
      unit: 'un',
      quantity: rj45Connectors,
      specNote: '2 por ponto + 5% reserva',
    });
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Cabeamento',
      description: `Keystone Jack RJ45 Fêmea ${cabling.category}`,
      unit: 'un',
      quantity: keystoneJacks,
      specNote: '1 por ponto estruturado',
    });
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Cabeamento',
      description: `Patch Panel 24 Portas ${cabling.category}`,
      unit: 'un',
      quantity: patchPanels24p,
      specNote: 'Distribuição nos racks',
    });
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Cabeamento',
      description: `Patch Cord ${cabling.category}`,
      unit: 'un',
      quantity: patchCords,
      specNote: '2 por ponto (rack + extremidade)',
    });
  }
  if (cabling.racksCount > 0) {
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Infraestrutura',
      description: 'Rack 19" Padrão para Equipamentos de Rede e CFTV',
      unit: 'un',
      quantity: cabling.racksCount,
      specNote: cabling.switchLocations || 'Local definido em projeto',
    });
  }
  if (fiberBackboneRecommended && cabling.racksCount > 1) {
    materials.push({
      id: `mat-${matIdx++}`,
      category: 'Infraestrutura',
      description: 'Enlace Backbone em Fibra Óptica + Par de Transceivers SFP/SFP+',
      unit: 'cj',
      quantity: Math.max(1, cabling.racksCount - 1),
      specNote: 'Interligação entre racks sem limite de 100 m',
    });
  }

  // 10. Auditable Engineering Formulas
  const formulas: AuditFormula[] = [
    {
      module: 'PoE',
      label: 'Potência Nominal PD',
      formula: `Σ (Qtd × W_câmera) = ${groupMetrics.filter((m) => m.isPoE).map((m) => `${m.group.quantity}×${formatNumberBR(m.group.powerWatts, 1)}W`).join(' + ') || '0'}`,
      result: `${formatNumberBR(totalPdNominalW, 1)} W`,
      assumption: 'Somente câmeras alimentadas via PoE/PoE+.',
    },
    {
      module: 'PoE',
      label: 'Potência na Porta (PSE) com Perdas',
      formula: `${formatNumberBR(totalPdNominalW, 1)} ÷ (1 - ${formatNumberBR(network.cableLossPercent, 0)}%)`,
      result: `${formatNumberBR(totalPseBeforeMarginW, 1)} W`,
      assumption: `Perda estimada no cabo de ${formatNumberBR(network.cableLossPercent, 0)}% (referência pior caso 100 m).`,
    },
    {
      module: 'PoE',
      label: 'Orçamento PoE Recomendado',
      formula: `${formatNumberBR(totalPseBeforeMarginW, 1)} × (1 + ${formatNumberBR(network.poeMarginPercent, 0)}%) × (1 + ${formatNumberBR(network.growthMarginPercent, 0)}%)`,
      result: `${formatNumberBR(requiredBudgetWithMarginsW, 1)} W`,
      assumption: `Margem técnica (${formatNumberBR(network.poeMarginPercent, 0)}%) + crescimento (${formatNumberBR(network.growthMarginPercent, 0)}%). Mesma fórmula aplicada aos cards de switches.`,
    },
    {
      module: 'Cabeamento',
      label: isManualCabling ? 'Metragem Total (Modo Manual)' : 'Metragem Total com Sobras',
      formula: isManualCabling
        ? `Informado manualmente: ${formatIntBR(boxes305m)} cx × 305 m / ${formatIntBR(totalWithSlackRoundedM)} m (${formatIntBR(totalPoints)} pts)`
        : `(${formatNumberBR(totalPermanentCableM, 1)} m + ${totalPoints} × ${formatNumberBR(termPerLinkM, 1)} m) × (1 + ${formatNumberBR(cabling.slackPercent, 0)}%)`,
      result: `${formatIntBR(totalWithSlackRoundedM)} m (${formatIntBR(boxes305m)} cx)`,
      assumption: isManualCabling
        ? 'Quantidades manuais sobrescrevem o cálculo automático e refletem na Lista de Materiais, Comercial NDS e PDFs.'
        : `Arredondado p/ cima em metros inteiros · limite permanente 90 m · canal 100 m · fonte: ${distanceSource === 'smart_plan' ? 'Planta Smart Plan' : distanceSource === 'custom' ? 'Distâncias individuais' : 'Média informada'}.`,
    },
    {
      module: 'Rede',
      label: 'Tráfego Total Estimado',
      formula: `${formatNumberBR(rawVideoTrafficMbps, 1)} Mbps × (1 + ${formatNumberBR(network.growthMarginPercent, 0)}%) × (1 + ${formatNumberBR(network.trafficOverheadPercent, 0)}%)`,
      result: `${formatNumberBR(totalEstimatedTrafficMbps, 1)} Mbps`,
      assumption: 'Inclui margem de crescimento e overhead de protocolo/picos I-frame.',
    },
    {
      module: 'Armazenamento',
      label: 'Consumo Diário de Gravação',
      formula: `(${formatNumberBR(rawVideoTrafficMbps, 1)} Mbps × 86.400 s × ${formatNumberBR(dutyCycle * 100, 0)}%) ÷ 8.000.000`,
      result: `${formatNumberBR(dailyStorageTB, 3)} TB/dia (${formatNumberBR(dailyStorageGB, 1)} GB/dia)`,
      assumption: `Base decimal SI (1 TB = 1.000 GB) · Modo: ${storage.recordingMode}.`,
    },
    {
      module: 'Armazenamento',
      label: 'Capacidade Líquida de Retenção',
      formula: `(${formatNumberBR(dailyStorageTB, 3)} × ${storage.retentionDays}d × (1 + ${formatNumberBR(storage.storageMarginPercent, 0)}%)) ÷ (1 - ${formatNumberBR(storage.filesystemOverheadPercent, 0)}%)`,
      result: `${formatNumberBR(requiredNetStorageTB, 2)} TB`,
      assumption: 'Inclui reserva operacional e overhead de sistema de arquivos.',
    },
    {
      module: 'Armazenamento',
      label: `Capacidade Útil (${storage.raidLevel})`,
      formula: `${formatDiskAllocation(recommendedDiskCount, storage.diskCapacityTB, nvrCount)} com redundância ${storage.raidLevel}`,
      result: `${formatNumberBR(usableCapacityTB, 2)} TB úteis`,
      assumption: `Alvo: ${storage.retentionDays} dias · Estimativa real c/ margens: ~${formatNumberBR(retentionEstimateWithRecommendedDisksDays, 0)} dias.`,
    },
  ];

  return {
    cameras: {
      totalCameras,
      poeCameras,
      individualPowerCameras,
      groupMetrics,
      highestSingleCameraPseW,
      highestSingleCameraPdW,
      highestPoEStandard: highestStd.standard,
    },
    cabling: {
      totalPoints,
      distanceSource,
      pointDistancesM,
      averageEffectiveDistanceM,
      maxDistanceM,
      totalPermanentCableM,
      totalWithSlackM,
      totalWithSlackRoundedM,
      boxes305m,
      rj45Connectors,
      keystoneJacks,
      patchPanels24p,
      patchCords,
      exceededPermanentCount,
      exceededChannelCount,
      intermediateSwitchesSuggested,
      fiberRecommended,
      totalSmartPlanCablesM,
    },
    poe: {
      totalPdNominalW,
      totalCableLossW,
      totalPseBeforeMarginW,
      requiredBudgetWithMarginsW,
      installedPoEBudgetW,
      poeBalanceW,
      poeUtilizationPct,
      recommendedMinSwitchesByPoE370W,
      recommendedMinSwitchesByPorts24,
      recommendedSwitchCount24x370W,
    },
    switches: {
      evaluations,
      totalSwitchUnits,
      totalInstalledPorts,
      totalAssignedCameras,
      unassignedCameras,
      totalInstalledPoEBudgetW: installedPoEBudgetW,
      totalSwitchingCapacityGbps,
      recommendedMinSwitchingGbps,
    },
    network: {
      rawVideoTrafficMbps,
      growthTrafficMbps,
      totalEstimatedTrafficMbps,
      monitoringTrafficMbps,
      totalAggregatedMbps,
      uplinkCapacityMbps,
      uplinkUtilizationPct,
      fiberBackboneRecommended,
      vlanRecommended,
    },
    storage: {
      dutyCycle,
      dailyStorageGB,
      dailyStorageTB,
      monthlyStorageTB,
      rawRetentionTB,
      requiredNetStorageTB,
      recommendedDiskCount,
      autoRecommendedDiskCount,
      isManualDisks,
      diskCountCappedToBays,
      usableCapacityTB,
      installedDiskBays,
      nvrTotalChannels,
      nvrTotalIncomingMbps,
      nvrBandwidthUtilizationPct,
      nvrChannelsOk,
      nvrBandwidthOk,
      nvrBaysOk,
      retentionEstimateWithRecommendedDisksDays,
    },
    commercial: {
      materialsCostSubtotal,
      equipmentSubtotal,
      servicesSubtotal,
      effectiveMarginPercent,
      baseCost,
      marginValue,
      priceBeforeDiscount,
      discountValue,
      finalPrice,
    },
    diagnostics,
    materials,
    formulas,
  };
}
