import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Col, Form, Modal, Row, Spinner } from "react-bootstrap";
import PagePreview from "./PagePreview";
import useWindowSize from "./useWindowSize";
import {
  CONTENT_ALIGNMENTS,
  CONTENT_WIDTHS,
  DEFAULT_PAGE_LAYOUT,
  NUMBER_LIMITS,
  ORIENTATIONS,
  PADDINGS,
  PAGE_SIZES,
  SCALES,
  SIDEBAR_MODES,
  isSamePageLayout,
  needsFrame,
  normalizePageLayout,
  numberError,
} from "../../utils/pageLayout";
import { createPageSnapshot } from "../../utils/pageSnapshot";

const SIZE_FIELDS = ["customWidth", "customHeight"];

const sizeLabel = (size) =>
  size.width ? `${size.label} – ${size.width} × ${size.height} px` : size.label;

function NumberField({ field, label, draft, errors, onChange }) {
  const { min, max } = NUMBER_LIMITS[field];
  return (
    <Form.Group as={Col} xs={6} controlId={`customize-page-${field}`}>
      <Form.Label className="small mb-1">{label}</Form.Label>
      <Form.Control
        type="number"
        size="sm"
        min={min}
        max={max}
        step={1}
        value={draft[field]}
        isInvalid={Boolean(errors[field])}
        onChange={(e) => onChange({ [field]: e.target.value })}
      />
      <Form.Control.Feedback type="invalid">{errors[field]}</Form.Control.Feedback>
    </Form.Group>
  );
}

function SelectField({ field, label, value, onChange, disabled, help, children }) {
  return (
    <Form.Group className="mb-2" controlId={`customize-page-${field}`}>
      <Form.Label className="small mb-1">{label}</Form.Label>
      <Form.Select size="sm" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {children}
      </Form.Select>
      {help && <Form.Text>{help}</Form.Text>}
    </Form.Group>
  );
}

const optionsOf = (list) =>
  list.map((o) => (
    <option key={o.value} value={o.value}>
      {o.label}
    </option>
  ));

/**
 * The Customize Page window.
 *
 * layout          the saved layout being edited
 * sourceDocument  the document whose page the preview copies
 * framed          the page already runs in the page frame (no reload needed)
 * frameBlocked    this server does not let the page run in a frame
 * onSave          (layout) => Promise; rejects when it could not be saved
 */
export default function CustomizePageModal({
  layout,
  sourceDocument,
  framed,
  frameBlocked,
  onSave,
  onClose,
}) {
  const [draft, setDraft] = useState(layout);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  // Copied once: the page behind the modal does not change while it is open.
  const [snapshot] = useState(() => createPageSnapshot(sourceDocument));
  const windowSize = useWindowSize();

  const errors = useMemo(() => {
    const found = {};
    Object.keys(NUMBER_LIMITS).forEach((field) => {
      if (SIZE_FIELDS.includes(field) && draft.pageSize !== "custom") return;
      const error = numberError(field, draft[field]);
      if (error) found[field] = error;
    });
    return found;
  }, [draft]);
  const valid = Object.keys(errors).length === 0;

  // What would be saved: numbers typed as text become numbers, and a field
  // still being typed falls back to its default in the preview.
  const next = useMemo(() => normalizePageLayout(draft), [draft]);
  const dirty = !valid || !isSamePageLayout(next, layout);
  const reloads = !framed && !frameBlocked && needsFrame(next);

  const change = (patch) => {
    setSaveError("");
    setConfirmClose(false);
    setDraft((d) => ({ ...d, ...patch }));
  };

  // Closing or reloading the browser tab with unsaved changes asks too.
  useEffect(() => {
    if (!dirty || saving) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  };

  const save = async (e) => {
    e.preventDefault();
    if (!valid || !dirty || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await onSave(next);
    } catch (_) {
      setSaving(false);
      setSaveError("Your settings could not be saved. Nothing was changed. Please try again.");
    }
  };

  return (
    <Modal show onHide={requestClose} size="xl" fullscreen="lg-down" centered scrollable animation={false}>
      {/* The form is the flex column .modal-dialog-scrollable expects to scroll. */}
      <Form noValidate onSubmit={save} className="d-flex flex-column h-100 overflow-hidden">
        <Modal.Header closeButton>
          <Modal.Title as="h5">Customize Page</Modal.Title>
        </Modal.Header>

        <Modal.Body className="overflow-auto">
          <Row className="g-4">
            <Col lg={5}>
              <h6>Page size and scale</h6>
              {frameBlocked && (
                <Alert variant="warning" className="small py-2">
                  This server does not allow resized pages, so page size and scale have no effect here. The other
                  settings still work.
                </Alert>
              )}
              <SelectField
                field="pageSize"
                label="Page size"
                value={draft.pageSize}
                onChange={(pageSize) => change({ pageSize })}
              >
                {PAGE_SIZES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {sizeLabel(s)}
                  </option>
                ))}
              </SelectField>
              {draft.pageSize === "custom" && (
                <Row className="g-2 mb-2">
                  <NumberField field="customWidth" label="Width (px)" draft={draft} errors={errors} onChange={change} />
                  <NumberField field="customHeight" label="Height (px)" draft={draft} errors={errors} onChange={change} />
                </Row>
              )}
              <SelectField
                field="orientation"
                label="Orientation"
                value={draft.pageSize === "full" ? "auto" : draft.orientation}
                disabled={draft.pageSize === "full"}
                onChange={(orientation) => change({ orientation })}
                help={
                  draft.pageSize === "full"
                    ? "Full Width follows the shape of your window. Pick a page size to turn it."
                    : undefined
                }
              >
                {optionsOf(ORIENTATIONS)}
              </SelectField>
              <SelectField
                field="scale"
                label="Scale"
                value={draft.scale}
                onChange={(scale) => change({ scale: Number(scale) })}
              >
                {SCALES.map((s) => (
                  <option key={s} value={s}>
                    {s}%
                  </option>
                ))}
              </SelectField>
              <Button
                variant="link"
                size="sm"
                className="p-0"
                disabled={draft.scale === DEFAULT_PAGE_LAYOUT.scale}
                onClick={() => change({ scale: DEFAULT_PAGE_LAYOUT.scale })}
              >
                Reset scale to 100%
              </Button>

              <h6 className="mt-4">Layout</h6>
              <Row className="g-2">
                <Col xs={6}>
                  <SelectField
                    field="contentWidth"
                    label="Content width"
                    value={draft.contentWidth}
                    onChange={(contentWidth) => change({ contentWidth: Number(contentWidth) })}
                  >
                    {CONTENT_WIDTHS.map((w) => (
                      <option key={w} value={w}>
                        {w ? `Up to ${w} px` : "Full"}
                      </option>
                    ))}
                  </SelectField>
                </Col>
                <Col xs={6}>
                  <SelectField
                    field="contentAlign"
                    label="Content alignment"
                    value={draft.contentAlign}
                    disabled={draft.contentWidth === 0}
                    onChange={(contentAlign) => change({ contentAlign })}
                    help={draft.contentWidth === 0 ? "Choose a content width first." : undefined}
                  >
                    {optionsOf(CONTENT_ALIGNMENTS)}
                  </SelectField>
                </Col>
              </Row>
              <Row className="g-2 mb-2">
                <NumberField field="marginLeft" label="Left margin (px)" draft={draft} errors={errors} onChange={change} />
                <NumberField field="marginRight" label="Right margin (px)" draft={draft} errors={errors} onChange={change} />
                <NumberField field="spacingTop" label="Top spacing (px)" draft={draft} errors={errors} onChange={change} />
                <NumberField field="spacingBottom" label="Bottom spacing (px)" draft={draft} errors={errors} onChange={change} />
              </Row>
              <Row className="g-2">
                <Col xs={6}>
                  <SelectField
                    field="padding"
                    label="Page padding"
                    value={draft.padding === null ? "" : draft.padding}
                    onChange={(padding) => change({ padding: padding === "" ? null : Number(padding) })}
                  >
                    {PADDINGS.map((p) => (
                      <option key={String(p)} value={p === null ? "" : p}>
                        {p === null ? "Page default" : `${p} px`}
                      </option>
                    ))}
                  </SelectField>
                </Col>
                <Col xs={6}>
                  <SelectField
                    field="sidebar"
                    label="Sidebar"
                    value={draft.sidebar}
                    disabled={draft.contentOnly}
                    onChange={(sidebar) => change({ sidebar })}
                  >
                    {optionsOf(SIDEBAR_MODES)}
                  </SelectField>
                </Col>
              </Row>
              <Form.Check
                type="switch"
                id="customize-page-contentOnly"
                className="mt-2"
                label="Full-screen content (hide the top bar and sidebar)"
                checked={draft.contentOnly}
                onChange={(e) => change({ contentOnly: e.target.checked })}
              />
            </Col>

            <Col lg={7} className="customize-page-preview-col">
              <h6>Preview</h6>
              <PagePreview snapshot={snapshot} layout={next} windowSize={windowSize} />
              {reloads && (
                <Alert variant="info" className="small py-2 mt-3 mb-0">
                  Saving a page size or scale reloads this page once. Finish any form you have started on it first, or
                  what you typed will be lost.
                </Alert>
              )}
            </Col>
          </Row>
        </Modal.Body>

        <Modal.Footer className="justify-content-between">
          {confirmClose ? (
            <>
              <span role="alert">Discard your unsaved changes?</span>
              <div className="d-flex gap-2">
                <Button variant="outline-secondary" autoFocus onClick={() => setConfirmClose(false)}>
                  Keep editing
                </Button>
                <Button variant="danger" onClick={onClose}>
                  Discard changes
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button
                variant="outline-secondary"
                disabled={saving || isSamePageLayout(next, DEFAULT_PAGE_LAYOUT)}
                onClick={() => change(DEFAULT_PAGE_LAYOUT)}
              >
                Restore defaults
              </Button>
              <div className="d-flex align-items-center flex-wrap justify-content-end gap-2">
                {saveError && (
                  <span role="alert" className="text-danger small">
                    {saveError}
                  </span>
                )}
                <Button variant="outline-secondary" disabled={saving} onClick={requestClose}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={!valid || !dirty || saving}>
                  {saving && <Spinner size="sm" animation="border" className="me-2" />}
                  Save
                </Button>
              </div>
            </>
          )}
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
