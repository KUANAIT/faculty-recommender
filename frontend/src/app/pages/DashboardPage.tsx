import { useAppSelector } from "@/app/store/hooks";
import { KpiGapContainer } from "@/features/analytics/ui";
import { selectCurrentUser } from "@/features/auth";
import { TopRecommendationsWidgetContainer } from "@/features/recommendations/ui";
import { PageHeader } from "@/shared/ui";

/**
 * App-level page composition combining Auth greeting, Analytics KPI widget, and Recommendations widget.
 * Keeps features isolated from one another while enforcing app -> features -> shared dependency flow.
 */
export function DashboardPage() {
  const user = useAppSelector(selectCurrentUser);

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title={`Good day, ${user?.firstName || "Faculty member"}`}
        description="Here is how your academic portfolio is progressing against your faculty goals."
      />
      <KpiGapContainer />
      <TopRecommendationsWidgetContainer limit={5} />
    </div>
  );
}
