import { createRoot } from "react-dom/client";
import App from "./app/App";
import AppErrorBoundary from "./app/AppErrorBoundary";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
