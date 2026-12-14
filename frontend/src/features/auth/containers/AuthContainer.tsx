import { useEffect } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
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
  const navigate = useNavigate();
  const location = useLocation();

  const isAuthenticated = useFeatureSelector(selectIsAuthenticated);
  const authRequest = useFeatureSelector(selectAuthRequest);
  const fieldErrors = useFeatureSelector(selectAuthFieldErrors);

  useEffect(() => {
    dispatch(clearAuthErrors());
  }, [dispatch, mode]);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (payload: AuthFormSubmitPayload) => {
    const action =
      payload.mode === "login"
        ? await dispatch(loginUser({ email: payload.email, password: payload.password }))
        : await dispatch(
            registerUser({
              email: payload.email,
              password: payload.password,
              firstName: payload.firstName,
              lastName: payload.lastName,
              fullName: `${payload.firstName} ${payload.lastName}`.trim(),
              department: payload.department,
              position: payload.position,
            }),
          );

    if (loginUser.fulfilled.match(action) || registerUser.fulfilled.match(action)) {
      const target = (location.state as { from?: string } | null)?.from || "/";
      navigate(target, { replace: true });
    }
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
