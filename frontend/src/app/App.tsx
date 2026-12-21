import { Fragment, Profiler, type ReactNode } from "react";
import { RouterProvider } from "react-router";
import { recordCommit } from "@/shared/utils";
import { AppProviders } from "./providers/AppProviders";
import { router } from "./router";

/** In `bench` builds every React commit is reported to window.__perf (see perfProbe). */
function PerfBoundary({ children }: { children: ReactNode }) {
  return __PERF_BENCH__ ? (
    <Profiler id="app" onRender={recordCommit}>
      {children}
    </Profiler>
  ) : (
    <Fragment>{children}</Fragment>
  );
}

export default function App() {
  return (
    <PerfBoundary>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </PerfBoundary>
  );
}
