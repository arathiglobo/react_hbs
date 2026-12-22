import React, { useState } from "react";
import { Badge, Button, Spinner } from "react-bootstrap";
import {
  FaBed,
  FaCalendarAlt,
  FaDownload,
  FaEdit,
  FaEye,
  FaMapMarkerAlt,
  FaStar,
  FaSyncAlt,
  FaTrash,
  FaUsers,
  FaUtensils,
} from "react-icons/fa";
import { safeHttpUrl } from "../../utils/urlSafety";
import QuotationClientForm from "./QuotationClientForm";
import QuotationDetailsView from "./QuotationDetailsView";
import QuotationStayForm from "./QuotationStayForm";
import { dayText, moneyText, timeText } from "./quotationFormat";

const NO_IMAGE = "/images/not-available.jpg";

const guestsText = (rooms) => {
  const adults = rooms.reduce((n, r) => n + r.adults, 0);
  const children = rooms.reduce((n, r) => n + r.children, 0);
  const parts = [
    `${rooms.length} room${rooms.length === 1 ? "" : "s"}`,
    `${adults} adult${adults === 1 ? "" : "s"}`,
  ];
  if (children > 0) parts.push(`${children} child${children === 1 ? "" : "ren"}`);
  return parts.join(", ");
};

const distinct = (values) => [...new Set(values.filter(Boolean))].join(" / ");

/** One hotel of the Quotation PDF window. */
export default function QuotationCartItem({
  item,
  busy,
  onDownload,
  onRemove,
  onSaveClient,
  onCheckRates,
}) {
  const [open, setOpen] = useState(null); // "details" | "edit" | null
  const { details, status } = item;
  const { hotel, stay, rooms, price, policy } = details;
  const valid = status === "VALID";
  const working = (action) => busy === `${action}-${item.id}`;
  const toggle = (panel) => setOpen((now) => (now === panel ? null : panel));

  return (
    <div className={`qpdf-item ${valid ? "" : "qpdf-item-stale"}`}>
      <div className="qpdf-item-main">
        <img
          className="qpdf-item-photo"
          src={safeHttpUrl(hotel.imageUrl) || NO_IMAGE}
          alt=""
          loading="lazy"
          onError={(e) => {
            if (!e.currentTarget.src.endsWith(NO_IMAGE)) e.currentTarget.src = NO_IMAGE;
          }}
        />
        <div className="qpdf-item-text">
          <div className="fw-bold">
            {hotel.name}
            {hotel.starRating > 0 && (
              <span className="qpdf-stars" title={`${hotel.starRating} stars`}>
                {hotel.starRating} <FaStar size={11} />
              </span>
            )}
          </div>
          {(hotel.address || hotel.city || stay.destination) && (
            <div className="small text-muted">
              <FaMapMarkerAlt className="me-1" />
              {hotel.address || hotel.city || stay.destination}
            </div>
          )}
          <div className="qpdf-facts small">
            <span>
              <FaCalendarAlt className="me-1" />
              {dayText(stay.checkIn)} – {dayText(stay.checkOut)} ({item.nights} night
              {item.nights === 1 ? "" : "s"})
            </span>
            <span>
              <FaUsers className="me-1" />
              {guestsText(rooms)}
            </span>
            <span>
              <FaBed className="me-1" />
              {distinct(rooms.map((r) => r.roomType))}
            </span>
            {rooms.some((r) => r.mealPlan) && (
              <span>
                <FaUtensils className="me-1" />
                {distinct(rooms.map((r) => r.mealPlan))}
              </span>
            )}
          </div>
          <div className="d-flex flex-wrap gap-1 mt-1">
            {policy?.label && (
              <Badge bg="light" text="dark" className="border">
                {policy.label}
              </Badge>
            )}
            {hotel.supplierName && (
              <Badge bg="light" text="dark" className="border">
                Supplier: {hotel.supplierName}
              </Badge>
            )}
          </div>
        </div>
        <div className="qpdf-item-price">
          <div className="fs-5 fw-bold text-primary">{moneyText(price.finalPrice, price.currency)}</div>
          <div className="small text-muted">{item.reference}</div>
          {valid && <div className="small text-muted">Valid until {timeText(item.validUntil)}</div>}
        </div>
      </div>

      {!valid && (
        <div className="qpdf-stale-note small">
          {status === "PAST"
            ? "The check-in date has passed. Press Edit to choose new dates."
            : "This rate is no longer current. Check it again before you send a quotation."}
        </div>
      )}

      <div className="qpdf-item-actions">
        <Button size="sm" variant="link" onClick={() => toggle("details")}>
          <FaEye className="me-1" />
          {open === "details" ? "Hide Details" : "View Details"}
        </Button>
        <Button size="sm" variant="link" onClick={() => toggle("edit")}>
          <FaEdit className="me-1" />
          {open === "edit" ? "Close Edit" : "Edit"}
        </Button>
        <Button size="sm" variant="link" className="text-danger" disabled={!!busy} onClick={onRemove}>
          <FaTrash className="me-1" />
          {working("remove") ? "Removing…" : "Remove"}
        </Button>
        {status === "EXPIRED" && item.search && (
          <Button size="sm" variant="outline-primary" className="ms-auto" onClick={() => onCheckRates()}>
            <FaSyncAlt className="me-1" />
            Check rate again
          </Button>
        )}
        {valid && (
          <Button
            size="sm"
            variant="outline-primary"
            className="ms-auto"
            disabled={!!busy}
            onClick={onDownload}
          >
            {working("pdf") ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <FaDownload className="me-1" />
            )}
            {working("pdf") ? "Preparing PDF…" : "Download PDF"}
          </Button>
        )}
      </div>

      {open === "details" && <QuotationDetailsView item={item} />}
      {open === "edit" && (
        <div className="qpdf-panel">
          <QuotationClientForm
            client={details.client}
            itemId={item.id}
            saving={working("client")}
            disabled={!!busy}
            onSave={onSaveClient}
          />
          {item.search && (
            <QuotationStayForm item={item} onShowRooms={(payload) => onCheckRates(payload) && setOpen(null)} />
          )}
        </div>
      )}
    </div>
  );
}
