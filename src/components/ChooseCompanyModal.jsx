import React, { useEffect, useState } from "react";
import { Button, Form, Modal, Spinner } from "react-bootstrap";
import axiosInstance from "./AxiosInstance";

// SAAS-TENANT-BATCH4A: the server asks for a company only when company isolation
// is on and a platform administrator approves a sign-up. Never shown otherwise.
export const needsCompanyChoice = (err) =>
  err?.response?.data?.code === "TENANT_COMPANY_REQUIRED";

const ChooseCompanyModal = ({ show, busy, onClose, onConfirm, text, confirmLabel = "Approve" }) => {
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState("");
  const [state, setState] = useState("loading");

  useEffect(() => {
    if (!show) return undefined;
    let cancelled = false;
    setCompanyId("");
    setState("loading");
    axiosInstance
      .get("/api/companyProfile?page=0&limit=1000")
      .then((res) => {
        if (cancelled) return;
        setCompanies(Array.isArray(res.data) ? res.data : []);
        setState("ready");
      })
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
    };
  }, [show]);

  return (
    <Modal show={show} onHide={() => !busy && onClose()} centered backdrop="static">
      <Modal.Header closeButton={!busy}>
        <Modal.Title style={{ fontSize: "1rem", fontWeight: 700 }}>Choose Company</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className="text-muted mb-3" style={{ fontSize: "0.85rem" }}>
          {text || "The new login will belong to the company selected here."}
        </p>
        {state === "loading" && <Spinner animation="border" size="sm" />}
        {state === "failed" && (
          <div className="text-danger" style={{ fontSize: "0.85rem" }}>
            The company list could not be loaded. Please close this window and try again.
          </div>
        )}
        {state === "ready" && (
          <Form.Group controlId="signup-company">
            <Form.Label className="fw-semibold" style={{ fontSize: "0.85rem" }}>
              Company <span className="text-danger">*</span>
            </Form.Label>
            <Form.Select value={companyId} onChange={(e) => setCompanyId(e.target.value)} disabled={busy}>
              <option value="">Select company</option>
              {companies.map((c) => (
                <option key={c.companyProfileId} value={c.companyProfileId}>
                  {c.companyName}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" size="sm" onClick={onClose} disabled={busy}>
          Close
        </Button>
        <Button variant="success" size="sm" onClick={() => onConfirm(companyId)} disabled={busy || !companyId}>
          {busy ? <Spinner animation="border" size="sm" /> : confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ChooseCompanyModal;
