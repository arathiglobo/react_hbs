import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { Link } from "react-router-dom";
import axiosInstance from "../../components/AxiosInstance";
import { call, Page, Section } from "./saasUi";

/** Name, tax number and bank account printed on a company's own documents. Also used by platform administrators. */
export function DocumentSettings({ url }) {
  const [rows, setRows] = useState([]);
  const [edited, setEdited] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call(axiosInstance.get(url)).then((d) => setRows(d || []));
  }, [url]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const d = await call(axiosInstance.put(url, edited), "Saved");
    if (d) {
      setRows(d);
      setEdited({});
    }
    setBusy(false);
  };

  return (
    <Form onSubmit={save}>
      <div className="row g-3">
        {rows.map((r) => (
          <Form.Group key={r.key} className="col-md-6" controlId={`set-${r.key}`}>
            <Form.Label>{r.label}</Form.Label>
            <Form.Control value={edited[r.key] ?? r.value ?? ""} onChange={(e) => setEdited({ ...edited, [r.key]: e.target.value })} />
            <Form.Text>{r.hint}</Form.Text>
          </Form.Group>
        ))}
      </div>
      <Button type="submit" size="sm" className="mt-3" disabled={busy || Object.keys(edited).length === 0}>Save</Button>
    </Form>
  );
}

function Menus({ role }) {
  const url = `/api/company/menus/${role}`;
  const [rows, setRows] = useState([]);
  const [changed, setChanged] = useState(false);

  const load = useCallback(() => call(axiosInstance.get(url)).then((d) => setRows(d || [])), [url]);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = (code) => {
    setRows(rows.map((r) => (r.code === code ? { ...r, visible: !r.visible } : r)));
    setChanged(true);
  };
  const save = async () => {
    const d = await call(axiosInstance.put(url, { hidden: rows.filter((r) => !r.visible).map((r) => r.code) }), "Saved");
    if (d) {
      setRows(d);
      setChanged(false);
    }
  };
  const box = (r) => <Form.Check key={r.code} id={`${role}-${r.code}`} type="checkbox" label={r.label} checked={r.visible} onChange={() => toggle(r.code)} />;
  const codes = new Set(rows.map((r) => r.code));

  return (
    <>
      <div className="row g-3">
        {rows.filter((r) => !r.parentCode || !codes.has(r.parentCode)).map((top) => (
          <div key={top.code} className="col-md-4 col-sm-6">
            <div className="fw-semibold">{box(top)}</div>
            <div className="ms-3">{top.visible && rows.filter((r) => r.parentCode === top.code).map(box)}</div>
          </div>
        ))}
      </div>
      <Button size="sm" className="mt-3" disabled={!changed} onClick={save}>Save</Button>
    </>
  );
}

/** A company administrator's own settings. */
export default function CompanySettings() {
  const [role, setRole] = useState("staff");
  return (
    <Page title="Company settings" back="/adminDashboard">
      <Section title="Vouchers and invoices">
        <p className="small text-muted">
          Name, logo, address and contact details come from your <Link to="/company-profile">Company Profile</Link>. Customers pay to the bank account entered here.
        </p>
        <DocumentSettings url="/api/company/settings" />
      </Section>
      <Section
        title="Menus"
        actions={
          <Form.Select size="sm" aria-label="Menus for" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="staff">Staff</option>
            <option value="agent">Agents</option>
          </Form.Select>
        }
      >
        <p className="small text-muted">Choose what these logins of your company see in the menu. This only hides menu entries; it does not take away a permission.</p>
        <Menus key={role} role={role} />
      </Section>
    </Page>
  );
}
