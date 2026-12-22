import { useEffect, useState } from "react";
import {
  quotationCount,
  refreshQuotationCount,
  subscribeToQuotationCart,
} from "../utils/quotationCart";

/** Number of hotels in the Quotation PDF cart, kept current across pages and tabs. */
export default function useQuotationCount(enabled) {
  const [count, setCount] = useState(quotationCount);
  useEffect(() => {
    if (!enabled) return undefined;
    const unsubscribe = subscribeToQuotationCart(() => setCount(quotationCount()));
    refreshQuotationCount();
    return unsubscribe;
  }, [enabled]);
  return enabled ? count : 0;
}
