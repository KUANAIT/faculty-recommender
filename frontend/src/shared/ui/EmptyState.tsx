import { SearchX } from "lucide-react";

export function EmptyState({
  title = "Nothing here yet",
  description = "Try adjusting your filters or check back later.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 rounded-full bg-slate-100 p-3">
        <SearchX className="size-6 text-slate-500" />
      </span>
      <h3 className="font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
    </div>
  );
}
