import { KPI_LABELS } from "@/shared/constants";
import type { ItemType } from "@/shared/types";

// Intl formatters are expensive to construct (locale negotiation, pattern compilation).
// One shared instance per format; the baseline variant built a new one on every call.
const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const currencyFormatter = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const numberFormatter = new Intl.NumberFormat("en");

export function formatDate(value?: string): string {
  return value ? dateFormatter.format(new Date(value)) : "Not specified";
}

export function formatCurrency(value?: number | null): string {
  return value ? currencyFormatter.format(value) : "Free";
}

export function formatNumber(value?: number | null): string {
  return numberFormatter.format(value ?? 0);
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
