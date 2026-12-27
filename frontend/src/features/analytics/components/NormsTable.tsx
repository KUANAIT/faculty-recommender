import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import type { AsyncSliceState, KpiNorm } from "@/shared/types";
import { AsyncStateBoundary, Button, Card, Input, PageHeader } from "@/shared/ui";
import { formatKpiLabel } from "@/shared/utils";

export interface NormsTableProps {
  normsState: AsyncSliceState<KpiNorm[]>;
  savingPosition: string | null;
  /** Omitted for roles with read-only access. */
  onSave?: (position: string, label: string, targets: Record<string, number>) => void;
  onRetry: () => void;
}

/**
 * Pure presenter for editing position-based KPI target norms.
 */
export function NormsTable({
  normsState,
  savingPosition,
  onSave,
  onRetry,
}: NormsTableProps) {
  const [drafts, setDrafts] = useState<Record<string, Record<string, number>>>({});

  useEffect(() => {
    const next: Record<string, Record<string, number>> = {};
    normsState.data.forEach((norm) => {
      next[String(norm.position)] = { ...(norm.targets || norm.values || {}) };
    });
    setDrafts(next);
  }, [normsState.data]);

  const updateValue = (position: string, key: string, value: number) => {
    setDrafts((prev) => ({
      ...prev,
      [position]: {
        ...(prev[position] || {}),
        [key]: value,
      },
    }));
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="KPI norms"
        description={
          onSave
            ? "Set expected KPI values for each academic position. Changes affect faculty gap calculations."
            : "Expected KPI values for each academic position. Only an administrator can change them."
        }
      />

      <AsyncStateBoundary
        status={normsState.status}
        error={normsState.error}
        onRetry={onRetry}
        isEmpty={normsState.data.length === 0}
        emptyTitle="No KPI norms configured"
      >
        <div className="grid gap-4">
          {normsState.data.map((norm) => {
            const posKey = String(norm.position);
            const title = norm.title || formatKpiLabel(posKey);
            const targets = drafts[posKey] || norm.targets || norm.values || {};

            return (
              <Card className="p-5" key={posKey}>
                <div className="flex flex-col gap-5 lg:flex-row lg:items-end">
                  <div className="lg:w-56">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Position
                    </p>
                    <h2 className="mt-1 font-bold text-slate-900">{title}</h2>
                    {norm.updatedBy && (
                      <p className="mt-1 text-xs text-slate-400">Updated by {norm.updatedBy}</p>
                    )}
                  </div>
                  <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    {Object.entries(targets).map(([key, value]) => (
                      <label className="grid gap-1 text-xs font-semibold text-slate-500" key={key}>
                        {formatKpiLabel(key)}
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={value}
                          disabled={!onSave}
                          onChange={(e) => updateValue(posKey, key, Number(e.target.value))}
                        />
                      </label>
                    ))}
                  </div>
                  {onSave && (
                    <Button
                      disabled={savingPosition === posKey}
                      onClick={() => onSave(posKey, title, targets)}
                    >
                      <Save className="size-4" />
                      {savingPosition === posKey ? "Saving…" : "Save"}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </AsyncStateBoundary>
    </div>
  );
}
