import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form, Modal, Spinner } from "react-bootstrap";
import { FaDownload, FaFileArchive, FaFileInvoice, FaPlus, FaTrash } from "react-icons/fa";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import {
  clearQuotationCart,
  downloadQuotationPdf,
  downloadQuotationZip,
  loadQuotationCart,
  openRoomListForQuotation,
  quotationErrorMessage,
  removeQuotationItem,
  saveQuotationClient,
  subscribeToQuotationCart,
} from "../../utils/quotationCart";
import QuotationCartItem from "./QuotationCartItem";
import "../../styles/QuotationCart.css";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The Quotation PDF window opened from the top bar. Closing it keeps the cart. */
export default function QuotationCartModal({ onClose }) {
  const navigate = useNavigate();
  const [cart, setCart] = useState(null);
  const [loadError, setLoadError] = useState("");
  // What is running: "zip", "clear", or an action of one item ("pdf-12").
  const [busy, setBusy] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [showCost, setShowCost] = useState(true);

  const load = useCallback(async () => {
    try {
      setCart(await loadQuotationCart());
      setLoadError("");
    } catch (error) {
      console.error("Loading the quotation failed:", error);
      setLoadError(
        await quotationErrorMessage(error, "Your quotation could not be loaded. Please try again."),
      );
    }
  }, []);

  // Also when another tab adds, updates or removes a hotel.
  useEffect(() => {
    load();
    return subscribeToQuotationCart((event) => {
      if (event === "changed") load();
    });
  }, [load]);

  const run = async (name, action, failure) => {
    if (busy) return false;
    setBusy(name);
    try {
      await action();
      return true;
    } catch (error) {
      console.error(`Quotation action "${name}" failed:`, error);
      toast.error(await quotationErrorMessage(error, failure));
      return false;
    } finally {
      setBusy("");
    }
  };

  const items = cart?.items || [];
  const quotable = items.filter((item) => item.status === "VALID").length;
  const customerCopy = !(cart?.showsCost && showCost);

  const downloadPdf = (item) =>
    run(
      `pdf-${item.id}`,
      () => downloadQuotationPdf(item, customerCopy),
      "The PDF could not be created. Please try again.",
    );

  const downloadAll = () =>
    run(
      "zip",
      async () => {
        const skipped = await downloadQuotationZip(cart.zipFileName, customerCopy);
        if (skipped > 0) {
          toast(
            `${plural(skipped, "hotel")} could not be included. The ZIP file's Not-included.txt says why.`,
            { icon: "⚠️", duration: 7000 },
          );
        } else {
          toast.success("Your quotations were downloaded");
        }
      },
      "The ZIP file could not be created. You can still download each PDF on its own.",
    );

  const remove = (item) =>
    run(
      `remove-${item.id}`,
      async () => {
        await removeQuotationItem(item.id, items.length - 1);
        setCart((c) => ({ ...c, items: c.items.filter((i) => i.id !== item.id) }));
      },
      "The hotel could not be removed. Please try again.",
    );

  const clear = () =>
    run(
      "clear",
      async () => {
        await clearQuotationCart();
        setCart((c) => ({ ...c, items: [] }));
        setConfirmClear(false);
      },
      "The quotation could not be cleared. Please try again.",
    );

  const saveClient = (item, client) =>
    run(
      `client-${item.id}`,
      async () => {
        const saved = await saveQuotationClient(item.id, client);
        setCart((c) => ({ ...c, items: c.items.map((i) => (i.id === saved.id ? saved : i)) }));
        toast.success("Client details saved");
      },
      "The client details could not be saved. Please try again.",
    );

  const checkRates = (item, payload = item.search.payload) => {
    if (openRoomListForQuotation({ ...item.search, payload }, item)) return true;
    toast.error("The browser blocked the new tab. Please allow pop-ups for this site.");
    return false;
  };

  const addMore = () => {
    onClose();
    navigate("/new-booking/hotel");
  };

  let body;
  if (loadError && !cart) {
    body = (
      <Alert variant="danger" className="mb-0 d-flex justify-content-between align-items-center gap-2">
        <span>{loadError}</span>
        <Button size="sm" variant="outline-danger" onClick={load}>
          Try again
        </Button>
      </Alert>
    );
  } else if (!cart) {
    body = (
      <div className="text-center text-muted py-5">
        <Spinner animation="border" size="sm" className="me-2" />
        Loading your quotation…
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <div className="text-center text-muted py-5">
        <FaFileInvoice size={36} className="mb-3" />
        <h6 className="text-dark">Your quotation is empty</h6>
        <p className="small mb-0">
          Search for hotels, open "View Rooms" and press "Add to Quotation" on the rooms you want to quote.
        </p>
      </div>
    );
  } else {
    body = (
      <>
        {loadError && <Alert variant="warning" className="py-2 small">{loadError}</Alert>}
        {items.map((item) => (
          <QuotationCartItem
            key={item.id}
            item={item}
            busy={busy}
            onDownload={() => downloadPdf(item)}
            onRemove={() => remove(item)}
            onSaveClient={(client) => saveClient(item, client)}
            onCheckRates={(payload) => checkRates(item, payload)}
          />
        ))}
      </>
    );
  }

  return (
    <Modal show onHide={onClose} size="lg" scrollable centered className="qpdf-modal" fullscreen="sm-down">
      <Modal.Header closeButton>
        <Modal.Title as="h5" className="d-flex align-items-center gap-2">
          <FaFileInvoice className="text-primary" />
          Quotation PDF
          {cart && <span className="qpdf-count">{plural(items.length, "hotel")}</span>}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>{body}</Modal.Body>
      <Modal.Footer className="qpdf-footer">
        {confirmClear ? (
          <>
            <span className="me-auto small">
              Remove {items.length === 1 ? "the hotel" : `all ${items.length} hotels`} from your quotation? This
              cannot be undone.
            </span>
            <Button size="sm" variant="outline-secondary" onClick={() => setConfirmClear(false)}>
              Keep them
            </Button>
            <Button size="sm" variant="danger" disabled={!!busy} onClick={clear}>
              {busy === "clear" ? "Clearing…" : "Clear Cart"}
            </Button>
          </>
        ) : (
          <>
            {cart?.showsCost && items.length > 0 && (
              <Form.Check
                type="switch"
                id="qpdf-show-cost"
                className="w-100 small m-0"
                label="Show supplier, base rate and markup in the PDFs (turn off for a customer's copy)"
                checked={showCost}
                onChange={(e) => setShowCost(e.target.checked)}
              />
            )}
            <Button size="sm" variant="outline-primary" className="me-auto" onClick={addMore}>
              <FaPlus className="me-1" />
              Add More Hotels
            </Button>
            {items.length > 0 && (
              <>
                <Button
                  size="sm"
                  variant="outline-danger"
                  disabled={!!busy}
                  onClick={() => setConfirmClear(true)}
                >
                  <FaTrash className="me-1" />
                  Clear Cart
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!!busy || quotable === 0}
                  title={quotable === 0 ? "Check the rates again first" : undefined}
                  onClick={downloadAll}
                >
                  {busy === "zip" ? (
                    <Spinner animation="border" size="sm" className="me-1" />
                  ) : items.length > 1 ? (
                    <FaFileArchive className="me-1" />
                  ) : (
                    <FaDownload className="me-1" />
                  )}
                  {busy === "zip" ? "Preparing PDFs…" : "Download All PDFs"}
                </Button>
              </>
            )}
            <Button size="sm" variant="outline-secondary" onClick={onClose}>
              Close
            </Button>
          </>
        )}
      </Modal.Footer>
    </Modal>
  );
}
