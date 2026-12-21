import Swal from "sweetalert2";
import { clearAuthSession } from "../utils/authSession";

// Thin re-export so every existing call site (TopBar, Profile, Logout,
// the axios interceptor) keeps working unchanged. The actual key list and
// storage mechanism (this tab's sessionStorage — see utils/authSession.js)
// now live in one place instead of being hand-copied in four files.
export const clearAuthStorage = clearAuthSession;

export const showSessionExpiredAlert = () => {
  Swal.fire({
    title: "Session Expired",
    text: "Please log in again.",
    icon: "warning",
    confirmButtonText: "OK",
  }).then(() => {
    clearAuthStorage();
    window.location.href = "/login";
  });
};

// Message the backend sends for an account set Inactive (agent / sub agent):
// JwtAuthenticationFilter on any request, AuthController on token refresh.
export const ACCOUNT_INACTIVE_MESSAGE =
  "Your account is inactive. Please contact the administrator.";

export const isAccountInactiveError = (error) => {
  const message = error?.response?.data?.message;
  return (
    typeof message === "string" &&
    message.startsWith("Your account is inactive")
  );
};

export const showAccountInactiveAlert = () => {
  Swal.fire({
    title: "Account Inactive",
    text: ACCOUNT_INACTIVE_MESSAGE,
    icon: "error",
    confirmButtonText: "OK",
  }).then(() => {
    clearAuthStorage();
    window.location.href = "/login";
  });
};

// Phase 2 company isolation: the backend adds a `code` to its 403 body
// (TenantAccessDeniedException). Only sent when hbs.tenant.enforce=true.
export const TENANT_CODE_PREFIX = "TENANT_";

export const tenantErrorCode = (error) => {
  if (error?.response?.status !== 403) return null;
  const code = error?.response?.data?.code;
  return typeof code === "string" && code.startsWith(TENANT_CODE_PREFIX) ? code : null;
};

// The company is suspended or the login has no company: no screen will work,
// so sign out with the backend's reason (plain text, not HTML).
export const isTenantBlockedCode = (code) =>
  code === "TENANT_SUSPENDED" || code === "TENANT_NOT_LINKED";

export const showTenantBlockedAlert = (message) => {
  Swal.fire({
    title: "Access Unavailable",
    text:
      typeof message === "string" && message
        ? message
        : "Your company's access is not available. Please contact the administrator.",
    icon: "error",
    confirmButtonText: "OK",
  }).then(() => {
    clearAuthStorage();
    window.location.href = "/login";
  });
};
