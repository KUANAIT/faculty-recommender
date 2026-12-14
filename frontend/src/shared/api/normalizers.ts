import type {
  DepartmentAnalyticsResponse,
  EvaluationResult,
  Interaction,
  Item,
  KpiGapResponse,
  KpiNorm,
  RecommendationsResponse,
  User,
} from "@/shared/types";

export function normalizeUser(raw: any): User {
  if (!raw) return raw;
  const profile = raw.profile || {};
  const nameParts = (profile.fullName || raw.fullName || "").trim().split(/\s+/);
  const firstName = raw.firstName || nameParts[0] || "";
  const lastName = raw.lastName || nameParts.slice(1).join(" ") || "";

  const kpiHistory = (raw.kpiHistory || []).map((row: any) => ({
    year: row.year,
    values: row.values || {},
    kpis: Object.entries(row.values || {}).map(([name, value]) => ({
      name,
      value: Number(value),
    })),
  }));

  const latestKpis = kpiHistory.length > 0 ? kpiHistory[kpiHistory.length - 1].kpis : [];

  return {
    ...raw,
    profile: {
      fullName: profile.fullName || `${firstName} ${lastName}`.trim(),
      school: profile.school || raw.school || "",
      department: profile.department || raw.department || "",
      position: profile.position || raw.position || "assistant",
      yearsOfExperience: profile.yearsOfExperience ?? raw.yearsOfExperience ?? 0,
      teachingLoadHours: profile.teachingLoadHours ?? raw.teachingLoadHours ?? 0,
      researchAreas: profile.researchAreas || raw.researchAreas || [],
    },
    fullName: profile.fullName || `${firstName} ${lastName}`.trim(),
    firstName,
    lastName,
    department: profile.department || raw.department || "",
    position: profile.position || raw.position || "assistant",
    school: profile.school || raw.school || "",
    yearsOfExperience: profile.yearsOfExperience ?? raw.yearsOfExperience ?? 0,
    teachingLoadHours: profile.teachingLoadHours ?? raw.teachingLoadHours ?? 0,
    researchAreas: profile.researchAreas || raw.researchAreas || [],
    kpiHistory,
    kpis: raw.kpis || latestKpis,
  };
}

export function normalizeItem(raw: any): Item {
  if (!raw) return raw;
  const kpiTargets = raw.kpiTargets || [];
  const kpiImpacts =
    raw.kpiImpacts ||
    kpiTargets.map((t: any) => ({
      name: t.kpi || t.name,
      value: t.expectedGain ?? t.value ?? 0,
    }));

  return {
    ...raw,
    title: raw.title || raw.name,
    kpiTargets,
    kpiImpacts,
    kpis: kpiImpacts.map((k: any) => k.name),
    quartile: raw.journal?.quartile || raw.quartile,
    publisher: raw.journal?.publisher || raw.publisher,
    amount: raw.grant?.fundingAmount ?? raw.amount,
    currency: raw.currency || "$",
    hours: raw.course?.hours ?? raw.hours,
    startDate: raw.conference?.startDate || raw.startDate,
    endDate: raw.endDate,
    location: raw.conference?.location || raw.location,
  };
}

export function normalizeInteraction(raw: any): Interaction {
  if (!raw) return raw;
  const interactionId = raw.interactionId || raw.id;
  const timestamp = raw.timestamp || raw.createdAt;
  const item = raw.item
    ? normalizeItem(raw.item)
    : raw.itemId
      ? normalizeItem({
          id: raw.itemId,
          name: raw.itemName || `Item ${raw.itemId}`,
          type: raw.itemType,
          category: raw.category,
        })
      : undefined;

  return {
    ...raw,
    id: interactionId,
    interactionId,
    timestamp,
    createdAt: timestamp,
    item,
  };
}

export function normalizeKpiGap(raw: any): KpiGapResponse {
  const lines = (raw?.lines || []).map((line: any) => ({
    ...line,
    name: line.description || line.name || line.kpi,
    norm: line.target ?? line.norm ?? 0,
    actual: line.actual ?? 0,
    met: line.met ?? (line.actual ?? 0) >= (line.target ?? line.norm ?? 0),
  }));

  return {
    ...raw,
    lines,
    items: lines,
  };
}

export function normalizeRecommendations(raw: any): RecommendationsResponse {
  return {
    ...raw,
    items: (raw?.items || []).map((rec: any) => ({
      ...rec,
      item: normalizeItem(rec.item),
    })),
  };
}

export function normalizeEvaluation(raw: any): EvaluationResult {
  return {
    ...raw,
    cf: raw?.collaborativeFiltering || raw?.cf,
    popular: raw?.popularBaseline || raw?.popular,
    collaborativeFiltering: raw?.collaborativeFiltering || raw?.cf,
    popularBaseline: raw?.popularBaseline || raw?.popular,
  };
}

export function normalizeDepartmentAnalytics(raw: any): DepartmentAnalyticsResponse {
  const departments = (raw?.departments || []).map((d: any) => {
    const kpis = Object.entries(d.normCompliancePercent || {}).map(([name, share]) => ({
      name,
      share: Number(share),
      meetingNorm: Math.round(((Number(share) || 0) * (d.facultyCount || 0)) / 100),
      total: d.facultyCount,
    }));
    return {
      ...d,
      totalFaculty: d.facultyCount,
      kpis,
    };
  });

  return {
    year: raw?.year,
    university: raw?.university || null,
    departments,
  };
}

export function normalizeKpiNorms(raw: any[]): KpiNorm[] {
  return (raw || []).map((norm: any) => ({
    ...norm,
    values: norm.targets || norm.values || {},
    kpis: Object.entries(norm.targets || norm.values || {}).map(([name, value]) => ({
      name,
      value: Number(value),
    })),
  }));
}
