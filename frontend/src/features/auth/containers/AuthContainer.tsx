import { useEffect } from "react";
import { Navigate, useLocation } from "react-router";
import { useFeatureDispatch, useFeatureSelector, type ReturnState } from "@/shared/hooks";
import { AuthFormView, type AuthFormSubmitPayload } from "../components/AuthFormView";
import {
  clearAuthErrors,
  loginUser,
  registerUser,
  selectAuthFieldErrors,
  selectAuthRequest,
  selectIsAuthenticated,
} from "../model/authSlice";

export function AuthContainer({ mode }: { mode: "login" | "register" }) {
  const dispatch = useFeatureDispatch();
  const location = useLocation();

  const isAuthenticated = useFeatureSelector(selectIsAuthenticated);
  const authRequest = useFeatureSelector(selectAuthRequest);
  const fieldErrors = useFeatureSelector(selectAuthFieldErrors);

  useEffect(() => {
    dispatch(clearAuthErrors());
  }, [dispatch, mode]);

  if (isAuthenticated) {
    const { from } = (location.state as ReturnState | null) ?? {};
    return <Navigate to={from ?? "/"} replace />;
  }

  // A successful request sets the user, and the redirect above opens the page asked for.
  const handleSubmit = (payload: AuthFormSubmitPayload) => {
    void (payload.mode === "login"
        ? dispatch(loginUser({ email: payload.email, password: payload.password }))
        : dispatch(
            registerUser({
              email: payload.email,
              password: payload.password,
              firstName: payload.firstName,
              lastName: payload.lastName,
              fullName: `${payload.firstName} ${payload.lastName}`.trim(),
              department: payload.department,
              position: payload.position,
            }),
          ));
  };

  return (
    <AuthFormView
      mode={mode}
      busy={authRequest.status === "loading"}
      error={authRequest.error}
      fieldErrors={fieldErrors}
      onSubmit={handleSubmit}
    />
  );
}
