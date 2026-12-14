import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type NotificationTone = "success" | "error" | "info";

export interface NotifyPayload {
  message: string;
  type?: NotificationTone;
  category?: string;
  silent?: boolean;
}

export interface NotificationLogItem {
  id: string;
  message: string;
  type: NotificationTone;
  category: string;
  createdAt: string;
  read: boolean;
}

export interface ToastNotification {
  id: string;
  message: string;
  type: NotificationTone;
}

export interface UserUiSettings {
  sidebarCollapsed: boolean;
  defaultRecommendationsLimit: number;
  showInformationalToasts: boolean;
}

export interface NotificationsState {
  toasts: ToastNotification[];
  items: NotificationLogItem[];
  drawerOpen: boolean;
  settings: UserUiSettings;
}

const SETTINGS_STORAGE_KEY = "faculty-recommender-ui-settings";

const defaultSettings: UserUiSettings = {
  sidebarCollapsed: false,
  defaultRecommendationsLimit: 10,
  showInformationalToasts: true,
};

function loadSettings(): UserUiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<UserUiSettings>;
    return {
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      defaultRecommendationsLimit:
        typeof parsed.defaultRecommendationsLimit === "number" &&
        parsed.defaultRecommendationsLimit > 0
          ? parsed.defaultRecommendationsLimit
          : defaultSettings.defaultRecommendationsLimit,
      showInformationalToasts:
        typeof parsed.showInformationalToasts === "boolean"
          ? parsed.showInformationalToasts
          : defaultSettings.showInformationalToasts,
    };
  } catch {
    return defaultSettings;
  }
}

function saveSettings(settings: UserUiSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore storage errors in restricted environments */
  }
}

let sequence = 0;

const initialState: NotificationsState = {
  toasts: [],
  items: [],
  drawerOpen: false,
  settings: loadSettings(),
};

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    notify: {
      reducer(state, action: PayloadAction<NotificationLogItem & { silent?: boolean }>) {
        const { silent, ...entry } = action.payload;
        state.items.unshift(entry);
        if (state.items.length > 50) {
          state.items.length = 50;
        }

        const shouldShowToast =
          !silent && (entry.type === "error" || state.settings.showInformationalToasts);
        if (shouldShowToast) {
          state.toasts.push({
            id: entry.id,
            message: entry.message,
            type: entry.type,
          });
        }
      },
      prepare(payload: NotifyPayload) {
        sequence += 1;
        return {
          payload: {
            id: `ntf-${Date.now()}-${sequence}`,
            message: payload.message,
            type: payload.type ?? "success",
            category: payload.category ?? "System",
            createdAt: new Date().toISOString(),
            read: false,
            silent: payload.silent,
          },
        };
      },
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
    markAsRead(state, action: PayloadAction<string>) {
      const target = state.items.find((item) => item.id === action.payload);
      if (target) target.read = true;
    },
    markAllAsRead(state) {
      state.items.forEach((item) => {
        item.read = true;
      });
    },
    clearHistory(state) {
      state.items = [];
    },
    setDrawerOpen(state, action: PayloadAction<boolean>) {
      state.drawerOpen = action.payload;
    },
    toggleDrawer(state) {
      state.drawerOpen = !state.drawerOpen;
    },
    updateSettings(state, action: PayloadAction<Partial<UserUiSettings>>) {
      state.settings = { ...state.settings, ...action.payload };
      saveSettings(state.settings);
    },
    toggleSidebar(state) {
      state.settings.sidebarCollapsed = !state.settings.sidebarCollapsed;
      saveSettings(state.settings);
    },
  },
});

export const {
  notify,
  dismissToast,
  markAsRead,
  markAllAsRead,
  clearHistory,
  setDrawerOpen,
  toggleDrawer,
  updateSettings,
  toggleSidebar,
} = notificationsSlice.actions;

export const notificationsReducer = notificationsSlice.reducer;

type WithNotifications = { notifications: NotificationsState };

export const selectToasts = (state: WithNotifications) => state.notifications.toasts;
export const selectNotifications = (state: WithNotifications) => state.notifications.items;
export const selectUnreadCount = (state: WithNotifications) =>
  state.notifications.items.filter((item) => !item.read).length;
export const selectDrawerOpen = (state: WithNotifications) => state.notifications.drawerOpen;
export const selectUiSettings = (state: WithNotifications) => state.notifications.settings;
