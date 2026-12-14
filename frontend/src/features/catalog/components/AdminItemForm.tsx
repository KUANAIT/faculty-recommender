import { useEffect, useState, type FormEvent } from "react";
import { CATEGORIES, ITEM_TYPES, KPI_OPTIONS, POSITIONS, QUARTILES } from "@/shared/constants";
import type { Item, ItemType, Position, UpsertItemRequest } from "@/shared/types";
import { Button, Field, Input, Select } from "@/shared/ui";

interface AdminItemFormState {
  name: string;
  type: ItemType;
  category: string;
  description: string;
  cost: number;
  deadline: string;
  kpi: string;
  expectedGain: number;
  minPosition: Position | "";
  minYearsOfExperience: number;
  quartile: string;
  publisher: string;
  issn: string;
  reviewWeeks: number;
  openAccess: boolean;
  funder: string;
  fundingAmount: number;
  durationMonths: number;
  provider: string;
  hours: number;
  format: string;
  location: string;
  startDate: string;
  scopusIndexed: boolean;
}

const blankForm: AdminItemFormState = {
  name: "",
  type: "journal",
  category: CATEGORIES[0],
  description: "",
  cost: 0,
  deadline: "",
  kpi: "publications",
  expectedGain: 1,
  minPosition: "",
  minYearsOfExperience: 0,
  quartile: "Q1",
  publisher: "IEEE",
  issn: "",
  reviewWeeks: 12,
  openAccess: false,
  funder: "National Science Foundation",
  fundingAmount: 50000,
  durationMonths: 12,
  provider: "Coursera",
  hours: 36,
  format: "online",
  location: "Online / Hybrid",
  startDate: "",
  scopusIndexed: true,
};

function toInitialState(item: Item | null): AdminItemFormState {
  if (!item) return blankForm;
  const firstTarget = item.kpiTargets?.[0] || { kpi: "publications", expectedGain: 1 };
  const elig = typeof item.eligibility === "object" ? item.eligibility : undefined;

  return {
    name: item.name || item.title || "",
    type: item.type,
    category: item.category || CATEGORIES[0],
    description: item.description || "",
    cost: item.cost ?? 0,
    deadline: item.deadline ? item.deadline.slice(0, 10) : "",
    kpi: firstTarget.kpi || "publications",
    expectedGain: firstTarget.expectedGain ?? 1,
    minPosition: elig?.minPosition || "",
    minYearsOfExperience: elig?.minYearsOfExperience ?? 0,
    quartile: item.journal?.quartile || item.quartile || "Q1",
    publisher: item.journal?.publisher || "IEEE",
    issn: item.journal?.issn || "",
    reviewWeeks: item.journal?.reviewWeeks ?? 12,
    openAccess: item.journal?.openAccess ?? false,
    funder: item.grant?.funder || "National Science Foundation",
    fundingAmount: Number(item.grant?.fundingAmount ?? 50000),
    durationMonths: item.grant?.durationMonths ?? 12,
    provider: item.course?.provider || "Coursera",
    hours: item.course?.hours ?? 36,
    format: item.course?.format || "online",
    location: item.conference?.location || "Online",
    startDate: item.conference?.startDate ? item.conference.startDate.slice(0, 10) : "",
    scopusIndexed: item.conference?.scopusIndexed ?? true,
  };
}

function buildPayload(form: AdminItemFormState): UpsertItemRequest {
  const payload: UpsertItemRequest = {
    name: form.name.trim(),
    type: form.type,
    category: form.category,
    description: form.description.trim() || `${form.name} development opportunity`,
    cost: Number(form.cost) || null,
    deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
    kpiTargets: [
      {
        kpi: form.kpi,
        expectedGain: Number(form.expectedGain) || 1,
      },
    ],
    eligibility:
      form.minPosition || form.minYearsOfExperience > 0
        ? {
            minPosition: form.minPosition || null,
            minYearsOfExperience: Number(form.minYearsOfExperience) || null,
          }
        : null,
  };

  if (form.type === "journal") {
    payload.journal = {
      quartile: form.quartile,
      publisher: form.publisher || "Publisher",
      issn: form.issn || "",
      reviewWeeks: Number(form.reviewWeeks) || 12,
      openAccess: Boolean(form.openAccess),
    };
  } else if (form.type === "grant") {
    payload.grant = {
      funder: form.funder || "Grant Agency",
      fundingAmount: Number(form.fundingAmount) || 10000,
      durationMonths: Number(form.durationMonths) || 12,
    };
  } else if (form.type === "course") {
    payload.course = {
      provider: form.provider || "Training Center",
      hours: Number(form.hours) || 20,
      format: form.format || "online",
    };
  } else if (form.type === "conference") {
    payload.conference = {
      location: form.location || "Online",
      startDate: form.startDate
        ? new Date(form.startDate).toISOString()
        : new Date().toISOString(),
      scopusIndexed: Boolean(form.scopusIndexed),
    };
  }

  return payload;
}

export interface AdminItemFormProps {
  initialItem: Item | null;
  busy: boolean;
  error: string | null;
  fieldErrors: Record<string, string[]>;
  onSubmit: (payload: UpsertItemRequest) => void;
  onCancel: () => void;
}

/**
 * Pure presenter form for creating and editing catalog items.
 */
export function AdminItemForm({
  initialItem,
  busy,
  error,
  fieldErrors,
  onSubmit,
  onCancel,
}: AdminItemFormProps) {
  const [form, setForm] = useState<AdminItemFormState>(() => toInitialState(initialItem));

  useEffect(() => {
    setForm(toInitialState(initialItem));
  }, [initialItem]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(buildPayload(form));
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 md:col-span-2">
          {error}
        </div>
      )}

      <Field label="Name" error={fieldErrors.Name?.[0] || fieldErrors.name?.[0]}>
        <Input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </Field>
      <Field label="Type" error={fieldErrors.Type?.[0] || fieldErrors.type?.[0]}>
        <Select
          className="w-full"
          value={form.type}
          onChange={(e) => setForm({ ...form, type: e.target.value as ItemType })}
        >
          {ITEM_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.value.charAt(0).toUpperCase() + t.value.slice(1)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Category" error={fieldErrors.Category?.[0] || fieldErrors.category?.[0]}>
        <Select
          className="w-full"
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Deadline" error={fieldErrors.Deadline?.[0] || fieldErrors.deadline?.[0]}>
        <Input
          type="date"
          value={form.deadline}
          onChange={(e) => setForm({ ...form, deadline: e.target.value })}
        />
      </Field>

      <Field label="KPI targeted">
        <Select
          className="w-full"
          value={form.kpi}
          onChange={(e) => setForm({ ...form, kpi: e.target.value })}
        >
          {KPI_OPTIONS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Expected KPI gain">
        <Input
          type="number"
          min="0.01"
          step="any"
          value={form.expectedGain}
          onChange={(e) => setForm({ ...form, expectedGain: Number(e.target.value) })}
        />
      </Field>

      {form.type === "journal" && (
        <>
          <Field label="Quartile">
            <Select
              className="w-full"
              value={form.quartile}
              onChange={(e) => setForm({ ...form, quartile: e.target.value })}
            >
              {QUARTILES.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Publisher">
            <Input
              value={form.publisher}
              onChange={(e) => setForm({ ...form, publisher: e.target.value })}
            />
          </Field>
          <Field label="Review time (weeks)">
            <Input
              type="number"
              min="1"
              max="104"
              value={form.reviewWeeks}
              onChange={(e) => setForm({ ...form, reviewWeeks: Number(e.target.value) })}
            />
          </Field>
          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.openAccess}
              onChange={(e) => setForm({ ...form, openAccess: e.target.checked })}
              className="size-4 rounded text-teal-600"
            />
            Open access journal
          </label>
        </>
      )}

      {form.type === "grant" && (
        <>
          <Field label="Funder">
            <Input
              value={form.funder}
              onChange={(e) => setForm({ ...form, funder: e.target.value })}
            />
          </Field>
          <Field label="Funding amount ($)">
            <Input
              type="number"
              min="1"
              step="any"
              value={form.fundingAmount}
              onChange={(e) => setForm({ ...form, fundingAmount: Number(e.target.value) })}
            />
          </Field>
          <Field label="Duration (months)">
            <Input
              type="number"
              min="1"
              max="120"
              value={form.durationMonths}
              onChange={(e) => setForm({ ...form, durationMonths: Number(e.target.value) })}
            />
          </Field>
        </>
      )}

      {form.type === "course" && (
        <>
          <Field label="Provider">
            <Input
              value={form.provider}
              onChange={(e) => setForm({ ...form, provider: e.target.value })}
            />
          </Field>
          <Field label="Duration (hours)">
            <Input
              type="number"
              min="1"
              max="2000"
              value={form.hours}
              onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })}
            />
          </Field>
          <Field label="Format">
            <Select
              className="w-full"
              value={form.format}
              onChange={(e) => setForm({ ...form, format: e.target.value })}
            >
              <option value="online">Online</option>
              <option value="in-person">In-person</option>
              <option value="hybrid">Hybrid</option>
            </Select>
          </Field>
        </>
      )}

      {form.type === "conference" && (
        <>
          <Field label="Location">
            <Input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </Field>
          <Field label="Start date">
            <Input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.scopusIndexed}
              onChange={(e) => setForm({ ...form, scopusIndexed: e.target.checked })}
              className="size-4 rounded text-teal-600"
            />
            Scopus indexed proceedings
          </label>
        </>
      )}

      <Field label="Minimum position required">
        <Select
          className="w-full"
          value={form.minPosition}
          onChange={(e) => setForm({ ...form, minPosition: e.target.value as Position | "" })}
        >
          <option value="">Any position</option>
          {POSITIONS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Cost ($)">
        <Input
          type="number"
          min="0"
          step="any"
          value={form.cost}
          onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })}
        />
      </Field>

      <div className="md:col-span-2">
        <Field
          label="Description"
          error={fieldErrors.Description?.[0] || fieldErrors.description?.[0]}
        >
          <textarea
            className="min-h-24 w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </Field>
      </div>

      <div className="flex items-center justify-end gap-2 md:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : initialItem ? "Save changes" : "Create item"}
        </Button>
      </div>
    </form>
  );
}
