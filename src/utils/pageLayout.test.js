import {
  DEFAULT_PAGE_LAYOUT,
  PAGE_SIZES,
  SCALES,
  applyLayoutToDocument,
  computePageFrame,
  isSamePageLayout,
  needsFrame,
  normalizePageLayout,
  numberError,
  pageDimensions,
} from "./pageLayout";

const layout = (patch) => ({ ...DEFAULT_PAGE_LAYOUT, ...patch });

describe("normalizePageLayout", () => {
  test("nothing saved, or rubbish, is the default layout", () => {
    [null, undefined, "x", {}, { pageSize: "cinema", scale: 77, marginLeft: -5, padding: 3 }].forEach((raw) =>
      expect(normalizePageLayout(raw)).toEqual(DEFAULT_PAGE_LAYOUT),
    );
  });

  test("keeps valid values and turns typed numbers into numbers", () => {
    const saved = normalizePageLayout({ pageSize: "custom", customWidth: "1024", customHeight: 768, padding: 0 });
    expect(saved).toEqual(layout({ pageSize: "custom", customWidth: 1024, customHeight: 768, padding: 0 }));
    expect(isSamePageLayout(saved, DEFAULT_PAGE_LAYOUT)).toBe(false);
  });
});

test("numberError refuses blanks, decimals and values outside the limits", () => {
  ["", "12.5", "abc", "-1", 319, 3841].forEach((v) => expect(numberError("customWidth", v)).not.toBe(""));
  [320, "1440", 3840].forEach((v) => expect(numberError("customWidth", v)).toBe(""));
});

test("only a page size or a scale needs the frame", () => {
  expect(needsFrame(DEFAULT_PAGE_LAYOUT)).toBe(false);
  expect(needsFrame(layout({ marginLeft: 40, contentWidth: 1200, sidebar: "hidden" }))).toBe(false);
  expect(needsFrame(layout({ scale: 90 }))).toBe(true);
  expect(needsFrame(layout({ pageSize: "tablet" }))).toBe(true);
});

test("orientation turns the page; automatic keeps it as listed", () => {
  const of = (pageSize, orientation) => pageDimensions(layout({ pageSize, orientation }));
  expect(of("tablet", "auto")).toEqual({ width: 768, height: 1024 });
  expect(of("tablet", "landscape")).toEqual({ width: 1024, height: 768 });
  expect(of("desktop", "portrait")).toEqual({ width: 900, height: 1440 });
  expect(of("desktop", "landscape")).toEqual({ width: 1440, height: 900 });
  expect(of("full", "portrait")).toBeNull();
});

describe("computePageFrame", () => {
  test("default layout is the window itself", () => {
    expect(computePageFrame(DEFAULT_PAGE_LAYOUT, 1920, 950)).toMatchObject({
      pageWidth: 1920, pageHeight: 950, shownScale: 1, left: 0, top: 0, width: 1920, height: 950, boxed: false,
    });
  });

  test("scale alone lays out more or less page in the same window", () => {
    const half = computePageFrame(layout({ scale: 50 }), 1400, 800);
    expect(half).toMatchObject({ pageWidth: 2800, pageHeight: 1600, width: 1400, height: 800, fitted: false });
    expect(computePageFrame(layout({ scale: 125 }), 1500, 1000)).toMatchObject({ pageWidth: 1200, pageHeight: 800 });
  });

  test("a size that fits is exact and centered", () => {
    expect(computePageFrame(layout({ pageSize: "small-laptop" }), 1920, 1000)).toMatchObject({
      pageWidth: 1280, pageHeight: 720, shownScale: 1, left: 320, top: 140, width: 1280, height: 720, boxed: true,
    });
  });

  test("never overflows the window and never distorts the page", () => {
    PAGE_SIZES.forEach(({ value: pageSize }) =>
      SCALES.forEach((scale) =>
        ["auto", "landscape", "portrait"].forEach((orientation) =>
          [[1920, 950], [1366, 650], [768, 1024], [375, 700], [320, 480]].forEach(([w, h]) => {
            const f = computePageFrame(layout({ pageSize, scale, orientation }), w, h);
            expect(f.left + f.width).toBeLessThanOrEqual(w + 0.51);
            expect(f.top + f.height).toBeLessThanOrEqual(h + 0.51);
            expect(f.pageWidth).toBeGreaterThanOrEqual(319.99);
            expect(f.pageWidth * f.shownScale).toBeCloseTo(f.width, 4);
            expect(f.pageHeight * f.shownScale).toBeCloseTo(f.height, 4);
          }),
        ),
      ),
    );
  });

  test("a large scale is fitted, not refused, while the page stays readable", () => {
    const f = computePageFrame(layout({ pageSize: "desktop", orientation: "portrait", scale: 150 }), 1600, 900);
    expect(f).toMatchObject({ pageWidth: 900, pageHeight: 1440, fitted: true, tooSmall: false });
    expect(f.shownScale).toBeCloseTo(0.625, 5);
  });

  test("a desktop page on a phone falls back to the phone's own size", () => {
    expect(computePageFrame(layout({ pageSize: "desktop" }), 375, 700)).toMatchObject({
      tooSmall: true, pageWidth: 375, pageHeight: 700, shownScale: 1,
    });
  });
});

describe("applyLayoutToDocument", () => {
  const root = document.documentElement;
  const attributes = () => root.getAttributeNames().filter((n) => n.startsWith("data-page"));

  test("the default layout leaves nothing behind", () => {
    applyLayoutToDocument(
      document,
      layout({ contentWidth: 1200, marginLeft: 10, spacingTop: 5, padding: 0, contentOnly: true }),
    );
    expect(attributes()).toHaveLength(5);
    expect(root.style.getPropertyValue("--page-padding")).toBe("0px");
    expect(root.getAttribute("data-page-width")).toBe("center");
    applyLayoutToDocument(document, DEFAULT_PAGE_LAYOUT);
    expect(attributes()).toHaveLength(0);
    expect(root.style.length).toBe(0);
  });
});
