import { createRoot } from "react-dom/client";
import "../styles.css";
import Panel from "./Panel";

// Same saved theme as the main site; the panel has no inline script because of CSP.
try {
  const t = localStorage.getItem("bj-theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch { /* storage blocked */ }

createRoot(document.getElementById("root")!).render(<Panel />);
