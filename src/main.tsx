import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import { setArticles, type Article } from "./articles";
import "./styles.css";

// The server puts the published articles in the page so the first render matches its HTML.
const data = document.getElementById("articles-data");
if (data?.textContent) {
  try {
    setArticles(JSON.parse(data.textContent) as Article[]);
  } catch {
    /* fall back to the built-in list */
  }
}

const el = document.getElementById("root")!;
const app = (
  <StrictMode>
    <App path={window.location.pathname} />
  </StrictMode>
);

// Production HTML is rendered by server.js; dev serves an empty root.
if (el.hasChildNodes()) hydrateRoot(el, app);
else createRoot(el).render(app);
