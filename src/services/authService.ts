import API_ENDPOINTS from "@/config/api";
import { isDashboardRole } from "@/lib/session";
import {
  apiRequest,
  AuthUser,
  clearTokens,
  getRefreshToken,
  setStoredUser,
  setTokens,
} from "./apiClient";

type LoginResponseData = {
  accessToken: string;
  refreshToken: string;
  role: string;
  user: AuthUser;
};

export const loginUser = async (email: string, password: string): Promise<AuthUser> => {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    throw new Error("Email and password are required.");
  }

  const payload = (await apiRequest(API_ENDPOINTS.AUTH.LOGIN, {
    method: "POST",
    body: JSON.stringify({ email: normalizedEmail, password }),
  })) as { data?: LoginResponseData };

  const data = payload?.data;
  if (!data?.accessToken || !data?.user) {
    throw new Error("Login failed: unexpected server response.");
  }

  // Students authenticate successfully against the API but have no dashboard
  // surface. Reject BEFORE persisting anything: no tokens, no cached user and
  // no session-hint cookie are ever written, so there is no session to destroy
  // and no window in which middleware could see a student as signed in.
  if (!isDashboardRole(data.user.role)) {
    throw new Error(
      "Access Denied: The web dashboard is for staff only. Please log in via the UniMate mobile app.",
    );
  }

  // The role is passed through so the middleware session hint is written in the
  // same step as the tokens.
  setTokens(data.accessToken, data.refreshToken, data.user.role);
  setStoredUser(data.user);

  return data.user;
};

export const logoutUser = async (): Promise<void> => {
  try {
    const refreshToken = getRefreshToken();
    await apiRequest(API_ENDPOINTS.AUTH.LOGOUT, {
      method: "POST",
      ...(refreshToken ? { body: JSON.stringify({ refreshToken }) } : {}),
    });
  } catch {
    // Best-effort — always clear local session regardless of network outcome.
  } finally {
    clearTokens();
  }
};

/**
 * Confirms the current session is still valid against the backend.
 * Does not overwrite the cached identity: /auth/me's response shape is
 * role-specific profile data, not the {id,email,role} shape used for routing.
 */
export const validateSession = async (): Promise<boolean> => {
  try {
    await apiRequest(API_ENDPOINTS.AUTH.ME, { method: "GET" });
    return true;
  } catch {
    return false;
  }
};

export const changePassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<{ message: string }> => {
  return (await apiRequest(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  })) as { message: string };
};
