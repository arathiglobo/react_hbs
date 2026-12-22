/** Text of the Quotation PDF window: 1234.5 → "AED 1,234.50". */
export const moneyText = (amount, currency) =>
  `${currency} ${Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** "2027-06-14" → "14 Jun 2027", without the time zone moving the day. */
export const dayText = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

/** An instant in UAE time, as the PDF shows it. */
export const timeText = (instant) =>
  `${new Date(instant).toLocaleString("en-GB", {
    timeZone: "Asia/Dubai",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })} (UAE)`;

export const isoDay = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
