import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { BookOpenCheck, CheckCircle2 } from "lucide-react";
import { DEPARTMENTS, POSITIONS } from "@/shared/constants";
import type { Position } from "@/shared/types";
import { Button, Field, Input, Select } from "@/shared/ui";

export interface AuthFormSubmitPayload {
  mode: "login" | "register";
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  department: string;
  position: Position;
}

export interface AuthFormViewProps {
  mode: "login" | "register";
  busy: boolean;
  error: string | null;
  fieldErrors: Record<string, string[]>;
  onSubmit: (payload: AuthFormSubmitPayload) => void;
}

function fieldError(errors: Record<string, string[]>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    if (errors[key]?.[0]) return errors[key][0];
  }
  return undefined;
}

/**
 * Pure presenter for login and registration screens.
 */
export function AuthFormView({
  mode,
  busy,
  error,
  fieldErrors,
  onSubmit,
}: AuthFormViewProps) {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    department: DEPARTMENTS[0] as string,
    position: "assistant" as Position,
  });

  const { state } = useLocation();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ mode, ...form });
  };

  return (
    <main className="grid min-h-screen bg-[#f7f8fa] lg:grid-cols-[minmax(0,1.05fr)_minmax(500px,.95fr)]">
      <section className="relative hidden overflow-hidden bg-[#123f3b] p-14 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 size-96 rounded-full border border-white/10" />
        <div className="absolute -right-5 top-16 size-72 rounded-full border border-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-white/10">
            <BookOpenCheck className="size-5" />
          </span>
          <span className="font-semibold">Faculty Recommender</span>
        </div>
        <div className="relative my-auto max-w-xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[.2em] text-teal-200">
            Academic intelligence
          </p>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight">
            Close your KPI gaps with opportunities that matter.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-teal-50/75">
            Discover journals, grants, courses, and conferences selected around your faculty profile
            and academic goals.
          </p>
          <div className="mt-10 grid gap-4 text-sm text-teal-50/90">
            {[
              "Recommendations aligned with your KPI targets",
              "A clear view of progress against faculty norms",
              "One place to track academic opportunities",
            ].map((text) => (
              <div className="flex items-center gap-3" key={text}>
                <CheckCircle2 className="size-5 text-teal-300" />
                {text}
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-teal-100/50">Built for thoughtful academic growth.</p>
      </section>

      <section className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-9 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-teal-700 text-white">
              <BookOpenCheck className="size-5" />
            </span>
            <span className="font-bold text-slate-900">Faculty Recommender</span>
          </div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-teal-700">
            {mode === "login" ? "Welcome back" : "Join your faculty"}
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">
            {mode === "login" ? "Sign in to your account" : "Create your account"}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {mode === "login"
              ? "Continue to your personalized academic dashboard."
              : "Tell us about your role to tailor recommendations."}
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 grid gap-4">
            {mode === "register" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="First name" error={fieldError(fieldErrors, "firstName", "FirstName")}>
                  <Input
                    required
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  />
                </Field>
                <Field label="Last name" error={fieldError(fieldErrors, "lastName", "LastName")}>
                  <Input
                    required
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  />
                </Field>
              </div>
            )}
            <Field label="Email address" error={fieldError(fieldErrors, "email", "Email")}>
              <Input
                required
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Password" error={fieldError(fieldErrors, "password", "Password")}>
              <Input
                required
                minLength={6}
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
            {mode === "register" && (
              <>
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
                      <option key={d}>{d}</option>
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
                      <option value={p.value} key={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}
            <Button className="mt-2 w-full" disabled={busy}>
              {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
            <Link
              className="font-semibold text-teal-700 hover:underline"
              to={mode === "login" ? "/register" : "/login"}
              state={state}
            >
              {mode === "login" ? "Register" : "Sign in"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
