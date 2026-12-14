import { useEffect } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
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
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const authRequest = useAppSelector(selectAuthRequest);
  const fieldErrors = useAppSelector(selectAuthFieldErrors);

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
