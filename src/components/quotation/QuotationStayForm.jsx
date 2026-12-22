import React, { useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FaPlus, FaSyncAlt, FaTrash } from "react-icons/fa";
import { uaeToday } from "../../utils/refundLabel";
import { isoDay } from "./quotationFormat";

const MAX_ROOMS = 9;
const MAX_ADULTS = 9;
const MAX_CHILDREN = 6;

const upTo = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** The saved search with other dates and guests, as the hotel search page would send it. */
export const searchWith = (payload, checkIn, checkOut, rooms) => ({
  ...payload,
  checkInDate: checkIn,
  checkOutDate: checkOut,
  nightsCount: Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000),
  rooms: rooms.map((r) => ({
    adults: r.adults,
    children: r.childAges.length,
    childAges: r.childAges,
    adultAges: Array.from({ length: r.adults }, () => 30),
  })),
});

/**
 * Dates, rooms and guests cannot be changed without a new price, so this opens
 * the hotel's current rooms; choosing one there updates the quotation.
 */
export default function QuotationStayForm({ item, onShowRooms }) {
  const { stay, rooms: quotedRooms } = item.details;
  const today = isoDay(uaeToday());
  const [checkIn, setCheckIn] = useState(stay.checkIn);
  const [checkOut, setCheckOut] = useState(stay.checkOut);
  const [rooms, setRooms] = useState(() =>
    quotedRooms.map((r) => ({
      adults: r.adults,
      childAges: Array.from({ length: r.children }, (_, i) => r.childAges?.[i] ?? 5),
    })),
  );

  const change = (index, patch) =>
    setRooms((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  let problem = "";
  if (!checkIn || !checkOut) problem = "Choose both dates.";
  else if (checkIn < today) problem = "The check-in date has already passed.";
  else if (checkOut <= checkIn) problem = "Check-out must be after check-in.";

  return (
    <Form
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) onShowRooms(searchWith(item.search.payload, checkIn, checkOut, rooms));
      }}
    >
      <h6>Room, dates and guests</h6>
      <div className="d-flex flex-wrap gap-2 mb-2">
        <Form.Group controlId={`qpdf-in-${item.id}`}>
          <Form.Label className="small mb-1">Check-in</Form.Label>
          <Form.Control
            type="date"
            size="sm"
            min={today}
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
          />
        </Form.Group>
        <Form.Group controlId={`qpdf-out-${item.id}`}>
          <Form.Label className="small mb-1">Check-out</Form.Label>
          <Form.Control
            type="date"
            size="sm"
            min={checkIn || today}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
          />
        </Form.Group>
      </div>
      {rooms.map((room, i) => (
        <div key={i} className="qpdf-room-row small">
          <strong>Room {i + 1}</strong>
          <label>
            Adults
            <Form.Select
              size="sm"
              value={room.adults}
              onChange={(e) => change(i, { adults: Number(e.target.value) })}
            >
              {upTo(1, Math.max(MAX_ADULTS, room.adults)).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Form.Select>
          </label>
          <label>
            Children
            <Form.Select
              size="sm"
              value={room.childAges.length}
              onChange={(e) =>
                change(i, {
                  childAges: Array.from(
                    { length: Number(e.target.value) },
                    (_, c) => room.childAges[c] ?? 5,
                  ),
                })
              }
            >
              {upTo(0, Math.max(MAX_CHILDREN, room.childAges.length)).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Form.Select>
          </label>
          {room.childAges.map((age, c) => (
            <label key={c}>
              Age of child {c + 1}
              <Form.Select
                size="sm"
                value={age}
                onChange={(e) =>
                  change(i, {
                    childAges: room.childAges.map((a, x) => (x === c ? Number(e.target.value) : a)),
                  })
                }
              >
                {upTo(0, 17).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Form.Select>
            </label>
          ))}
          {rooms.length > 1 && (
            <Button
              size="sm"
              variant="link"
              className="text-danger p-0"
              aria-label={`Remove room ${i + 1}`}
              onClick={() => setRooms((all) => all.filter((_, x) => x !== i))}
            >
              <FaTrash />
            </Button>
          )}
        </div>
      ))}
      {problem && <div className="small text-danger mb-2">{problem}</div>}
      <div className="d-flex flex-wrap align-items-center gap-2">
        {rooms.length < MAX_ROOMS && (
          <Button
            size="sm"
            variant="outline-secondary"
            onClick={() => setRooms((all) => [...all, { adults: 2, childAges: [] }])}
          >
            <FaPlus className="me-1" />
            Add room
          </Button>
        )}
        <Button type="submit" size="sm" variant="outline-primary" disabled={!!problem}>
          <FaSyncAlt className="me-1" />
          Show available rooms
        </Button>
        <span className="small text-muted">
          Opens the hotel's current rates in a new tab. The quotation changes when you choose a room there.
        </span>
      </div>
    </Form>
  );
}
