import { Bell } from "lucide-react";

export interface NotificationBellProps {
  unreadCount: number;
  open: boolean;
  onToggle: () => void;
}

/**
 * Pure presenter for the header notification center trigger button.
 */
export function NotificationBell({ unreadCount, open, onToggle }: NotificationBellProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Notifications and UI settings"
      aria-expanded={open}
      className={`relative grid size-10 place-items-center rounded-xl border transition ${
        open
          ? "border-teal-300 bg-teal-50 text-teal-800"
          : "border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-slate-900"
      }`}
    >
      <Bell className="size-[18px]" />
      {unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-teal-700 px-1 text-[10px] font-bold text-white">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </button>
  );
}
