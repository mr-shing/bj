import { useEffect } from "react";
import Header from "./components/Header";
import Hero from "./components/Hero";
import Services from "./components/Services";
import Training from "./components/Training";
import About from "./components/About";
import Experience from "./components/Experience";
import Assessment from "./components/Assessment";
import Work from "./components/Work";
import Contact from "./components/Contact";
import Footer from "./components/Footer";
import RequestDialog from "./components/RequestDialog";
import ArticleList from "./components/ArticleList";
import ArticlePage from "./components/ArticlePage";
import LatestArticles from "./components/LatestArticles";
import { findArticle } from "./articles";
import { initReveal, initTimeline } from "./fx";
import { initTracking } from "./track";

function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === "light" ? "dark" : "light";
  root.dataset.theme = next;
  try { localStorage.setItem("bj-theme", next); } catch { /* storage blocked */ }
  dispatchEvent(new CustomEvent("bj:theme"));
}

function staticStage() {
  document.getElementById("stage")?.classList.add("static");
  dispatchEvent(new CustomEvent("bj:ready"));
}

/** "/articles/slug/" and "/articles/slug" render the same page. */
const normalize = (p: string) => p.replace(/\/+$/, "") || "/";

export default function App({ path = "/" }: { path?: string }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("ready", "in");
    const cleanups = [initReveal(), initTimeline(), initTracking()];

    // three.js is a separate chunk, loaded once the page has settled so the text never waits for it.
    // Article pages have no hero scene, so they never load it.
    const start = () => import("./scene/scene").then((m) => m.initScene({ fromLogo: false })).catch(staticStage);
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    let timer = 0;
    if (path !== "/" || saveData) staticStage();
    else timer = window.setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : start()), 300);

    return () => {
      clearTimeout(timer);
      cleanups.forEach((off) => off());
    };
  }, [path]);

  const route = normalize(path);
  const article = route.startsWith("/articles/") ? findArticle(route.slice("/articles/".length)) : undefined;

  return (
    <>
      <a className="skip" href="#main">رفتن به محتوا</a>
      <div className="site">
        {/* The stage is sticky inside this wrapper, so the 3D background stops before the footer. */}
        <div className="page">
          <div className="stage" id="stage" />
          <div className="content">
            <Header onToggleTheme={toggleTheme} />
            <main id="main">
              {route === "/" ? (
                <>
                  <Hero />
                  <Services />
                  <Assessment />
                  <Training />
                  <About />
                  <Experience />
                  <Work />
                  <LatestArticles />
                  <Contact />
                </>
              ) : article ? (
                <ArticlePage article={article} />
              ) : (
                <ArticleList />
              )}
            </main>
          </div>
        </div>
        <Footer />
        <RequestDialog />
      </div>
    </>
  );
}
