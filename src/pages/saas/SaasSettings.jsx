import React, { useEffect, useState } from "react";
import { Button, Form, Table } from "react-bootstrap";
import axiosInstance from "../../components/AxiosInstance";
import { API, call, Page, Section } from "./saasUi";

/** Values only the owner can decide. Empty always means the safe choice shown in the list. */
export default function SaasSettings() {
  const [rows, setRows] = useState([]);
  const [edited, setEdited] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    call(axiosInstance.get(`${API}/settings`)).then((d) => {
      setRows(d || []);
      setLoading(false);
    });
  }, []);

  const save = async (id) => {
    const d = await call(axiosInstance.put(`${API}/settings/${id}`, { value: edited[id] }), "Saved");
    if (d) {
      setRows(d);
      setEdited(({ [id]: _saved, ...rest }) => rest);
    }
  };

  return (
    <Page title="Subscription settings" back="/saas/companies" loading={loading}>
      <Section title="Settings">
        <Table responsive className="mb-0 align-middle">
          <thead><tr><th>Setting</th><th>While empty</th><th style={{ minWidth: 260 }}>Value</th><th>Last change</th></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td className="text-muted">{s.whileBlank}</td>
                <td>
                  <div className="d-flex gap-2">
                    <Form.Control size="sm" aria-label={s.name} placeholder={s.hint} value={edited[s.id] ?? s.value ?? ""}
                      onChange={(e) => setEdited((x) => ({ ...x, [s.id]: e.target.value }))} />
                    <Button size="sm" disabled={edited[s.id] === undefined || edited[s.id] === (s.value ?? "")} onClick={() => save(s.id)}>Save</Button>
                  </div>
                </td>
                <td className="small text-muted">{s.updatedBy ? `${s.updatedBy}, ${new Date(s.updatedDate).toLocaleString()}` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </Page>
  );
}
