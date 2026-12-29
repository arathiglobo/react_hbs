import React, { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  Card,
  Row,
  Col,
  Spinner,
  Button,
  Badge,
  Alert,
  Form,
} from "react-bootstrap";
import {
  FaUser,
  FaUserShield,
  FaEnvelope,
  FaPhone,
  FaMapMarkerAlt,
  FaGlobe,
  FaBuilding,
  FaIdBadge,
  FaKey,
  FaSignOutAlt,
  FaArrowLeft,
  FaEdit,
} from "react-icons/fa";
import toast from "react-hot-toast";
import axiosInstance from "../../components/AxiosInstance";
import { apiErrorMessage } from "../../utils/apiErrorMessage";
import { clearAuthSession, getUserName, getUserRole, getCurrentActiveRole } from "../../utils/authSession";
import { isAgentLogin } from "../../utils/supplierDisplay";
import TopBar from "../../components/TopBar";
import Sidebar from "../../components/Sidebar";

const ROLE_DASHBOARD = {
  admin: "/adminDashboard",
  agent: "/agentDashboard",
  staff: "/staffDashboard",
  extranet: "/extranetDashboard",
  super_admin: "/superAdminDashboard",
  supplier: "/supplierDashboard",
  dmc: "/dmcDashboard",
  sub_agent: "/agentDashboard",
  sub_user: "/agentDashboard",
};

const ROLE_LABEL = {
  admin: "Administrator",
  agent: "Agent",
  staff: "Staff",
  extranet: "Extranet Partner",
  super_admin: "Super Administrator",
  supplier: "Supplier",
  dmc: "DMC",
  sub_agent: "Sub Agent",
  sub_user: "Sub User",
};

// The boxes of the Company Details card. Which of them this login may change
// comes from the server (profile.editableFields).
const COMPANY_FIELDS = [
  { key: "name", label: "Name" },
  { key: "authorizedPerson", label: "Authorized Person" },
  { key: "address", label: "Address" },
  { key: "website", label: "Website" },
  { key: "mainOffice", label: "Main Office" },
  { key: "mailId", label: "Mail ID", type: "email" },
  { key: "telephone", label: "Telephone", type: "tel" },
  { key: "faxNumber", label: "Fax Number", type: "tel" },
  { key: "mobile", label: "Mobile", type: "tel" },
  { key: "postOffice", label: "Post Office" },
  { key: "markup", label: "Markup" },
];

// The boxes of the Contact card (admin logins).
const CONTACT_FIELDS = [
  { key: "mailId", label: "Email", type: "email", icon: <FaEnvelope className="text-info" /> },
  { key: "mobile", label: "Phone", type: "tel", icon: <FaPhone className="text-success" /> },
  { key: "address", label: "Address", icon: <FaMapMarkerAlt className="text-danger" /> },
  { key: "website", label: "Website", icon: <FaGlobe className="text-primary" /> },
];

const ADMIN_PROFILE_TYPES = ["ADMIN", "SUPER_ADMIN"];

// Restaurant logins have their own profile page, with its own edit form.
const RESTAURANT_ROLE = "restaurant_extranet";

const hasProfileContent = (p) => {
  if (!p || typeof p !== "object") return false;
  return Boolean(
    p.name ||
      p.authorizedPerson ||
      p.address ||
      p.website ||
      p.mainOffice ||
      p.mailId ||
      p.telephone ||
      p.faxNumber ||
      p.mobile ||
      p.postOffice ||
      p.markup
  );
};

const initialsOf = (str) => {
  if (!str) return "?";
  const cleaned = String(str).trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0]?.[0] || "";
  const second = parts[1]?.[0] || "";
  return (first + second).toUpperCase() || cleaned.slice(0, 2).toUpperCase();
};

const Profile = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Mirrors handleLogout in components/TopBar.jsx so the sign-out path
  // stays identical to the TopBar's Logout item.
  const performLogout = async () => {
    try {
      await axiosInstance.post("/auth/logout", {}, { withCredentials: true });
    } catch {
      // Best-effort: still finish the client-side logout if the call fails.
    }
    clearAuthSession();
    // Full navigation so any in-memory app state is dropped, matching the
    // TopBar Logout behaviour exactly.
    window.location.href = "/login";
  };

  const userName = useMemo(() => getUserName(), []);

  const roles = useMemo(
    () =>
      getUserRole()
        .split(",")
        .map((r) => r.trim().toLowerCase())
        .filter(Boolean),
    []
  );

  const currentRole = useMemo(
    () => getCurrentActiveRole().trim().toLowerCase() || roles[0] || "",
    [roles]
  );

  const roleLabel = ROLE_LABEL[currentRole] || (currentRole ? currentRole : "User");
  const backPath = ROLE_DASHBOARD[currentRole] || "/";

  useEffect(() => {
    let cancelled = false;
    const fetchViewProfile = async () => {
      if (!userName || currentRole === RESTAURANT_ROLE) {
        setLoading(false);
        return;
      }
      try {
        // Own profile. (/api/personalProfile/{username} would give a sub-agent
        // or sub-user the main agent's details.)
        const response = await axiosInstance.get("/api/personalProfile");
        if (!cancelled) {
          setProfile(response?.data || null);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Error fetching profile:", err);
          setError("We couldn't load your profile details right now.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchViewProfile();
    return () => {
      cancelled = true;
    };
  }, [userName, currentRole]);

  // Admin logins have no company record: they always get the Contact card,
  // also once its boxes are filled in.
  const editableFields = profile?.editableFields || [];
  const canEdit = editableFields.length > 0;
  const showFullProfile =
    (canEdit || hasProfileContent(profile)) &&
    !ADMIN_PROFILE_TYPES.includes(profile?.profileType);
  const mailIdChanged =
    editing && (form.mailId || "").trim() !== (profile?.mailId || "").trim();

  const startEdit = () => {
    setForm(
      Object.fromEntries(editableFields.map((key) => [key, profile[key] || ""]))
    );
    setCurrentPassword("");
    setSaveError("");
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setCurrentPassword("");
    setSaveError("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaveError("");
    setSaving(true);
    try {
      const response = await axiosInstance.put("/api/personalProfile", {
        ...form,
        ...(mailIdChanged ? { currentPassword } : {}),
      });
      setProfile(response.data);
      cancelEdit();
      toast.success("Profile updated.");
    } catch (err) {
      setSaveError(
        apiErrorMessage(err, "We couldn't save your profile. Please try again.")
      );
    } finally {
      setSaving(false);
    }
  };

  const renderInput = ({ key, label, type = "text" }) => {
    const editable = editing && editableFields.includes(key);
    return (
      <Form.Control
        id={`profile-${key}`}
        type={editable ? type : "text"}
        value={(editable ? form[key] : profile?.[key]) || ""}
        onChange={(e) => {
          const { value } = e.target;
          setForm((prev) => ({ ...prev, [key]: value }));
        }}
        readOnly={!editable}
        disabled={editing && !editable}
        maxLength={editable ? 255 : undefined}
        placeholder={editable ? `Enter ${label.toLowerCase()}` : undefined}
      />
    );
  };

  const editButton = canEdit && !editing && (
    <Button type="button" variant="outline-primary" size="sm" onClick={startEdit}>
      <FaEdit className="me-2" />
      Edit
    </Button>
  );

  // Password box (only when the mail address changes), error and buttons.
  const editFooter = editing && (
    <div className="mt-3">
      {mailIdChanged && (
        <Form.Group controlId="profile-currentPassword" className="mb-3">
          <Form.Label className="fw-semibold">Current Password</Form.Label>
          <Form.Control
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Form.Text>Needed to change your email address.</Form.Text>
        </Form.Group>
      )}
      {saveError && (
        <Alert variant="danger" className="py-2">
          {saveError}
        </Alert>
      )}
      <div className="d-flex justify-content-end gap-2">
        <Button
          type="button"
          variant="outline-secondary"
          size="sm"
          onClick={cancelEdit}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );

  if (currentRole === RESTAURANT_ROLE) {
    return <Navigate to="/restaurant-extranet/profile" replace />;
  }

  return (
    <div className="min-vh-100 bg-light d-flex flex-column">
      <TopBar />

      <div className="d-flex flex-grow-1">
        <Sidebar />

        <main
          className="flex-grow-1 p-3"
          style={{ minWidth: 0, overflowX: "hidden" }}
        >
          <div className="container-fluid mt-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
              <h3 className="fw-bold mb-0">
                <FaUser className="me-2 text-primary" />
                Profile
              </h3>
              <Button
                variant="outline-secondary"
                size="sm"
                onClick={() => navigate(backPath)}
              >
                <FaArrowLeft className="me-2" />
                Back to Dashboard
              </Button>
            </div>

            {loading ? (
              <Card className="shadow-sm border-0 rounded-3">
                <Card.Body className="text-center py-5">
                  <Spinner animation="border" variant="primary" />
                  <div className="mt-3 text-muted">Loading profile…</div>
                </Card.Body>
              </Card>
            ) : (
              <>
                {error && (
                  <Alert variant="warning" className="mb-3">
                    {error}
                  </Alert>
                )}

                {/* Identity header — always shown so admins/staff without a
                    companyProfile record still see meaningful content. */}
                <Card className="shadow-sm border-0 rounded-3 mb-3">
                  <Card.Body className="d-flex align-items-center flex-wrap gap-3">
                    <div
                      className="d-flex align-items-center justify-content-center rounded-circle text-white fw-bold"
                      style={{
                        width: 64,
                        height: 64,
                        background:
                          "linear-gradient(135deg, #F75E00 0%, #ff8a3d 100%)",
                        fontSize: "1.4rem",
                        flexShrink: 0,
                      }}
                    >
                      {initialsOf(profile?.name || userName)}
                    </div>
                    <div className="flex-grow-1">
                      <h4 className="fw-bold mb-1">
                        {profile?.name || userName || "Signed-in User"}
                      </h4>
                      <div className="text-muted small d-flex flex-wrap gap-3 align-items-center">
                        <span>
                          <FaIdBadge className="me-1" />
                          {userName || "—"}
                        </span>
                        <Badge bg="light" text="dark" className="border">
                          <FaUserShield className="me-1" />
                          {roleLabel}
                        </Badge>
                        {roles.length > 1 && (
                          <span className="small text-muted">
                            (Roles: {roles.join(", ")})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="d-flex gap-2 flex-wrap">
                      <Button
                        variant="outline-primary"
                        size="sm"
                        onClick={() => navigate("/change-password")}
                      >
                        <FaKey className="me-2" />
                        Change Password
                      </Button>
                    </div>
                  </Card.Body>
                </Card>

                {showFullProfile ? (
                  <Card className="shadow-sm border-0 rounded-3">
                    <Card.Body className="p-4">
                      <Form onSubmit={handleSave} noValidate>
                        <div className="d-flex justify-content-between align-items-center mb-4">
                          <h5 className="fw-bold mb-0">Company Details</h5>
                          {editButton}
                        </div>
                        <Row className="g-3">
                          {/* The markup tier is ours: agents and their
                              sub-accounts never see it (the backend also
                              leaves it out for them). */}
                          {COMPANY_FIELDS.filter(
                            ({ key }) => key !== "markup" || !isAgentLogin()
                          ).map((field) => (
                            <Col md={6} key={field.key}>
                              <label
                                className="form-label fw-semibold"
                                htmlFor={`profile-${field.key}`}
                              >
                                {field.label}
                              </label>
                              {renderInput(field)}
                            </Col>
                          ))}
                        </Row>
                        {editFooter}
                      </Form>
                    </Card.Body>
                  </Card>
                ) : (
                  /* Admin / super admin logins have no company record: show the
                     account summary, their contact boxes and quick actions. */
                  <>
                    <Row className="g-3 mb-3">
                      <Col md={6}>
                        <Card className="shadow-sm border-0 rounded-3 h-100">
                          <Card.Body>
                            <h6 className="fw-bold mb-3">Account Summary</h6>
                            <KV
                              icon={<FaUser className="text-primary" />}
                              label="Username"
                              value={userName || "—"}
                            />
                            <KV
                              icon={<FaUserShield className="text-warning" />}
                              label="Role"
                              value={roleLabel}
                            />
                            <KV
                              icon={<FaBuilding className="text-secondary" />}
                              label="Access"
                              value={
                                roles.length > 0
                                  ? roles
                                      .map((r) => ROLE_LABEL[r] || r)
                                      .join(", ")
                                  : "—"
                              }
                            />
                          </Card.Body>
                        </Card>
                      </Col>
                      <Col md={6}>
                        <Card className="shadow-sm border-0 rounded-3 h-100">
                          <Card.Body>
                            <Form onSubmit={handleSave} noValidate>
                              <div className="d-flex justify-content-between align-items-center mb-3">
                                <h6 className="fw-bold mb-0">Contact</h6>
                                {editButton}
                              </div>
                              {CONTACT_FIELDS.map((field) =>
                                editing ? (
                                  <div className="mb-2" key={field.key}>
                                    <label
                                      className="form-label small text-muted mb-1"
                                      htmlFor={`profile-${field.key}`}
                                    >
                                      <span className="me-2">{field.icon}</span>
                                      {field.label}
                                    </label>
                                    {renderInput(field)}
                                  </div>
                                ) : (
                                  <KV
                                    key={field.key}
                                    icon={field.icon}
                                    label={field.label}
                                    value={profile?.[field.key]}
                                  />
                                )
                              )}
                              {editFooter}
                            </Form>
                          </Card.Body>
                        </Card>
                      </Col>
                    </Row>

                    <Card className="shadow-sm border-0 rounded-3">
                      <Card.Body>
                        <h6 className="fw-bold mb-3">Quick Actions</h6>
                        <div className="d-flex flex-wrap gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => navigate(backPath)}
                          >
                            <FaArrowLeft className="me-2" />
                            Go to Dashboard
                          </Button>
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() => navigate("/change-password")}
                          >
                            <FaKey className="me-2" />
                            Change Password
                          </Button>
                          <Button
                            variant="outline-secondary"
                            size="sm"
                            onClick={performLogout}
                          >
                            <FaSignOutAlt className="me-2" />
                            Logout
                          </Button>
                        </div>
                      </Card.Body>
                    </Card>
                  </>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

function KV({ icon, label, value }) {
  return (
    <div className="d-flex justify-content-between align-items-start mb-2">
      <div className="text-muted small">
        {icon && <span className="me-2">{icon}</span>}
        {label}
      </div>
      <div
        className="text-end fw-semibold"
        style={{ maxWidth: "60%", wordBreak: "break-word" }}
      >
        {value || "—"}
      </div>
    </div>
  );
}

export default Profile;
