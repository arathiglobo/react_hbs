import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Spinner } from "react-bootstrap";
import CustomizePageModal from "./CustomizePageModal";
import useWindowSize from "./useWindowSize";
import { computePageFrame } from "../../utils/pageLayout";
import {
  exposeFrameHost,
  getFramedApp,
  markFrameBlocked,
  readCachedLayout,
} from "../../utils/pageLayoutRuntime";
import { getUserName } from "../../utils/authSession";
import "../../styles/CustomizePage.css";

/**
 * The host window (see utils/pageLayoutRuntime.js): the app in a frame of the
 * chosen page size and scale. The Customize Page modal opens here rather than
 * in the frame, so it stays full size however small the page is.
 */
export default function PageFrame() {
  const frameRef = useRef(null);
  const [layout, setLayout] = useState(() => readCachedLayout(getUserName()));
  const [loaded, setLoaded] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  // Read once: the frame follows its own links; changing src would reload it.
  const [src] = useState(() => window.location.href);
  const windowSize = useWindowSize();

  useLayoutEffect(
    () =>
      exposeFrameHost({
        openCustomizePage: () => setCustomizing(true),
        onLayoutChange: setLayout,
      }),
    [],
  );

  useEffect(() => {
    const onPopState = () => getFramedApp(frameRef.current)?.followHostAddress();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const onLoad = () => {
    if (loaded) return;
    // A server that forbids framing leaves an error page we cannot read.
    if (!frameRef.current?.contentDocument?.getElementById("root")) {
      markFrameBlocked();
      window.location.reload();
      return;
    }
    setLoaded(true);
    frameRef.current.contentWindow.focus();
  };

  const save = async (next) => {
    const app = getFramedApp(frameRef.current);
    if (!app) throw new Error("The page is still loading.");
    await app.save(next);
    setCustomizing(false);
  };

  const frame = computePageFrame(layout, windowSize.width, windowSize.height);
  const sourceDocument = frameRef.current?.contentDocument;

  return (
    <div className="page-frame-host">
      <div
        className={`page-frame-area ${frame.boxed ? "is-boxed" : ""}`}
        style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
      >
        {!loaded && (
          <div className="page-frame-loading">
            <Spinner animation="border" variant="primary" role="status" aria-label="Loading" />
          </div>
        )}
        <iframe
          ref={frameRef}
          title="Desert Beds"
          src={src}
          onLoad={onLoad}
          allow="geolocation; clipboard-read; clipboard-write; fullscreen"
          style={{
            width: frame.pageWidth,
            height: frame.pageHeight,
            transform: frame.shownScale === 1 ? undefined : `scale(${frame.shownScale})`,
          }}
        />
      </div>
      {customizing && sourceDocument && (
        <CustomizePageModal
          layout={layout}
          sourceDocument={sourceDocument}
          framed
          onSave={save}
          onClose={() => setCustomizing(false)}
        />
      )}
    </div>
  );
}
