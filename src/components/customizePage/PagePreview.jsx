import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { applyLayoutToDocument, computePageFrame } from "../../utils/pageLayout";
import { applySidebarToSnapshot } from "../../utils/pageSnapshot";

const MAX_HEIGHT = 340;

const percent = (value) => `${Math.round(value * 100)}%`;

/** One line saying what the user will get, in the same numbers the page uses. */
function describe(frame, layout) {
  const size = `${Math.round(frame.pageWidth)} × ${Math.round(frame.pageHeight)} px`;
  if (frame.tooSmall) {
    return `This window is too small to show that page size, so the page fills the window here: ${size}.`;
  }
  if (frame.fitted) {
    return `${size}, shown at ${percent(frame.shownScale)} instead of ${layout.scale}% so that all of it fits this window.`;
  }
  return `${size}, shown at ${percent(frame.shownScale)}.`;
}

/**
 * The user's window in miniature, with the page placed in it by the same
 * calculation the live page uses.
 */
export default function PagePreview({ snapshot, layout, windowSize }) {
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(0);

  useLayoutEffect(() => {
    const measure = () => setBoxWidth(boxRef.current?.parentElement?.clientWidth || 0);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const applyLayout = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc?.body) return;
    applyLayoutToDocument(doc, layout);
    applySidebarToSnapshot(doc, layout.sidebar);
  }, [layout]);
  useEffect(applyLayout, [applyLayout]);

  const frame = computePageFrame(layout, windowSize.width, windowSize.height);
  const mini = Math.min(boxWidth / windowSize.width, MAX_HEIGHT / windowSize.height);

  return (
    <>
      <div
        ref={boxRef}
        className="customize-page-preview mx-auto"
        style={{ width: windowSize.width * mini, height: windowSize.height * mini }}
      >
        <div
          className={`page-frame-area ${frame.boxed ? "is-boxed" : ""}`}
          style={{
            left: frame.left * mini,
            top: frame.top * mini,
            width: frame.width * mini,
            height: frame.height * mini,
          }}
        >
          <iframe
            ref={frameRef}
            title="Page preview"
            // Same origin so the draft can be applied to it; no scripts run in it.
            sandbox="allow-same-origin"
            srcDoc={snapshot}
            onLoad={applyLayout}
            tabIndex={-1}
            aria-hidden="true"
            style={{
              width: frame.pageWidth,
              height: frame.pageHeight,
              transform: `scale(${frame.shownScale * mini})`,
            }}
          />
        </div>
      </div>
      <p className="small text-muted text-center mt-2 mb-0" aria-live="polite">
        {describe(frame, layout)}
      </p>
    </>
  );
}
