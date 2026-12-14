export function Progress({ value, danger = false }: { value: number; danger?: boolean }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full transition-all ${danger ? "bg-red-500" : "bg-teal-600"}`}
        style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
      />
    </div>
  );
}
