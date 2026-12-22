import React from "react";
import { Alert } from "react-bootstrap";
import { FaFileInvoice } from "react-icons/fa";

/** Tells the user why this room list opened: to choose the new rate of a quotation. */
export default function QuotationPurposeNote({ purpose, multiRoom }) {
  if (!purpose) return null;
  return (
    <Alert variant="info" className="py-2 small d-flex align-items-center gap-2 mb-3">
      <FaFileInvoice className="flex-shrink-0" />
      <span>
        {`These are the current rates for quotation ${purpose.reference}. `}
        {multiRoom
          ? 'Choose a rate for every room, then press "Update Quotation".'
          : 'Press "Update Quotation" on the room you want to quote.'}
      </span>
    </Alert>
  );
}
