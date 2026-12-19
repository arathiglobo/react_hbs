import { ALL_ROLES, NO_ROLE, filterUsers, roleGroups, roleLabel } from "./authenticatorUsers";

const users = [
  { id: 1, userName: "boss", name: "boss", roleNames: ["SUPER_ADMIN"], authenticatorOn: false },
  { id: 2, userName: "admin01", name: "admin01", roleNames: ["ADMIN", "STAFF"], authenticatorOn: true },
  { id: 3, userName: "Agent18", name: "Desert Tours", roleNames: ["agent"], authenticatorOn: true },
  { id: 4, userName: "hotel5", name: "Palm Hotel", roleNames: ["EXTRANET"], authenticatorOn: false },
  { id: 5, userName: "audit", name: null, roleNames: ["AUDITOR"], authenticatorOn: false },
  { id: 6, userName: "norole", name: null, roleNames: null, authenticatorOn: false },
];

const ids = (filters) => filterUsers(users, filters).map((user) => user.id);

test("role buttons: All first, known roles in order, custom roles next, no role last", () => {
  expect(roleGroups(users).map((g) => [g.role, g.count])).toEqual([
    [ALL_ROLES, 6],
    ["SUPER_ADMIN", 1],
    ["ADMIN", 1],
    ["STAFF", 1],
    ["AGENT", 1],
    ["EXTRANET", 1],
    ["AUDITOR", 1],
    [NO_ROLE, 1],
  ]);
});

test("no users: only the All button", () => {
  expect(roleGroups([])).toEqual([{ role: ALL_ROLES, label: "All", count: 0 }]);
});

test("role names read as words", () => {
  expect(roleLabel("SUPER_ADMIN")).toBe("Super Admin");
  expect(roleLabel("EXTRANET")).toBe("Hotel Extranet");
  expect(roleLabel("RESTAURANT_EXTRANET")).toBe("Restaurant Extranet");
  expect(roleLabel("DMC")).toBe("DMC");
});

test("a user with two roles is listed under both", () => {
  expect(ids({ role: "ADMIN" })).toEqual([2]);
  expect(ids({ role: "STAFF" })).toEqual([2]);
});

test("search finds the login username or the name, whatever the case", () => {
  expect(ids({ search: " agent18 " })).toEqual([3]);
  expect(ids({ search: "palm" })).toEqual([4]);
  expect(ids({ role: "ADMIN", search: "palm" })).toEqual([]);
});

test("only users that set the authenticator up", () => {
  expect(ids({ onlySetUp: true })).toEqual([2, 3]);
  expect(ids()).toEqual([1, 2, 3, 4, 5, 6]);
});
