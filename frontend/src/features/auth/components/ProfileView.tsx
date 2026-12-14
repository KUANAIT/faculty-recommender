import { useEffect, useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import { DEPARTMENTS, POSITIONS } from "@/shared/constants";
import type { Position, UpdateUserRequest, User } from "@/shared/types";
import { Button, Card, Field, Input, PageHeader, Select } from "@/shared/ui";

export interface ProfileViewProps {
  user: User;
  busy: boolean;
  error: string | null;
  fieldErrors: Record<string, string[]>;
  onSubmit: (payload: UpdateUserRequest) => void;
}

function fieldError(errors: Record<string, string[]>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    if (errors[key]?.[0]) return errors[key][0];
  }
  return undefined;
}

/**
 * Pure presenter for editing faculty profile details and inspecting yearly KPI history.
 */
export function ProfileView({
  user,
  busy,
  error,
  fieldErrors,
  onSubmit,
}: ProfileViewProps) {
  const [form, setForm] = useState({
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    department: user.department || (DEPARTMENTS[0] as string),
    position: (user.position || "assistant") as Position,
    yearsOfExperience: user.yearsOfExperience ?? 1,
    teachingLoadHours: user.teachingLoadHours ?? 400,
  });

  useEffect(() => {
    setForm({
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      department: user.department || (DEPARTMENTS[0] as string),
      position: (user.position || "assistant") as Position,
      yearsOfExperience: user.yearsOfExperience ?? 1,
      teachingLoadHours: user.teachingLoadHours ?? 400,
    });
  }, [user]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      fullName: `${form.firstName} ${form.lastName}`.trim(),
      department: form.department,
      position: form.position,
      yearsOfExperience: Number(form.yearsOfExperience),
      teachingLoadHours: Number(form.teachingLoadHours),
    });
  };

  const history = user.kpiHistory || [];
  const kpis = Array.from(new Set(history.flatMap((row) => Object.keys(row.values || {}))));

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description="Keep your faculty details accurate for better recommendations."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
        <Card className="p-6">
          <h2 className="font-bold text-slate-900">Personal details</h2>
          <p className="mt-1 text-sm text-slate-500">
            Used to match relevant norms and opportunities.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" error={fieldError(fieldErrors, "firstName", "FirstName")}>
                <Input
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                />
              </Field>
              <Field label="Last name" error={fieldError(fieldErrors, "lastName", "LastName")}>
                <Input
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Email address">
              <Input value={user.email || ""} disabled />
            </Field>
            {user.school && (
              <Field label="School">
                <Input value={user.school} disabled />
              </Field>
            )}
            <Field
              label="Department"
              error={fieldError(fieldErrors, "department", "Department")}
            >
              <Select
                className="w-full"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Academic position"
              error={fieldError(fieldErrors, "position", "Position")}
            >
              <Select
                className="w-full"
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value as Position })}
              >
                {POSITIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Experience (years)"
                error={fieldError(fieldErrors, "yearsOfExperience", "YearsOfExperience")}
              >
                <Input
                  type="number"
                  min="0"
                  max="60"
                  value={form.yearsOfExperience}
                  onChange={(e) =>
                    setForm({ ...form, yearsOfExperience: Number(e.target.value) })
                  }
                />
              </Field>
              <Field
                label="Teaching load (hours)"
                error={fieldError(fieldErrors, "teachingLoadHours", "TeachingLoadHours")}
              >
                <Input
                  type="number"
                  min="0"
                  max="2000"
                  value={form.teachingLoadHours}
                  onChange={(e) =>
                    setForm({ ...form, teachingLoadHours: Number(e.target.value) })
                  }
                />
              </Field>
            </div>
            <Button className="mt-2" disabled={busy}>
              <Save className="size-4" />
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </form>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 p-6">
            <h2 className="font-bold text-slate-900">KPI history by year</h2>
            <p className="mt-1 text-sm text-slate-500">
              Your recorded academic performance over time.
            </p>
          </div>
          {history.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-6 py-3">Year</th>
                    {kpis.map((k) => (
                      <th className="px-6 py-3" key={k}>
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((row) => (
                    <tr key={row.year}>
                      <td className="px-6 py-4 font-bold text-slate-900">{row.year}</td>
                      {kpis.map((k) => (
                        <td className="px-6 py-4 text-slate-600" key={k}>
                          {row.values?.[k] ?? "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-10 text-center text-sm text-slate-400">
              No KPI history is available yet.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
