// Initial (pre-optimisation) formatters: a new Intl object on every call.
import { KPI_LABELS } from "@/shared/constants";
import type { ItemType } from "@/shared/types";

export function formatDate(value?: string): string {
  return value
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(value))
    : "Not specified";
}

export function formatCurrency(value?: number | null): string {
  return value
    ? new Intl.NumberFormat("en", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(value)
    : "Free";
}

export function formatNumber(value?: number | null): string {
  return new Intl.NumberFormat("en").format(value ?? 0);
}

export function formatDeadline(
  value?: string | null,
  options?: { prefix?: string; rollingLabel?: string },
): string {
  const { prefix = "", rollingLabel = "Rolling" } = options ?? {};
  return value ? `${prefix}${formatDate(value)}` : rollingLabel;
}

export function formatType(type: ItemType | string): string {
  return type ? type.charAt(0).toUpperCase() + type.slice(1) : "";
}

export function itemTitle(item: { name?: string; title?: string }): string {
  return item.name || item.title || "Untitled item";
}

export function scorePercent(score: number): number {
  return Math.round(score <= 1 ? score * 100 : score);
}

export function formatKpiLabel(kpi: string): string {
  if (KPI_LABELS[kpi]) return KPI_LABELS[kpi];
  return kpi.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

export function extractErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  return error instanceof Error ? error.message : fallback;
}
