import { useState, type ReactNode } from "react";
import { NavLink } from "react-router";
import {
  BarChart3,
  BookOpenCheck,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Cpu,
  Gauge,
  LogOut,
  Menu,
  Settings2,
  Sparkles,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { parseRole, ROLE_LABELS, type Permission } from "@/shared/constants";
import type { User } from "@/shared/types";

const workspaceNav = [
  { to: "/", label: "Dashboard", icon: Gauge, end: true },
  { to: "/recommendations", label: "Recommendations", icon: Sparkles },
  { to: "/catalog", label: "Catalog", icon: BookOpenCheck },
  { to: "/history", label: "My history", icon: Clock3 },
  { to: "/profile", label: "Profile", icon: UserRound },
];

const adminNav: ReadonlyArray<{
  to: string;
  label: string;
  icon: typeof BarChart3;
  permission: Permission;
}> = [
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3, permission: "analytics:view" },
  { to: "/admin/items", label: "Catalog items", icon: Boxes, permission: "items:edit" },
  { to: "/admin/kpi-norms", label: "KPI norms", icon: Settings2, permission: "norms:view" },
  {
    to: "/admin/recommender",
    label: "Recommender",
    icon: Cpu,
    permission: "recommender:manage",
  },
  { to: "/admin/users", label: "Users and roles", icon: UsersRound, permission: "users:manage" },
];

export interface AppShellLayoutProps {
  user: User;
  can: (permission: Permission) => boolean;
  onLogout: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  headerActions?: ReactNode;
  children: ReactNode;
}

/**
 * Pure presentation shell for authenticated routes. Receives user, permissions, and slots via props.
 */
export function AppShellLayout({
  user,
  can,
  onLogout,
  collapsed: controlledCollapsed,
  onToggleCollapsed,
  headerActions,
  children,
}: AppShellLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const collapsed = controlledCollapsed ?? internalCollapsed;
  const toggleCollapsed = onToggleCollapsed ?? (() => setInternalCollapsed((c) => !c));
  const links = [...workspaceNav, ...adminNav.filter((link) => can(link.permission))];
  const role = parseRole(user.role);

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-slate-800">
      {mobileOpen && (
        <button
          className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation overlay"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-[#fbfcfc] transition-all duration-200 ${mobileOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "w-[82px]" : "w-[260px]"} lg:translate-x-0`}
      >
        <div className="flex h-20 items-center gap-3 border-b border-slate-200 px-5">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-700 text-white">
            <BookOpenCheck className="size-5" />
          </div>
          {!collapsed && (
            <div>
              <p className="font-bold tracking-tight text-slate-900">Faculty</p>
              <p className="-mt-0.5 text-xs font-medium text-teal-700">RECOMMENDER</p>
            </div>
          )}
          <button className="ml-auto lg:hidden" onClick={() => setMobileOpen(false)}>
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p
            className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 ${collapsed ? "text-center" : ""}`}
          >
            {collapsed ? "—" : "Workspace"}
          </p>
          <div className="grid gap-1">
            {links.map(({ to, label, icon: Icon }, index) => (
              <div key={to}>
                {index === workspaceNav.length && (
                  <p
                    className={`mb-2 mt-6 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 ${collapsed ? "text-center" : ""}`}
                  >
                    {collapsed ? "—" : "Administration"}
                  </p>
                )}
                <NavLink
                  to={to}
                  end={to === "/"}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${isActive ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`
                  }
                >
                  <Icon className="size-[18px] shrink-0" />
                  {!collapsed && label}
                </NavLink>
              </div>
            ))}
          </div>
        </nav>

        <div className="border-t border-slate-200 p-3">
          {!collapsed && (
            <div className="mb-3 flex items-center gap-3 rounded-xl bg-white p-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">
                {(user.firstName?.[0] || user.fullName?.[0] || user.email[0] || "U").toUpperCase()}
                {(user.lastName?.[0] || "").toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {user.fullName ||
                    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
                    user.email}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {[role && ROLE_LABELS[role], user.department].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
          )}
          <button
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="size-[18px]" />
            {!collapsed && "Sign out"}
          </button>
        </div>

        <button
          onClick={toggleCollapsed}
          className="absolute -right-3 top-24 hidden size-7 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm lg:grid"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
        </button>
      </aside>

      <div
        className={`transition-all duration-200 ${collapsed ? "lg:pl-[82px]" : "lg:pl-[260px]"}`}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-7 lg:px-9">
          <div className="flex items-center gap-3 lg:hidden">
            <button onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu className="size-6" />
            </button>
            <span className="font-bold text-slate-900">Faculty Recommender</span>
          </div>
          <div className="ml-auto flex items-center gap-3">{headerActions}</div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 lg:px-9 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
