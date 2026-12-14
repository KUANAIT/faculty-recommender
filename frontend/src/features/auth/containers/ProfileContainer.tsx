import { useEffect } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { PageLoader } from "@/shared/ui";
import { ProfileView } from "../components/ProfileView";
import {
  clearProfileErrors,
  fetchCurrentUser,
  selectCurrentUser,
  selectProfileFieldErrors,
  selectProfileRequest,
  updateUserProfile,
} from "../model/authSlice";

export function ProfileContainer() {
  const dispatch = useFeatureDispatch();
  const user = useFeatureSelector(selectCurrentUser);
  const profileRequest = useFeatureSelector(selectProfileRequest);
  const fieldErrors = useFeatureSelector(selectProfileFieldErrors);

  useEffect(() => {
    dispatch(clearProfileErrors());
    if (user && (!user.kpiHistory || user.kpiHistory.length === 0)) {
      void dispatch(fetchCurrentUser());
    }
  }, [dispatch, user?.id]);

  if (!user) return <PageLoader />;

  return (
    <ProfileView
      user={user}
      busy={profileRequest.status === "loading"}
      error={profileRequest.error}
      fieldErrors={fieldErrors}
      onSubmit={(payload) => void dispatch(updateUserProfile(payload))}
    />
  );
}
