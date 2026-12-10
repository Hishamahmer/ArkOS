import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { initDesktopBridge } from "./desktopBridge";
import { App } from "./App";

initDesktopBridge();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
