import React from "react";
import { dayText, moneyText, timeText } from "./quotationFormat";

const Lines = ({ title, lines }) =>
  lines?.length > 0 ? (
    <>
      <h6>{title}</h6>
      <ul className="mb-3 ps-3">
        {lines.map((line, i) => (
          <li key={i} style={{ whiteSpace: "pre-line" }}>
            {line}
          </li>
        ))}
      </ul>
    </>
  ) : null;

const PriceRow = ({ label, amount, currency, strong }) =>
  amount == null ? null : (
    <div className={`d-flex justify-content-between gap-3 ${strong ? "fw-bold border-top pt-1 mt-1" : ""}`}>
      <span>{label}</span>
      <span className="text-nowrap">{moneyText(amount, currency)}</span>
    </div>
  );

/** Everything the quotation's PDF will say, on screen. */
export default function QuotationDetailsView({ item }) {
  const { hotel, stay, rooms, price, policy, info, client } = item.details;
  return (
    <div className="qpdf-panel small">
      <h6>Rooms</h6>
      {rooms.map((room, i) => (
        <div key={i} className="d-flex justify-content-between gap-3 mb-2">
          <div>
            <div className="fw-semibold">
              Room {i + 1}: {room.roomType}
            </div>
            {room.description && room.description !== room.roomType && (
              <div className="text-muted">{room.description}</div>
            )}
            <div>
              {room.adults} adult{room.adults === 1 ? "" : "s"}
              {room.children > 0 &&
                `, ${room.children} child${room.children === 1 ? "" : "ren"}${
                  room.childAges?.length ? ` (age ${room.childAges.join(", ")})` : ""
                }`}
              {room.mealPlan && ` · ${room.mealPlan}`}
              {room.refundLabel && ` · ${room.refundLabel}`}
            </div>
          </div>
          {rooms.length > 1 && room.price != null && (
            <span className="text-nowrap">{moneyText(room.price, price.currency)}</span>
          )}
        </div>
      ))}

      <h6 className="mt-3">Price</h6>
      <div className="mb-3">
        <PriceRow label="Base rate" amount={price.baseRate} currency={price.currency} />
        <PriceRow label="Agent markup" amount={price.markup} currency={price.currency} />
        {(price.charges || []).map((c, i) => (
          <PriceRow key={i} label={c.label} amount={c.amount} currency={c.currency || price.currency} />
        ))}
        <PriceRow
          label="Discount"
          amount={price.discount > 0 ? -price.discount : null}
          currency={price.currency}
        />
        <PriceRow label="Final price" amount={price.finalPrice} currency={price.currency} strong />
        {(price.payableAtHotel || []).map((c, i) => (
          <div key={i} className="text-muted mt-1">
            Payable at the hotel: {c.label}
            {c.amount != null && ` – ${moneyText(c.amount, c.currency || price.currency)}`}
          </div>
        ))}
      </div>

      <Lines title={`Cancellation policy${policy?.label ? `: ${policy.label}` : ""}`} lines={policy?.lines} />
      <Lines title="Offers" lines={info?.promotions} />
      <Lines title="Inclusions" lines={info?.inclusions} />
      <Lines title="Important information" lines={info?.notes} />
      <Lines title="Hotel terms" lines={info?.terms} />

      {(client?.name || client?.reference || client?.remarks) && (
        <>
          <h6>Client</h6>
          <div className="mb-3" style={{ whiteSpace: "pre-line" }}>
            {[client.name, client.reference && `Reference: ${client.reference}`, client.remarks]
              .filter(Boolean)
              .join("\n")}
          </div>
        </>
      )}

      <div className="text-muted">
        {hotel.phone && <>Hotel telephone: {hotel.phone}. </>}
        {stay.nationality && <>Nationality: {stay.nationality}. </>}
        {stay.checkInTime && <>Check-in {dayText(stay.checkIn)} at {stay.checkInTime}. </>}
        Quoted on {timeText(item.quotedAt)}.
      </div>
    </div>
  );
}
