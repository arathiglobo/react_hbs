import React, { useEffect, useState } from "react";
import { Button, Form, Modal, Spinner } from "react-bootstrap";
import axiosInstance from "./AxiosInstance";

// SAAS-TENANT-BATCH4A: the server asks for a company only when company isolation
// is on and a platform administrator approves a sign-up. Never shown otherwise.
export const needsCompanyChoice = (err) =>
  err?.response?.data?.code === "TENANT_COMPANY_REQUIRED";

// SAAS-SIGNUP-PICK-MASTERS (owner decision D-2): with mastersFor given (agent sign-ups), the window also asks for the
// chosen company's markup plan and agent category when the server says it must ("required"). Without it, or while
// the server's switch is off, the window is exactly as before.
// const ChooseCompanyModal = ({ show, busy, onClose, onConfirm, text, confirmLabel = "Approve" }) => {
const ChooseCompanyModal = ({ show, busy, onClose, onConfirm, text, confirmLabel = "Approve", mastersFor }) => {
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState("");
  const [state, setState] = useState("loading");
  // SAAS-SIGNUP-PICK-MASTERS
  const [masters, setMasters] = useState({ state: "none", required: false, markupTypes: [], agentCategories: [] });
  const [markupTypeId, setMarkupTypeId] = useState("");
  const [agentCategoryId, setAgentCategoryId] = useState("");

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

  // SAAS-SIGNUP-PICK-MASTERS: what the chosen company offers, asked again for every company chosen
  useEffect(() => {
    setMarkupTypeId("");
    setAgentCategoryId("");
    if (!show || !mastersFor || !companyId) {
      setMasters({ state: "none", required: false, markupTypes: [], agentCategories: [] });
      return undefined;
    }
    let cancelled = false;
    setMasters({ state: "loading", required: false, markupTypes: [], agentCategories: [] });
    Promise.resolve()
      .then(() => mastersFor(companyId))
      .then((data) => {
        if (cancelled) return;
        setMasters({
          state: "ready",
          required: data?.required === true,
          markupTypes: Array.isArray(data?.markupTypes) ? data.markupTypes : [],
          agentCategories: Array.isArray(data?.agentCategories) ? data.agentCategories : [],
        });
      })
      .catch(() => !cancelled && setMasters({ state: "failed", required: false, markupTypes: [], agentCategories: [] }));
    return () => {
      cancelled = true;
    };
  }, [show, mastersFor, companyId]);

  const mustPick = masters.required;
  const nothingToPick = mustPick && (masters.markupTypes.length === 0 || masters.agentCategories.length === 0);
  const picksMissing =
    masters.state === "loading" || masters.state === "failed" || (mustPick && (!markupTypeId || !agentCategoryId));
  const confirm = () =>
    mustPick ? onConfirm(companyId, { markupTypeId, agentCategoryId }) : onConfirm(companyId);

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
        {/* SAAS-SIGNUP-PICK-MASTERS */}
        {masters.state === "loading" && <Spinner animation="border" size="sm" className="mt-3" />}
        {masters.state === "failed" && (
          <div className="text-danger mt-3" style={{ fontSize: "0.85rem" }}>
            The company's markup plans and agent categories could not be loaded. Please close this window and try again.
          </div>
        )}
        {mustPick && nothingToPick && (
          <div className="text-danger mt-3" style={{ fontSize: "0.85rem" }}>
            This company has no markup plan or no agent category yet. Its admin must add at least one of each before an
            agent can be approved into it.
          </div>
        )}
        {mustPick && !nothingToPick && (
          <>
            <Form.Group controlId="signup-markup-type" className="mt-3">
              <Form.Label className="fw-semibold" style={{ fontSize: "0.85rem" }}>
                Markup Plan <span className="text-danger">*</span>
              </Form.Label>
              <Form.Select value={markupTypeId} onChange={(e) => setMarkupTypeId(e.target.value)} disabled={busy}>
                <option value="">Select markup plan</option>
                {masters.markupTypes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
            <Form.Group controlId="signup-agent-category" className="mt-3">
              <Form.Label className="fw-semibold" style={{ fontSize: "0.85rem" }}>
                Agent Category <span className="text-danger">*</span>
              </Form.Label>
              <Form.Select value={agentCategoryId} onChange={(e) => setAgentCategoryId(e.target.value)} disabled={busy}>
                <option value="">Select agent category</option>
                {masters.agentCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" size="sm" onClick={onClose} disabled={busy}>
          Close
        </Button>
        {/* <Button variant="success" size="sm" onClick={() => onConfirm(companyId)} disabled={busy || !companyId}> */}
        {/* SAAS-SIGNUP-PICK-MASTERS: also waits for the plan and category when they are required */}
        <Button variant="success" size="sm" onClick={confirm} disabled={busy || !companyId || picksMissing}>
          {busy ? <Spinner animation="border" size="sm" /> : confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ChooseCompanyModal;
