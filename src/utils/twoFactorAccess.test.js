import { canUseAuthenticator } from "./twoFactorAccess";

/** Sets up the login the way the login and role-picker pages store it. */
function login({ roles = "", active = "" }) {
  sessionStorage.clear();
  if (roles) sessionStorage.setItem("userRole", roles);
  if (active) sessionStorage.setItem("currentActiveRole", active);
}

afterEach(() => sessionStorage.clear());

describe("canUseAuthenticator", () => {
  it.each([
    ["an admin", { roles: "ADMIN" }],
    ["a main agent", { roles: "AGENT" }],
    ["a sub-user that picked its own role", { roles: "SUB_USER,AGENT", active: "SUB_USER" }],
    ["staff", { roles: "STAFF" }],
    ["a hotel extranet login", { roles: "EXTRANET" }],
    ["a restaurant login", { roles: "RESTAURANT_EXTRANET" }],
    ["a supplier", { roles: "SUPPLIER" }],
    ["a DMC", { roles: "DMC" }],
    ["a custom role", { roles: "SALES" }],
  ])("offers it to %s", (_who, session) => {
    login(session);
    expect(canUseAuthenticator()).toBe(true);
  });

  it.each([
    ["a super admin", { roles: "SUPER_ADMIN" }],
    ["a super admin working on the admin dashboard", { roles: "SUPER_ADMIN", active: "admin" }],
    ["a super admin who also holds other roles", { roles: "STAFF,SUPER_ADMIN", active: "STAFF" }],
    ["nobody logged in", {}],
  ])("does not offer it to %s", (_who, session) => {
    login(session);
    expect(canUseAuthenticator()).toBe(false);
  });
});
