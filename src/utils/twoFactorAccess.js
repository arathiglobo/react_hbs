import { getUserRole } from "./authSession";

/** Fired on window when the server refuses a request until the authenticator is set up. */
export const AUTHENTICATOR_REQUIRED_EVENT = "hbs:authenticator-required";

/** The reply of the backend's AuthenticatorRequiredFilter. */
export const isAuthenticatorSetupError = (error) =>
  error?.response?.status === 403 && error.response.data?.authenticatorSetupRequired === true;

/**
 * True when this login uses Google Authenticator: every login except a
 * super admin. Same rule as the backend (AgentRoleUtils.canUseAuthenticator),
 * which refuses the setup endpoints otherwise and never asks a super admin for
 * a code.
 *
 * Reads the roles the login holds, not the active one: the Sidebar switches a
 * super admin's active role to "admin" on /adminDashboard.
 */
export function canUseAuthenticator() {
  const roles = getUserRole()
    .split(",")
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
  return roles.length > 0 && !roles.includes("super_admin");
}
