// A still copy of the page on screen, for the Customize Page preview.
//
// The preview has to show the real page at another size, but opening the page a
// second time would repeat its API calls (a booking page would ask the supplier
// for a second prebook). So the DOM is copied instead: same markup, same
// stylesheets, no scripts. Shown in an <iframe> of the chosen size, the copy
// goes through the same breakpoints as the page itself.

const NOT_THE_PAGE =
  "script, noscript, .modal, .modal-backdrop, .offcanvas, .offcanvas-backdrop, .swal2-container, .dropdown-menu.show, .customize-page-floating";

const escapeAttribute = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function styleMarkup(doc) {
  return Array.from(doc.querySelectorAll('style, link[rel~="stylesheet"]'))
    .map((node) => {
      if (node.tagName === "LINK") {
        return `<link rel="stylesheet" href="${escapeAttribute(node.href)}">`;
      }
      // react-select's styles are added as rules, leaving the tag itself empty.
      let css = node.textContent;
      if (!css.trim()) {
        try {
          css = Array.from(node.sheet?.cssRules || []).map((r) => r.cssText).join("\n");
        } catch (_) {
          css = "";
        }
      }
      return css ? `<style>${css}</style>` : "";
    })
    .join("\n");
}

// cloneNode copies markup, not what was typed or drawn since.
function copyLiveState(source, copy) {
  const from = source.querySelectorAll("input, textarea, select, canvas, iframe");
  const to = copy.querySelectorAll("input, textarea, select, canvas, iframe");
  from.forEach((live, i) => {
    const still = to[i];
    if (!still) return;
    switch (live.tagName) {
      case "INPUT":
        if (live.type === "checkbox" || live.type === "radio") {
          still.toggleAttribute("checked", live.checked);
        } else if (live.type !== "password" && live.type !== "file") {
          still.setAttribute("value", live.value);
        }
        break;
      case "TEXTAREA":
        still.textContent = live.value;
        break;
      case "SELECT":
        Array.from(still.options).forEach((option, n) =>
          option.toggleAttribute("selected", n === live.selectedIndex),
        );
        break;
      case "CANVAS": {
        const image = copy.ownerDocument.createElement("img");
        try {
          image.src = live.toDataURL();
        } catch (_) {
          /* a canvas with foreign images cannot be read; leave it blank */
        }
        image.className = live.className;
        image.style.cssText = live.style.cssText;
        image.style.maxWidth = "100%";
        still.replaceWith(image);
        break;
      }
      default: {
        // An embedded PDF: keep its place, do not download it again.
        const blank = copy.ownerDocument.createElement("div");
        blank.className = live.className;
        blank.style.cssText = `${live.style.cssText};background:#e9ecef`;
        still.replaceWith(blank);
      }
    }
  });
}

/** The page of `doc` as one HTML string, for an <iframe srcDoc>. */
export function createPageSnapshot(doc) {
  const body = doc.body.cloneNode(true);
  copyLiveState(doc.body, body);
  body.querySelectorAll(NOT_THE_PAGE).forEach((node) => node.remove());
  // Room for the sidebar when it is closed now and the draft opens it.
  if (!body.querySelector("aside.sidebar")) {
    const main = body.querySelector("#root main");
    if (main && body.querySelector(".topbar")) {
      const sidebar = doc.createElement("aside");
      sidebar.className = "sidebar d-none d-lg-flex";
      sidebar.setAttribute("data-page-sidebar-closed", "");
      sidebar.style.height = "calc(100vh - 60px)";
      main.before(sidebar);
    }
  }

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<base href="${escapeAttribute(doc.baseURI)}">
${styleMarkup(doc)}
<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>
</head><body>${body.innerHTML}</body></html>`;
}

/** The snapshot has no Sidebar component, so open / close its copy here. */
export function applySidebarToSnapshot(doc, mode) {
  const sidebar = doc.querySelector("aside.sidebar");
  if (!sidebar) return;
  const closedNow = sidebar.hasAttribute("data-page-sidebar-closed");
  const closed = mode === "hidden" || (mode === "auto" && closedNow);
  if (closed) sidebar.style.setProperty("display", "none", "important");
  else sidebar.style.removeProperty("display");
}
