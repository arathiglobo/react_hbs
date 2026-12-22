import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import {
  addToQuotation,
  finishQuotationPurpose,
  quotationErrorMessage,
  quotationPurpose,
  replaceQuotationItem,
} from "../utils/quotationCart";

/**
 * "Add to Quotation" on a room list. `roomData` is the page's search result (its
 * age decides how long the quotation is valid) and `payload` the search as the
 * page received it.
 *
 * Returns the purpose the page was opened with (see quotationPurpose), which
 * button is busy, and `pick(key, build)`, where `build({ ageSeconds })` returns
 * (or resolves to) the request of utils/quotationItem.
 */
export default function useQuotationPicker(roomData) {
  const payload = roomData?.payload;
  const loadedAt = useRef(0);
  const busyRef = useRef(false);
  const [busyKey, setBusyKey] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (roomData) loadedAt.current = Date.now();
  }, [roomData]);

  const purpose = useMemo(() => (done ? null : quotationPurpose(payload)), [payload, done]);

  const pick = useCallback(
    async (key, build) => {
      // A ref, not the state: two clicks can arrive before the next render.
      if (busyRef.current) return;
      busyRef.current = true;
      setBusyKey(key);
      try {
        const request = await build({ ageSeconds: (Date.now() - loadedAt.current) / 1000 });
        if (purpose) {
          const item = await replaceQuotationItem(purpose.itemId, request);
          toast.success(`Quotation updated: ${item.reference}`);
        } else {
          const { duplicate } = await addToQuotation(request);
          if (duplicate) toast("This room is already in your quotation.", { icon: "ℹ️" });
          else toast.success("Added to your quotation");
        }
        finishQuotationPurpose();
        setDone(true);
      } catch (error) {
        console.error("Add to quotation failed:", error);
        toast.error(
          await quotationErrorMessage(error, "Could not add this hotel to the quotation. Please try again."),
        );
      } finally {
        busyRef.current = false;
        setBusyKey(null);
      }
    },
    [purpose],
  );

  return { purpose, busyKey, pick };
}
