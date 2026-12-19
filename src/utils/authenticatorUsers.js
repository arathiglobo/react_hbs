// Role groups and filtering for Super Admin → Reset Authenticator.

export const ALL_ROLES = "ALL";
export const NO_ROLE = "NO_ROLE";

// Shown in this order; any other (custom) role follows alphabetically.
const ROLE_ORDER = [
  "SUPER_ADMIN",
  "GREAT_ADMIN",
  "ADMIN",
  "STAFF",
  "AGENT",
  "EXTRANET",
  "RESTAURANT_EXTRANET",
  "SUPPLIER",
  "DMC",
];

const ROLE_LABELS = {
  EXTRANET: "Hotel Extranet",
  DMC: "DMC",
  [NO_ROLE]: "No role",
};

/** "SUPER_ADMIN" → "Super Admin" */
export function roleLabel(role) {
  return (
    ROLE_LABELS[role] ||
    role
      .split(/[_\s]+/)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
      .join(" ")
  );
}

/** A user's roles in one spelling; [NO_ROLE] when the login has none. */
export function rolesOf(user) {
  const roles = (user.roleNames || [])
    .map((role) => (role || "").trim().toUpperCase())
    .filter(Boolean);
  return roles.length > 0 ? [...new Set(roles)] : [NO_ROLE];
}

/**
 * The role buttons: "All" first, then one per role in use, with how many users
 * hold it. A user with two roles counts under both.
 */
export function roleGroups(users) {
  const counts = new Map();
  users.forEach((user) =>
    rolesOf(user).forEach((role) => counts.set(role, (counts.get(role) || 0) + 1)),
  );
  const rank = (role) => {
    if (role === NO_ROLE) return ROLE_ORDER.length + 1;
    const index = ROLE_ORDER.indexOf(role);
    return index === -1 ? ROLE_ORDER.length : index;
  };
  const roles = [...counts.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return [
    { role: ALL_ROLES, label: "All", count: users.length },
    ...roles.map((role) => ({ role, label: roleLabel(role), count: counts.get(role) })),
  ];
}

/** Users matching the chosen role, the search text (username or name) and the "set up" switch. */
export function filterUsers(users, { role = ALL_ROLES, search = "", onlySetUp = false } = {}) {
  const text = search.trim().toLowerCase();
  return users.filter(
    (user) =>
      (role === ALL_ROLES || rolesOf(user).includes(role)) &&
      (!onlySetUp || user.authenticatorOn) &&
      (!text ||
        [user.userName, user.name].some((value) => (value || "").toLowerCase().includes(text))),
  );
}
