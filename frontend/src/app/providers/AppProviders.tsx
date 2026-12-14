import { useEffect, type ReactNode } from "react";
import { Provider } from "react-redux";
import { store } from "@/app/store";
import { fetchCurrentUser } from "@/features/auth";
import { NotificationsContainer } from "@/features/notifications";

function AuthBootstrap({ children }: { children: ReactNode }) {
  useEffect(() => {
    void store.dispatch(fetchCurrentUser());
  }, []);

  return <>{children}</>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <AuthBootstrap>
        {children}
        <NotificationsContainer />
      </AuthBootstrap>
    </Provider>
  );
}
