import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { NotificationBell } from "../components/NotificationBell";
import { NotificationDrawer } from "../components/NotificationDrawer";
import { ToastStack } from "../components/ToastStack";
import {
  clearHistory,
  dismissToast,
  markAllAsRead,
  markAsRead,
  selectDrawerOpen,
  selectNotifications,
  selectToasts,
  selectUiSettings,
  selectUnreadCount,
  setDrawerOpen,
  toggleDrawer,
  updateSettings,
} from "../model/notificationsSlice";

/**
 * Global toast host wired to Redux notifications state.
 */
export function NotificationsContainer() {
  const dispatch = useFeatureDispatch();
  const toasts = useFeatureSelector(selectToasts);

  return <ToastStack toasts={toasts} onDismiss={(id) => dispatch(dismissToast(id))} />;
}

/**
 * Header trigger and slide-over drawer for notification history and workspace preferences.
 */
export function NotificationCenterContainer() {
  const dispatch = useFeatureDispatch();
  const open = useFeatureSelector(selectDrawerOpen);
  const notifications = useFeatureSelector(selectNotifications);
  const unreadCount = useFeatureSelector(selectUnreadCount);
  const settings = useFeatureSelector(selectUiSettings);

  return (
    <>
      <NotificationBell
        unreadCount={unreadCount}
        open={open}
        onToggle={() => dispatch(toggleDrawer())}
      />
      <NotificationDrawer
        open={open}
        notifications={notifications}
        unreadCount={unreadCount}
        settings={settings}
        onClose={() => dispatch(setDrawerOpen(false))}
        onMarkAsRead={(id) => dispatch(markAsRead(id))}
        onMarkAllRead={() => dispatch(markAllAsRead())}
        onClearHistory={() => dispatch(clearHistory())}
        onUpdateSettings={(patch) => dispatch(updateSettings(patch))}
      />
    </>
  );
}
