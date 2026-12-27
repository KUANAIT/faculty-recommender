import { ShieldAlert } from "lucide-react";
import { Link } from "react-router";
import { Card } from "./Card";

export function ForbiddenPage() {
  return (
    <div className="grid min-h-[70vh] place-items-center" data-testid="forbidden">
      <Card className="max-w-md p-10 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber-50 text-amber-700">
          <ShieldAlert className="size-7" />
        </span>
        <p className="mt-4 text-sm font-bold text-amber-700">403</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">Access denied</h1>
        <p className="mt-2 text-sm text-slate-500">
          Your role does not include this section. Ask an administrator if you need access.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Back to dashboard
        </Link>
      </Card>
    </div>
  );
}
