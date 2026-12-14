import type { SelectHTMLAttributes } from "react";

export function Select({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`min-h-11 rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-3 focus:ring-teal-600/10 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
