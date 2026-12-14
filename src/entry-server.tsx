import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import App from "./App";
import { ABOUT, FAQ, PERSON, SERVICES, SITE } from "./data";
import { articlePath, findArticle, getArticles, setArticles } from "./articles";

// The SSR entry. server.js loads .ssr/entry-server.js and calls renderPage() for every page,
// so an article published in the panel is live without a rebuild.
export { setArticles, getArticles };

const abs = (p: string) => new URL(p, SITE.url).href;

interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  type: "profile" | "website" | "article";
  image: string;
  published?: string;
  modified?: string;
}

/** Title, description and canonical for one page. Crawlers and link previews read these. */
function pageMeta(pathname = "/"): PageMeta {
  if (pathname === "/articles") {
    return {
      title: `مقالات آموزشی | ${PERSON.name}`,
      description:
        "مقاله‌های کوتاه و عملی درباره فروش، دیجیتال مارکتینگ و رشد کسب‌وکار؛ از تجربه کار با فروشگاه‌های اینترنتی و شرکت‌های ایرانی.",
      canonical: abs("/articles"),
      type: "website",
      image: abs("/og-bj.jpg"),
    };
  }
  const article = pathname.startsWith("/articles/") ? findArticle(pathname.slice("/articles/".length)) : undefined;
  if (article) {
    return {
      title: `${article.title} | ${PERSON.name}`,
      description: article.description,
      canonical: abs(articlePath(article.slug)),
      type: "article",
      image: abs(article.image),
      published: article.date,
      modified: article.date,
    };
  }
  return { title: SITE.title, description: SITE.description, canonical: abs("/"), type: "profile", image: abs("/og-bj.jpg") };
}

// schema.org data for the page head, built from the same content the page shows.
function structuredData(pathname = "/") {
  const id = (frag: string) => `${SITE.url}#${frag}`;
  const address = { "@type": "PostalAddress", addressLocality: PERSON.city, addressRegion: PERSON.city, addressCountry: "IR" };
  const person = {
    "@type": "Person",
    "@id": id("person"),
    name: PERSON.name,
    alternateName: "Behzad Jamshidi",
    jobTitle: PERSON.role,
    url: SITE.url,
    // Switches to the portrait as soon as ABOUT.photo is set.
    image: ABOUT.photo ? abs(ABOUT.photo) : abs("/brand/logo-512.png"),
    email: `mailto:${PERSON.email}`,
    telephone: `+${PERSON.phoneIntl}`,
    address,
    knowsAbout: ["مشاوره کسب‌وکار", "توسعه کسب‌وکار", "دیجیتال مارکتینگ", "فروش آنلاین", "سیستم‌های پرداخت", "هویت برند", "CRM"],
    sameAs: [PERSON.socials.linkedin, PERSON.socials.instagram],
  };
  const website = { "@type": "WebSite", "@id": id("website"), url: SITE.url, name: PERSON.name, inLanguage: "fa-IR" };

  const article = pathname.startsWith("/articles/") ? findArticle(pathname.slice("/articles/".length)) : undefined;
  if (article) {
    return {
      "@context": "https://schema.org",
      "@graph": [
        website,
        person,
        {
          "@type": "Article",
          "@id": `${abs(articlePath(article.slug))}#article`,
          headline: article.title,
          description: article.description,
          inLanguage: "fa-IR",
          datePublished: article.date,
          dateModified: article.date,
          articleSection: article.category,
          image: abs(article.image),
          mainEntityOfPage: abs(articlePath(article.slug)),
          author: { "@id": id("person") },
          publisher: { "@id": id("service") },
          isPartOf: { "@id": id("website") },
        },
        {
          "@type": "BreadcrumbList",
          "@id": `${abs(articlePath(article.slug))}#crumbs`,
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "خانه", item: abs("/") },
            { "@type": "ListItem", position: 2, name: "مقالات", item: abs("/articles") },
            { "@type": "ListItem", position: 3, name: article.title, item: abs(articlePath(article.slug)) },
          ],
        },
      ],
    };
  }

  if (pathname === "/articles") {
    return {
      "@context": "https://schema.org",
      "@graph": [
        website,
        person,
        {
          "@type": "CollectionPage",
          "@id": abs("/articles#page"),
          url: abs("/articles"),
          name: `مقالات آموزشی | ${PERSON.name}`,
          inLanguage: "fa-IR",
          isPartOf: { "@id": id("website") },
          mainEntity: {
            "@type": "ItemList",
            itemListElement: getArticles().map((a, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: abs(articlePath(a.slug)),
              name: a.title,
            })),
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "خانه", item: abs("/") },
            { "@type": "ListItem", position: 2, name: "مقالات", item: abs("/articles") },
          ],
        },
      ],
    };
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      website,
      {
        "@type": "ProfilePage",
        "@id": id("profile"),
        url: SITE.url,
        name: SITE.title,
        description: SITE.description,
        inLanguage: "fa-IR",
        isPartOf: { "@id": id("website") },
        mainEntity: { "@id": id("person") },
      },
      person,
      {
        "@type": "ProfessionalService",
        "@id": id("service"),
        name: `مشاوره کسب‌وکار و دیجیتال مارکتینگ ${PERSON.name}`,
        url: SITE.url,
        image: abs("/og-bj.jpg"),
        logo: abs("/brand/logo-512.png"),
        telephone: `+${PERSON.phoneIntl}`,
        email: PERSON.email,
        address,
        areaServed: [{ "@type": "City", name: PERSON.city }, { "@type": "Country", name: "ایران" }],
        founder: { "@id": id("person") },
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "خدمات",
          itemListElement: SERVICES.map((s) => ({
            "@type": "Offer",
            itemOffered: { "@type": "Service", name: s.title, description: s.description },
          })),
        },
      },
      {
        "@type": "FAQPage",
        "@id": id("faq"),
        mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

const render = (pathname: string) =>
  renderToString(
    <StrictMode>
      <App path={pathname} />
    </StrictMode>,
  );

const esc = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

function setTag(html: string, pattern: RegExp, value: string, label: string) {
  if (!pattern.test(html)) throw new Error(`renderPage: ${label} not found in index.html`);
  return html.replace(pattern, value);
}

/**
 * Fills the built index.html with one page: its head tags, JSON-LD, React markup and the
 * article list the browser must start from.
 * @param template the built dist/index.html (empty root)
 */
export function renderPage(template: string, pathname = "/") {
  const meta = pageMeta(pathname);
  let html = template;
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(meta.title)}</title>`, "title");
  html = setTag(html, /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/, `<meta name="description" content="${esc(meta.description)}" />`, "description");
  html = setTag(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(meta.canonical)}" />`, "canonical");
  html = setTag(html, /<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${meta.type}" />`, "og:type");
  html = setTag(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(meta.canonical)}" />`, "og:url");
  html = setTag(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(meta.title)}" />`, "og:title");
  html = setTag(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(meta.description)}" />`, "og:description");
  html = setTag(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(meta.image)}" />`, "og:image");
  html = setTag(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(meta.title)}" />`, "twitter:title");
  html = setTag(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(meta.description)}" />`, "twitter:description");
  html = setTag(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(meta.image)}" />`, "twitter:image");

  const extra = meta.published
    ? `<meta property="article:published_time" content="${meta.published}" />` +
      `<meta property="article:modified_time" content="${meta.modified}" />`
    : "";
  const json = safeJson(structuredData(pathname));
  const articles = safeJson(getArticles());

  return html
    // email_off: stop Cloudflare's email obfuscation rewriting the markup React hydrates.
    .replace('<div id="root"></div>', `<!--email_off--><div id="root">${render(pathname)}</div><!--email_on-->`)
    .replace("<!--structured-data-->", `${extra}<script type="application/ld+json">${json}</script>`)
    .replace("</body>", `<script type="application/json" id="articles-data">${articles}</script></body>`);
}

/** Every page with a sitemap entry: the site, the article list and each article. */
export function sitemapXml() {
  const today = new Date().toISOString().slice(0, 10);
  const routes = ["/", "/articles", ...getArticles().map((a) => articlePath(a.slug))];
  const entries = routes.map((route) => ({
    loc: abs(route),
    lastmod: pageMeta(route).published || today,
    priority: route === "/" ? "1.0" : route === "/articles" ? "0.8" : "0.6",
  }));
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>\n`)
      .join("") +
    "</urlset>\n"
  );
}
