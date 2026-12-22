import React, { useState } from "react";
import { Button, Col, Form, Row } from "react-bootstrap";

/** Who the quotation is for. Printed on the PDF; the only details typed by hand. */
export default function QuotationClientForm({ client, itemId, saving, disabled, onSave }) {
  const [form, setForm] = useState({
    name: client?.name || "",
    reference: client?.reference || "",
    remarks: client?.remarks || "",
  });
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <Form
      className="mb-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(form);
      }}
    >
      <h6>Client details</h6>
      <Row className="g-2">
        <Col sm={6}>
          <Form.Group controlId={`qpdf-client-${itemId}`}>
            <Form.Label className="small mb-1">Client name</Form.Label>
            <Form.Control size="sm" maxLength={150} value={form.name} onChange={set("name")} />
          </Form.Group>
        </Col>
        <Col sm={6}>
          <Form.Group controlId={`qpdf-ref-${itemId}`}>
            <Form.Label className="small mb-1">Client reference</Form.Label>
            <Form.Control size="sm" maxLength={100} value={form.reference} onChange={set("reference")} />
          </Form.Group>
        </Col>
        <Col xs={12}>
          <Form.Group controlId={`qpdf-remarks-${itemId}`}>
            <Form.Label className="small mb-1">Remarks</Form.Label>
            <Form.Control
              as="textarea"
              size="sm"
              rows={2}
              maxLength={1000}
              value={form.remarks}
              onChange={set("remarks")}
            />
          </Form.Group>
        </Col>
      </Row>
      <Button type="submit" size="sm" className="mt-2" disabled={disabled}>
        {saving ? "Saving…" : "Save client details"}
      </Button>
    </Form>
  );
}
