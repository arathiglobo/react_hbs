import { getUserRole } from "./authSession";

/**
 * True when this login may set up Google Authenticator: every login except a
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
