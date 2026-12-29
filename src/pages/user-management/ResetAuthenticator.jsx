import React, { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Form, Modal, Pagination, Spinner, Table } from "react-bootstrap";
import { toast } from "react-hot-toast";
import Sidebar from "../../components/Sidebar";
import Topbar from "../../components/TopBar";
import BackButton from "../../components/BackButton";
import axiosInstance from "../../components/AxiosInstance";
import { ALL_ROLES, filterUsers, roleGroups, roleLabel, rolesOf } from "../../utils/authenticatorUsers";
import { formatDateTimeDisplay } from "../../utils/dateUtils";
import { getPaginationItems } from "../../utils/paginationItems";

const PAGE_SIZE = 10;

function AuthenticatorStatus({ user }) {
  if (!user.authenticatorAllowed) {
    return <span className="text-muted small">Not used for this login</span>;
  }
  if (!user.authenticatorOn) {
    return <Badge bg="secondary">Not set up</Badge>;
  }
  return (
    <>
      <Badge bg="success">On</Badge>
      {user.enabledAt && (
        <span className="text-muted small ms-2">since {formatDateTimeDisplay(user.enabledAt)}</span>
      )}
    </>
  );
}

// Super Admin → User Management → Reset Authenticator. For a user who lost the
// phone with their Google Authenticator: pick the login and remove it. At the
// next sign-in the user has to set it up again (AuthenticatorGate).
//   GET  /api/super-admin/authenticators                     → every login
//   POST /api/super-admin/authenticators/reset { username }  → remove it
export default function ResetAuthenticator() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [role, setRole] = useState(ALL_ROLES);
  const [search, setSearch] = useState("");
  const [onlySetUp, setOnlySetUp] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [resetting, setResetting] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await axiosInstance.get("/api/super-admin/authenticators");
      setUsers(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.response?.data?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const groups = useMemo(() => roleGroups(users), [users]);
  const filtered = useMemo(
    () => filterUsers(users, { role, search, onlySetUp }),
    [users, role, search, onlySetUp],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const firstRow = (currentPage - 1) * PAGE_SIZE;
  const pageUsers = filtered.slice(firstRow, firstRow + PAGE_SIZE);

  // Every filter change starts again from page 1.
  const changeFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };
  const chooseRole = changeFilter(setRole);
  const changeSearch = changeFilter(setSearch);
  const changeOnlySetUp = changeFilter(setOnlySetUp);

  const handleReset = async () => {
    setResetting(true);
    try {
      const { data } = await axiosInstance.post("/api/super-admin/authenticators/reset", {
        username: selected.userName,
      });
      setUsers((prev) =>
        prev.map((user) =>
          user.id === selected.id ? { ...user, authenticatorOn: false, enabledAt: null } : user,
        ),
      );
      toast.success(data?.message || "Google Authenticator has been reset");
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to reset Google Authenticator");
      // The list may be out of date, e.g. the user has just switched it off.
      loadUsers();
    } finally {
      setResetting(false);
      setSelected(null);
    }
  };

  return (
    <div className="min-vh-100 bg-light d-flex flex-column">
      <Topbar />
      <div className="d-flex flex-grow-1">
        <Sidebar />
        <main className="flex-grow-1 p-4">
          <Card className="shadow-sm rounded-xl">
            <Card.Header className="d-flex flex-column flex-sm-row gap-2 justify-content-between align-items-stretch align-items-sm-center">
              <span className="d-flex align-items-center gap-2">
                <BackButton fallback="/superAdminDashboard" />
                <span className="fw-semibold">Reset Authenticator</span>
              </span>
              <Form.Group className="hotel-search-bar flex-grow-1 flex-sm-grow-0">
                <Form.Control
                  type="text"
                  placeholder="Search by login username or name..."
                  aria-label="Search by login username or name"
                  className="form-control-modern-sm"
                  value={search}
                  onChange={(e) => changeSearch(e.target.value)}
                />
              </Form.Group>
            </Card.Header>

            <Card.Body className="p-0">
              {error && (
                <div className="alert alert-danger py-2 m-3 mb-0" role="alert">
                  {error}
                </div>
              )}

              <div className="d-flex flex-wrap align-items-center gap-2 p-3">
                {groups.map((group) => (
                  <Button
                    key={group.role}
                    size="sm"
                    variant={group.role === role ? "primary" : "outline-secondary"}
                    aria-pressed={group.role === role}
                    onClick={() => chooseRole(group.role)}
                  >
                    {group.label} ({group.count})
                  </Button>
                ))}
                <Form.Check
                  type="switch"
                  id="only-authenticator-set-up"
                  className="ms-sm-auto"
                  label="Only users with authenticator on"
                  checked={onlySetUp}
                  onChange={(e) => changeOnlySetUp(e.target.checked)}
                />
              </div>

              <Table responsive hover striped className="mb-0 align-middle">
                <thead>
                  <tr>
                    <th style={{ width: 60 }} className="text-center">
                      S/N
                    </th>
                    <th>Login Username</th>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Google Authenticator</th>
                    <th style={{ width: 110 }} className="text-center">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-4">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading users...
                      </td>
                    </tr>
                  ) : pageUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-4">
                        No users found.
                      </td>
                    </tr>
                  ) : (
                    pageUsers.map((user, idx) => (
                      <tr key={user.id}>
                        <td className="text-center">{firstRow + idx + 1}</td>
                        <td className="fw-semibold">{user.userName || "—"}</td>
                        <td>{user.name || "—"}</td>
                        <td>
                          {rolesOf(user).map((userRole) => (
                            <Badge key={userRole} bg="light" text="dark" className="me-1 mb-1 border">
                              {roleLabel(userRole)}
                            </Badge>
                          ))}
                        </td>
                        <td>
                          {user.active === false ? (
                            <Badge bg="secondary">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td>
                          <AuthenticatorStatus user={user} />
                        </td>
                        <td className="text-center">
                          <Button
                            size="sm"
                            variant="outline-danger"
                            disabled={!user.authenticatorAllowed || !user.authenticatorOn}
                            onClick={() => setSelected(user)}
                          >
                            Reset
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>

              <div
                className="d-flex justify-content-between align-items-center p-3 border-top flex-nowrap"
                style={{ overflowX: "auto" }}
              >
                <small className="text-muted text-nowrap me-3">
                  Showing {pageUsers.length} of {filtered.length} users
                </small>
                <Pagination className="mb-0 flex-nowrap">
                  <Pagination.Prev
                    disabled={currentPage === 1}
                    onClick={() => setPage(currentPage - 1)}
                  />
                  {getPaginationItems(totalPages, currentPage).map((item) =>
                    typeof item === "string" ? (
                      <Pagination.Ellipsis key={item} disabled />
                    ) : (
                      <Pagination.Item
                        key={item}
                        active={item === currentPage}
                        onClick={() => setPage(item)}
                      >
                        {item}
                      </Pagination.Item>
                    ),
                  )}
                  <Pagination.Next
                    disabled={currentPage === totalPages}
                    onClick={() => setPage(currentPage + 1)}
                  />
                </Pagination>
              </div>
            </Card.Body>
          </Card>

          <Modal show={!!selected} onHide={() => !resetting && setSelected(null)} centered>
            <Modal.Header closeButton={!resetting}>
              <Modal.Title style={{ fontSize: "1rem" }}>Reset Google Authenticator?</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              {selected && (
                <>
                  <div className="mb-3">
                    <div>
                      <b>Login username:</b> {selected.userName}
                    </div>
                    <div>
                      <b>Name:</b> {selected.name || "—"}
                    </div>
                    <div>
                      <b>Role:</b> {rolesOf(selected).map(roleLabel).join(", ")}
                    </div>
                  </div>
                  <p className="mb-2">
                    The current authenticator will stop working for this login. At the next sign-in
                    the user will be asked to set it up again on a new phone.
                  </p>
                  <p className="mb-0 text-muted small">
                    Make sure the request really came from this user before you continue.
                  </p>
                </>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setSelected(null)} disabled={resetting}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleReset} disabled={resetting}>
                {resetting ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Resetting…
                  </>
                ) : (
                  "Reset authenticator"
                )}
              </Button>
            </Modal.Footer>
          </Modal>
        </main>
      </div>
    </div>
  );
}
