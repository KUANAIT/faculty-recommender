import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { parseRole, ROLE_LABELS } from "@/shared/constants";
import {
  useAbortableRequest,
  useDebouncedSearch,
  useFeatureDispatch,
  useFeatureSelector,
} from "@/shared/hooks";
import type { UserListParams, UserRole, UserSummary } from "@/shared/types";
import { UsersView } from "../components/UsersView";
import {
  changeUserRole,
  fetchUsers,
  selectSavingUserIds,
  selectUsersList,
} from "../model/usersSlice";

const PAGE_SIZE = 20;

/** Filters and page live in the query string, so a filtered list can be reloaded or shared. */
export function AdminUsersContainer({ currentUserId }: { currentUserId?: string }) {
  const dispatch = useFeatureDispatch();
  const listState = useFeatureSelector(selectUsersList);
  const savingIds = useFeatureSelector(selectSavingUserIds);
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<UserListParams>(() => {
    const page = Number(searchParams.get("page"));
    return {
      q: searchParams.get("q") ?? "",
      role: parseRole(searchParams.get("role")),
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: PAGE_SIZE,
    };
  }, [searchParams]);

  const load = useAbortableRequest(
    useCallback(() => dispatch(fetchUsers(filters)), [dispatch, filters]),
  );

  const updateFilters = (patch: Partial<UserListParams>, options?: { replace: boolean }) => {
    const next = { ...filters, page: 1, ...patch };
    const params = new URLSearchParams();
    if (next.q) params.set("q", next.q);
    if (next.role) params.set("role", next.role);
    if (next.page > 1) params.set("page", String(next.page));
    setSearchParams(params, options);
  };

  const search = useDebouncedSearch(filters.q ?? "", (q) => updateFilters({ q }, { replace: true }));

  const handleChangeRole = (user: UserSummary, role: UserRole) => {
    const question = `Change the role of ${user.fullName} from ${ROLE_LABELS[user.role]} to ${ROLE_LABELS[role]}? They will have to sign in again.`;
    if (window.confirm(question)) void dispatch(changeUserRole({ id: user.id, role }));
  };

  return (
    <UsersView
      listState={listState}
      filters={filters}
      savingIds={savingIds}
      currentUserId={currentUserId}
      draftQuery={search.draft}
      onDraftChange={search.setDraft}
      onSubmitSearch={search.submit}
      onUpdateFilters={(patch) => updateFilters({ q: search.draft.trim(), ...patch })}
      onChangeRole={handleChangeRole}
      onRetry={load}
    />
  );
}
