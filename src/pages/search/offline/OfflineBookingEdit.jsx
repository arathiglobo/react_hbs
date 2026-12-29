import React from "react";
import { useParams } from "react-router-dom";
import OfflineSearch from "./OfflineSearch";

/**
 * EDIT on an offline booking that is not reconfirmed yet
 * (/booking-details/offline-booking/:id/edit): the Offline screen with the
 * booking loaded into it. Keyed by id so one booking's form never carries
 * over to another.
 */
const OfflineBookingEdit = () => {
  const { id } = useParams();
  return <OfflineSearch key={id} editBookingId={id} />;
};

export default OfflineBookingEdit;
