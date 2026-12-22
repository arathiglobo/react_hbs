import { buildQuotationRequest, policyLinesOf, pricesOf } from "./quotationItem";

const RATEHAWK = 14;
const GRN = 20;
const ATHARVA = 3;

const rate = (overrides) => ({
  roomCategory: "Deluxe",
  mealPlan: "Breakfast",
  totalRate: 1000,
  totalRateWithoutMarkup: 900,
  roomRateBasedOnRoomCount: 1000,
  roomRateBasedOnRoomCount_WithoutMarkup: 900,
  rateKey: "k1",
  refundTerms: { label: "FLEXIBLE", cutoff: "2027-02-10" },
  ...overrides,
});

const request = (overrides) =>
  buildQuotationRequest({
    rates: [rate()],
    hotel: { hotelId: "9", hotelName: "Palm (GRN)", apiType: "GRN", apiId: GRN },
    apiId: GRN,
    payload: {
      checkInDate: "2027-02-14",
      checkOutDate: "2027-02-17",
      hotelCode: "9",
      agentId: "7",
      supplierSessionId: "old-session",
      rooms: [{ adults: 2, children: 1, childAges: [6] }],
    },
    meta: { hotelName: "Palm (GRN)", hotelImage: "/images/not-available.jpg" },
    currency: { code: "USD", factor: 0.27 },
    route: "/api-room-list",
    ...overrides,
  });

const signIn = (role) => sessionStorage.setItem("currentActiveRole", role);

describe("quotation request", () => {
  beforeEach(() => signIn("admin"));

  test("carries the price on screen in the page's currency, with its parts", () => {
    const { price } = request().details;
    expect(price).toMatchObject({ currency: "USD", finalPrice: 270, baseRate: 243, markup: 27 });
  });

  test("an agent login sends no cost and no supplier", () => {
    signIn("agent");
    expect(JSON.stringify(request().details)).not.toMatch(/baseRate|markup|GRN/);
  });

  test("the 24-hour supplement is a charge of its own and the parts add up", () => {
    const { price } = request({
      rates: [rate({ roomRateBasedOnRoomCount: 1100, _twentyFourHourMarkupApplied: 10 })],
      currency: { code: "AED", factor: 1 },
    }).details;
    expect(price.charges).toEqual([{ label: "24-hour check-in supplement", amount: 100 }]);
    expect(price.baseRate + price.markup + price.charges[0].amount).toBe(price.finalPrice);
  });

  test("hotel charges follow the display currency only when they are in AED", () => {
    const charge = (code) =>
      request({ rates: [rate({ payableAtHotelAmount: 20, payableAtHotelCurrency: code })] }).details.price
        .payableAtHotel[0];
    expect(charge("AED")).toMatchObject({ amount: 5.4, currency: "USD" });
    expect(charge("EUR")).toMatchObject({ amount: 20, currency: "EUR" });
  });

  test("the saved search asks for new rates and the placeholder is no photo", () => {
    const { details, search } = request();
    expect(search.payload.supplierSessionId).toBeNull();
    expect(details.hotel).toMatchObject({ name: "Palm", imageUrl: "", supplierName: "GRN" });
  });
});

describe("price of several rooms", () => {
  test("one RateHawk rate covers every room", () => {
    const { total, perRoom } = pricesOf([rate({ totalRate: 100.01 }), rate({ totalRate: 100.01 })], RATEHAWK);
    expect(total).toBe(100.01);
    expect(perRoom).toEqual([50, 50.01]);
  });

  test("a GRN rate key shared by two rooms counts once", () => {
    const { total, perRoom } = pricesOf([rate(), rate(), rate({ rateKey: "k2", totalRate: 500 })], GRN);
    expect(total).toBe(1500);
    expect(perRoom).toEqual([500, 500, 500]);
  });

  test("other suppliers' rooms add up", () => {
    expect(pricesOf([rate(), rate({ totalRate: 300 })], ATHARVA).total).toBe(1300);
  });
});

test("a non-refundable rate does not quote the hotel's general free-cancellation rows", () => {
  const lines = policyLinesOf(
    { refundTerms: { label: "NON_REFUNDABLE" } },
    {
      apiId: 1,
      hotel: { cancellationPolicies: [{ policyText: "Free cancellation until 3 days before" }] },
      price: 100,
      nights: 3,
      checkIn: "2027-02-14",
      formatPrice: String,
    },
  );
  expect(lines.join(" ")).toMatch(/Non-refundable/);
  expect(lines.join(" ")).not.toMatch(/3 days before/);
});
