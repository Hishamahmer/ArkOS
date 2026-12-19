import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { initDesktopBridge } from "./desktopBridge";
import { App } from "./App";
import "./workbench.css";

initDesktopBridge();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={<div role="status" className="desk-empty">Opening ArkOS...</div>}><App /></Suspense>
  </StrictMode>
);
