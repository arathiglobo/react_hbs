import React from "react";
import { Button, Spinner } from "react-bootstrap";
import { FaFileInvoice } from "react-icons/fa";
import "../../styles/QuotationCart.css";

/** Room-list button that puts the shown rate in the Quotation PDF cart. `picker` is useQuotationPicker's result. */
export default function AddToQuotationButton({
  picker,
  itemKey,
  build,
  disabled = false,
  size,
  variant = "outline-primary",
  className = "",
  style,
}) {
  const busy = picker.busyKey === itemKey;
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      style={{ whiteSpace: "nowrap", ...style }}
      disabled={disabled || picker.busyKey != null}
      onClick={(e) => {
        e.stopPropagation();
        picker.pick(itemKey, build);
      }}
    >
      {busy ? (
        <Spinner animation="border" size="sm" className="me-2" />
      ) : (
        <FaFileInvoice className="me-2" />
      )}
      {picker.purpose ? "Update Quotation" : "Add to Quotation"}
    </Button>
  );
}
