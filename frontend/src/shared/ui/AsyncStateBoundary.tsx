import type { ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import type { RequestStatus } from "@/shared/types";
import { Button } from "./Button";
import { Card } from "./Card";
import { EmptyState } from "./EmptyState";
import { PageLoader } from "./Skeleton";

export interface AsyncStateBoundaryProps {
  status: RequestStatus;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  loadingFallback?: ReactNode;
  /** Loading with earlier results at hand: keep them on screen, dimmed, instead of a skeleton. */
  refreshing?: boolean;
  children: ReactNode;
}

/**
 * Uniform async UI wrapper handling loading, error (+ retry), empty, and success states.
 */
export function AsyncStateBoundary({
  status,
  error,
  onRetry,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
  loadingFallback,
  refreshing = false,
  children,
}: AsyncStateBoundaryProps) {
  if (refreshing) {
    return (
      <div aria-busy="true" className="opacity-60 transition-opacity delay-150">
        {children}
      </div>
    );
  }

  if (status === "idle" || status === "loading") {
    return <>{loadingFallback ?? <PageLoader />}</>;
  }

  if (status === "failed") {
    return (
      <Card className="p-8 text-center">
        <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-red-50 text-red-600">
          <AlertCircle className="size-6" />
        </span>
        <h3 className="text-base font-bold text-slate-900">Unable to load data</h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          {error || "An unexpected error occurred while communicating with the server."}
        </p>
        {onRetry && (
          <Button variant="secondary" className="mt-5" onClick={onRetry}>
            <RefreshCw className="size-4" />
            Try again
          </Button>
        )}
      </Card>
    );
  }

  if (isEmpty) {
    return (
      <Card>
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </Card>
    );
  }

  return <>{children}</>;
}
