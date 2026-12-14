import { useAppSelector } from "@/app/store/hooks";
import { selectUiSettings } from "@/features/notifications";
import { RecommendationsContainer } from "@/features/recommendations/ui";

/**
 * App-level wrapper passing the user's preferred recommendation page size from Notifications/Settings
 * into Recommendations without introducing direct cross-feature coupling.
 */
export function RecommendationsPage() {
  const settings = useAppSelector(selectUiSettings);

  return <RecommendationsContainer defaultLimit={settings.defaultRecommendationsLimit} />;
}
