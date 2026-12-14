import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, CheckCheck, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Badge, Button, Select } from "@/shared/ui";
import { formatDate } from "@/shared/utils";
import type { NotificationLogItem, UserUiSettings } from "../model/notificationsSlice";

export interface NotificationDrawerProps {
  open: boolean;
  notifications: NotificationLogItem[];
  unreadCount: number;
  settings: UserUiSettings;
  onClose: () => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
  onUpdateSettings: (patch: Partial<UserUiSettings>) => void;
}

/**
 * Pure presenter combining session notification history and user UI preferences.
 */
export function NotificationDrawer({
  open,
  notifications,
  unreadCount,
  settings,
  onClose,
  onMarkAsRead,
  onMarkAllRead,
  onClearHistory,
  onUpdateSettings,
}: NotificationDrawerProps) {
  const [tab, setTab] = useState<"activity" | "settings">("activity");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex justify-end bg-slate-950/30 backdrop-blur-xs">
      <button
        type="button"
        className="flex-1 cursor-default"
        onClick={onClose}
        aria-label="Close notification drawer"
      />
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
        aria-label="Notifications and preferences"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-teal-50 text-teal-700">
              {tab === "activity" ? (
                <Bell className="size-4" />
              ) : (
                <SlidersHorizontal className="size-4" />
              )}
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {tab === "activity" ? "Notification Center" : "Workspace Settings"}
              </h2>
              <p className="text-xs text-slate-500">
                {tab === "activity"
                  ? `${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"}`
                  : "Saved automatically in your browser"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-slate-100 px-5 py-3">
          <button
            type="button"
            onClick={() => setTab("activity")}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
              tab === "activity"
                ? "bg-teal-700 text-white"
                : "bg-slate-100 text-slate-600 hover:text-slate-900"
            }`}
          >
            Activity ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
              tab === "settings"
                ? "bg-teal-700 text-white"
                : "bg-slate-100 text-slate-600 hover:text-slate-900"
            }`}
          >
            Preferences
          </button>
        </div>

        {tab === "activity" ? (
          <>
            {notifications.length > 0 && (
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2.5 text-xs">
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1.5 font-semibold text-teal-700 hover:underline"
                >
                  <CheckCheck className="size-3.5" />
                  Mark all read
                </button>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600"
                >
                  <Trash2 className="size-3.5" />
                  Clear
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5">
              {notifications.length === 0 ? (
                <div className="grid h-full place-items-center text-center">
                  <div>
                    <Bell className="mx-auto mb-3 size-8 text-slate-300" />
                    <p className="text-sm font-semibold text-slate-700">No notifications yet</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Actions across KPIs, catalog, and recommendations will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3">
                  {notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onMarkAsRead(item.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        item.read
                          ? "border-slate-100 bg-white"
                          : "border-teal-200 bg-teal-50/40"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Badge
                          tone={
                            item.type === "error"
                              ? "red"
                              : item.type === "info"
                                ? "blue"
                                : "teal"
                          }
                        >
                          {item.category}
                        </Badge>
                        <span className="text-[11px] text-slate-400">
                          {formatDate(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-700">{item.message}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-800">Popup toast alerts</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Show non-error toast banners for saves, profile updates, and sync events.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.showInformationalToasts}
                onChange={(e) =>
                  onUpdateSettings({ showInformationalToasts: e.target.checked })
                }
                className="mt-1 size-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-800">Compact navigation sidebar</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Collapse the desktop sidebar to icons by default.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.sidebarCollapsed}
                onChange={(e) => onUpdateSettings({ sidebarCollapsed: e.target.checked })}
                className="mt-1 size-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-800">
                Default recommendation count
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Preferred page size on the Recommendations view.
              </p>
              <Select
                className="mt-3 w-full"
                value={settings.defaultRecommendationsLimit}
                onChange={(e) =>
                  onUpdateSettings({ defaultRecommendationsLimit: Number(e.target.value) })
                }
              >
                {[5, 10, 20, 30].map((limit) => (
                  <option key={limit} value={limit}>
                    Show {limit} recommendations
                  </option>
                ))}
              </Select>
            </div>

            <Button variant="secondary" className="w-full" onClick={onClose}>
              Done
            </Button>
          </div>
        )}
      </aside>
    </div>,
    document.body,
  );
}
