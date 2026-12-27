import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { useRouteError } from "react-router";
import { Button, Card } from "@/shared/ui";

/** A page chunk that no longer exists: usually a new release replaced it while the tab was open. */
const isChunkError = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|module script failed|Unable to preload/i.test(error.message);

/** errorElement of the page routes: one broken page does not take the menu down with it. */
export function RouteErrorPage() {
  const error = useRouteError();
  const outdated = isChunkError(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="grid min-h-[70vh] place-items-center" data-testid="route-error">
      <Card className="max-w-md p-10 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-red-50 text-red-600">
          <TriangleAlert className="size-7" />
        </span>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          {outdated ? "This page could not be downloaded" : "This page stopped working"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {outdated
            ? "The connection was lost or the application was updated. Reload to get the current version."
            : "Reload the page or open another section from the menu."}
        </p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </Card>
    </div>
  );
}
