import { useAppSelector } from "@/app/store/hooks";
import { selectCurrentUser } from "@/features/auth";
import { AdminUsersContainer } from "@/features/users/ui";

/** Joins two features: the users list needs to know which row is the signed-in admin. */
export function UsersPage() {
  const user = useAppSelector(selectCurrentUser);
  return <AdminUsersContainer currentUserId={user?.id} />;
}
