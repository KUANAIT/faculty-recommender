import type { FormEvent } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { parseRole, ROLE_LABELS, USER_ROLES } from "@/shared/constants";
import type {
  AsyncSliceState,
  PagedResult,
  UserListParams,
  UserRole,
  UserSummary,
} from "@/shared/types";
import { AsyncStateBoundary, Badge, Button, Card, Input, PageHeader, Select } from "@/shared/ui";
import { formatDate } from "@/shared/utils";

export interface UsersViewProps {
  listState: AsyncSliceState<PagedResult<UserSummary>>;
  filters: UserListParams;
  savingIds: string[];
  currentUserId?: string;
  draftQuery: string;
  onDraftChange: (value: string) => void;
  onSubmitSearch: () => void;
  onUpdateFilters: (patch: Partial<UserListParams>) => void;
  onChangeRole: (user: UserSummary, role: UserRole) => void;
  onRetry: () => void;
}

const ROLE_TONES = { faculty: "slate", manager: "blue", admin: "teal" } as const;

/** Pure presenter for the user list with role assignment. */
export function UsersView({
  listState,
  filters,
  savingIds,
  currentUserId,
  draftQuery,
  onDraftChange,
  onSubmitSearch,
  onUpdateFilters,
  onChangeRole,
  onRetry,
}: UsersViewProps) {
  const { items, total, page, pageSize } = listState.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const refreshing = listState.status === "loading" && items.length > 0;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmitSearch();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Users and roles"
        description="Assign the role that decides which sections and actions a person can use."
      />
      <Card className="mb-6 p-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-slate-400" />
            <Input
              maxLength={100}
              className="pl-10"
              aria-label="Search users"
              placeholder="Search by name or e-mail"
              value={draftQuery}
              onChange={(e) => onDraftChange(e.target.value)}
            />
          </div>
          <Select
            aria-label="Role filter"
            value={filters.role ?? ""}
            onChange={(e) => onUpdateFilters({ role: parseRole(e.target.value) })}
          >
            <option value="">All roles</option>
            {USER_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
          <Button type="submit">Search</Button>
        </form>
      </Card>

      <AsyncStateBoundary
        status={listState.status}
        refreshing={refreshing}
        error={listState.error}
        onRetry={onRetry}
        isEmpty={items.length === 0}
        emptyTitle="No users found"
        emptyDescription="Clear the role filter or search for another name."
      >
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Last sign-in</th>
                <th className="px-4 py-3">Current role</th>
                <th className="px-4 py-3">Change role</th>
              </tr>
            </thead>
            <tbody>
              {items.map((user) => (
                <tr key={user.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{user.fullName}</p>
                    <p className="text-xs text-slate-400">{user.email}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{user.department || "–"}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {user.lastLoginAt ? formatDate(user.lastLoginAt) : "Never"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={ROLE_TONES[user.role]}>{ROLE_LABELS[user.role]}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {user.id === currentUserId ? (
                      <span className="text-xs text-slate-400">Your account</span>
                    ) : (
                      <Select
                        aria-label={`Role of ${user.fullName}`}
                        value={user.role}
                        disabled={savingIds.includes(user.id)}
                        onChange={(e) => onChangeRole(user, e.target.value as UserRole)}
                      >
                        {USER_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {pages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button
              variant="secondary"
              disabled={page <= 1}
              onClick={() => onUpdateFilters({ page: page - 1 })}
            >
              <ChevronLeft className="size-4" />
              Previous
            </Button>
            <span className="text-sm text-slate-500">
              Page <strong>{page}</strong> of {pages}
            </span>
            <Button
              variant="secondary"
              disabled={page >= pages}
              onClick={() => onUpdateFilters({ page: page + 1 })}
            >
              Next
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </AsyncStateBoundary>
    </div>
  );
}
