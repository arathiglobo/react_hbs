// Customize Page — the settings model and the geometry.
//
// Pure functions only (no storage, no React), so the live page and the preview
// in the Customize Page modal are calculated by exactly the same code. What a
// setting does to the browser window is in pageLayoutRuntime.js.
//
// The limits below are repeated in the backend's PageLayoutSettings.java.

export const PAGE_SIZES = [
  { value: "full", label: "Full Width" },
  { value: "desktop", label: "Standard Desktop", width: 1440, height: 900 },
  { value: "laptop", label: "Laptop", width: 1366, height: 768 },
  { value: "small-laptop", label: "Small Laptop", width: 1280, height: 720 },
  { value: "tablet", label: "Tablet", width: 768, height: 1024 },
  { value: "mobile", label: "Mobile", width: 375, height: 812 },
  { value: "custom", label: "Custom Size" },
];

export const SCALES = [50, 60, 70, 80, 90, 100, 110, 125, 150];

export const ORIENTATIONS = [
  { value: "auto", label: "Automatic" },
  { value: "landscape", label: "Landscape" },
  { value: "portrait", label: "Portrait" },
];

// 0 = no limit, the content column fills the page as it always has.
export const CONTENT_WIDTHS = [0, 1600, 1400, 1200, 1000, 800];

export const CONTENT_ALIGNMENTS = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

// null = keep the padding each page sets for itself.
export const PADDINGS = [null, 0, 8, 16, 24, 32, 48, 64];

export const SIDEBAR_MODES = [
  { value: "auto", label: "Use the sidebar button" },
  { value: "shown", label: "Shown" },
  { value: "hidden", label: "Hidden" },
];

export const NUMBER_LIMITS = {
  customWidth: { min: 320, max: 3840 },
  customHeight: { min: 400, max: 2160 },
  marginLeft: { min: 0, max: 200 },
  marginRight: { min: 0, max: 200 },
  spacingTop: { min: 0, max: 200 },
  spacingBottom: { min: 0, max: 200 },
};

export const DEFAULT_PAGE_LAYOUT = Object.freeze({
  pageSize: "full",
  customWidth: 1280,
  customHeight: 720,
  scale: 100,
  orientation: "auto",
  contentWidth: 0,
  contentAlign: "center",
  marginLeft: 0,
  marginRight: 0,
  spacingTop: 0,
  spacingBottom: 0,
  padding: null,
  sidebar: "auto",
  contentOnly: false,
});

// The pages are not designed for anything narrower than this.
const MIN_LAYOUT_WIDTH = 320;
// A page size that would have to be drawn smaller than this to fit the window (a
// desktop page on a phone) is not readable: the window's own size is used instead.
const MIN_FITTED_SCALE = 0.4;

const oneOf = (options, value, fallback) =>
  options.some((o) => (o !== null && typeof o === "object" ? o.value : o) === value)
    ? value
    : fallback;

/** The error text for a number field, or "" when the value may be saved. */
export function numberError(field, value) {
  const { min, max } = NUMBER_LIMITS[field];
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text) || Number(text) < min || Number(text) > max) {
    return `Enter a whole number from ${min} to ${max}.`;
  }
  return "";
}

/** Any input (saved JSON, a half-typed draft, null) → a complete, valid layout. */
export function normalizePageLayout(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const d = DEFAULT_PAGE_LAYOUT;
  const number = (field) => (numberError(field, s[field]) ? d[field] : Number(s[field]));
  return {
    pageSize: oneOf(PAGE_SIZES, s.pageSize, d.pageSize),
    customWidth: number("customWidth"),
    customHeight: number("customHeight"),
    scale: oneOf(SCALES, s.scale, d.scale),
    orientation: oneOf(ORIENTATIONS, s.orientation, d.orientation),
    contentWidth: oneOf(CONTENT_WIDTHS, s.contentWidth, d.contentWidth),
    contentAlign: oneOf(CONTENT_ALIGNMENTS, s.contentAlign, d.contentAlign),
    marginLeft: number("marginLeft"),
    marginRight: number("marginRight"),
    spacingTop: number("spacingTop"),
    spacingBottom: number("spacingBottom"),
    padding: oneOf(PADDINGS, s.padding, d.padding),
    sidebar: oneOf(SIDEBAR_MODES, s.sidebar, d.sidebar),
    contentOnly: s.contentOnly === true,
  };
}

export function isSamePageLayout(a, b) {
  return Object.keys(DEFAULT_PAGE_LAYOUT).every((key) => a[key] === b[key]);
}

/** True when the page must be laid out at a size other than the window's own. */
export function needsFrame(layout) {
  return layout.pageSize !== "full" || layout.scale !== 100;
}

/** The chosen page size in pixels, orientation applied; null for Full Width. */
export function pageDimensions(layout) {
  if (layout.pageSize === "full") return null;
  const preset = PAGE_SIZES.find((p) => p.value === layout.pageSize);
  const width = layout.pageSize === "custom" ? layout.customWidth : preset.width;
  const height = layout.pageSize === "custom" ? layout.customHeight : preset.height;
  const longer = Math.max(width, height);
  const shorter = Math.min(width, height);
  if (layout.orientation === "landscape") return { width: longer, height: shorter };
  if (layout.orientation === "portrait") return { width: shorter, height: longer };
  return { width, height };
}

/**
 * Where the page goes in a window of windowWidth × windowHeight.
 *
 *   pageWidth / pageHeight   the size the page is laid out at
 *   shownScale               how large it is drawn (1 = 100%)
 *   left, top, width, height the rectangle it covers in the window
 *   fitted                   drawn smaller than asked, so nothing is cut off
 *   tooSmall                 window too small for this size; window size used
 *   boxed                    the page does not fill the window
 */
export function computePageFrame(layout, windowWidth, windowHeight) {
  const scale = layout.scale / 100;
  const size = pageDimensions(layout);
  const fit = size
    ? Math.min(1, windowWidth / (size.width * scale), windowHeight / (size.height * scale))
    : 1;
  const tooSmall = fit < 1 && scale * fit < MIN_FITTED_SCALE;

  if (!size || tooSmall) {
    // 150% on a phone would leave 250px to lay the page out in.
    const shownScale = Math.min(scale, Math.max(windowWidth / MIN_LAYOUT_WIDTH, 0.1));
    return {
      pageWidth: windowWidth / shownScale,
      pageHeight: windowHeight / shownScale,
      shownScale,
      left: 0,
      top: 0,
      width: windowWidth,
      height: windowHeight,
      fitted: shownScale < scale,
      tooSmall,
      boxed: false,
    };
  }

  const shownScale = scale * fit;
  const width = size.width * shownScale;
  const height = size.height * shownScale;
  return {
    pageWidth: size.width,
    pageHeight: size.height,
    shownScale,
    left: Math.max(0, Math.round((windowWidth - width) / 2)),
    top: Math.max(0, Math.round((windowHeight - height) / 2)),
    width,
    height,
    fitted: fit < 1,
    tooSmall: false,
    boxed: true,
  };
}

/**
 * Puts the content-column settings on a document as attributes and variables;
 * styles/CustomizePage.css does the rest. A setting left at its default adds
 * nothing, so an uncustomized page is styled exactly as before.
 */
export function applyLayoutToDocument(doc, layout) {
  const root = doc.documentElement;
  const set = (attribute, value) => {
    if (value === null || value === false) root.removeAttribute(attribute);
    else root.setAttribute(attribute, value === true ? "" : String(value));
  };
  const setPx = (variable, value) => {
    if (value === null) root.style.removeProperty(variable);
    else root.style.setProperty(variable, `${value}px`);
  };
  const limited = layout.contentWidth > 0;
  const hasMargins = layout.marginLeft > 0 || layout.marginRight > 0;
  const hasSpacing = layout.spacingTop > 0 || layout.spacingBottom > 0;

  set("data-page-width", limited ? layout.contentAlign : null);
  set("data-page-margins", hasMargins);
  set("data-page-spacing", hasSpacing);
  set("data-page-padding", layout.padding !== null);
  set("data-page-content-only", layout.contentOnly);

  setPx("--page-width", limited ? layout.contentWidth : null);
  setPx("--page-margin-left", hasMargins ? layout.marginLeft : null);
  setPx("--page-margin-right", hasMargins ? layout.marginRight : null);
  setPx("--page-spacing-top", hasSpacing ? layout.spacingTop : null);
  setPx("--page-spacing-bottom", hasSpacing ? layout.spacingBottom : null);
  setPx("--page-padding", layout.padding);
}
