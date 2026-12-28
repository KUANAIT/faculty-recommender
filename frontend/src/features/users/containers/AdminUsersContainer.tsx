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
import { useConfirm } from "@/shared/ui";
import { readPage, toSearchParams } from "@/shared/utils";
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
    return {
      q: searchParams.get("q") ?? "",
      role: parseRole(searchParams.get("role")),
      page: readPage(searchParams),
      pageSize: PAGE_SIZE,
    };
  }, [searchParams]);

  const load = useAbortableRequest(
    useCallback(() => dispatch(fetchUsers(filters)), [dispatch, filters]),
  );

  const updateFilters = (patch: Partial<UserListParams>, options?: { replace: boolean }) => {
    const next = { ...filters, page: 1, ...patch };
    setSearchParams(
      toSearchParams({ q: next.q, role: next.role, page: next.page > 1 ? next.page : undefined }),
      options,
    );
  };

  const search = useDebouncedSearch(filters.q ?? "", (q) => updateFilters({ q }, { replace: true }));

  const { confirm, dialog } = useConfirm();
  const handleChangeRole = async (user: UserSummary, role: UserRole) => {
    const confirmed = await confirm({
      title: "Change role",
      message: (
        <>
          <strong className="text-slate-900">{user.fullName}</strong> will change from{" "}
          {ROLE_LABELS[user.role]} to {ROLE_LABELS[role]} and will have to sign in again.
        </>
      ),
      confirmLabel: "Change role",
    });
    if (confirmed) void dispatch(changeUserRole({ id: user.id, role }));
  };

  return (
    <>
      <UsersView
        listState={listState}
        filters={filters}
        savingIds={savingIds}
        currentUserId={currentUserId}
        draftQuery={search.draft}
        onDraftChange={search.setDraft}
        onSubmitSearch={search.submit}
        onUpdateFilters={(patch) => updateFilters({ q: search.draft.trim(), ...patch })}
        onChangeRole={(user, role) => void handleChangeRole(user, role)}
        onRetry={load}
      />
      {dialog}
    </>
  );
}
