import { useState } from "react";
import { articleCover, articlePath, getArticles, newestFirst, type Article } from "../articles";
import ArticleCard from "./ArticleCard";
import Eyebrow from "./Eyebrow";
import Icon from "./Icon";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** The newest article gets a wide card at the top of the page. */
function Featured({ article }: { article: Article }) {
  const path = articlePath(article.slug);
  const cover = articleCover(article);
  return (
    <article className="art-feature glass">
      <div className={cover ? "feat-art has-img" : "feat-art"} aria-hidden={cover ? undefined : "true"}>
        {cover ? <img src={cover} alt={article.title} loading="lazy" /> : <Icon name="power" />}
        <span>{article.category}</span>
      </div>
      <div className="feat-body">
        <p className="art-meta">
          <span className="tag">تازه‌ترین مقاله</span>
          <time dateTime={article.date}>{article.dateFa}</time>
          <span>{fa(article.minutes)} دقیقه مطالعه</span>
        </p>
        <h2>
          <a href={path}>{article.title}</a>
        </h2>
        <p>{article.lead}</p>
        <a className="btn hot" href={path}>
          خواندن مقاله <Icon name="arrow" />
        </a>
      </div>
    </article>
  );
}

/** Index page: /articles */
export default function ArticleList() {
  const all = newestFirst(getArticles());
  const cats = Array.from(new Set(all.map((a) => a.category)));
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const term = q.trim();
  // Without a filter the page shows the featured article, then the rest.
  const bare = !cat && !term;
  const cards = all.filter(
    (a) => (!cat || a.category === cat) && (!term || `${a.title} ${a.description} ${a.category}`.includes(term)),
  );
  const shown = bare ? cards.filter((a) => a !== all[0]) : cards;

  return (
    <section className="articles blog" id="articles" aria-labelledby="articles-title">
      <div className="wrap">
        <header className="blog-head">
          <Eyebrow>مقالات آموزشی</Eyebrow>
          <h1 id="articles-title" data-reveal>
            دفترچه رشد کسب‌وکار
          </h1>
          <p className="lead" data-reveal>
            هر مقاله یک مسئله رایج را با عدد و مثال توضیح می‌دهد. کوتاه، عملی و بدون اصطلاح پیچیده.
          </p>
          {all.length > 0 && (
            <ul className="blog-stats">
              <li>
                <b>{fa(all.length)}</b> مقاله
              </li>
              <li>
                <b>{fa(cats.length)}</b> موضوع
              </li>
              <li>هر مقاله زیر ۱۰ دقیقه</li>
            </ul>
          )}
        </header>

        {all.length === 0 ? (
          <p className="blog-empty">هنوز مقاله‌ای منتشر نشده است. به‌زودی.</p>
        ) : (
          <>
            {bare && <Featured article={all[0]} />}

            <div className="blog-bar">
              <div className="blog-cats" role="group" aria-label="فیلتر موضوع">
                <button type="button" className={!cat ? "on" : undefined} aria-pressed={!cat} onClick={() => setCat("")}>
                  همه
                </button>
                {cats.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={cat === c ? "on" : undefined}
                    aria-pressed={cat === c}
                    onClick={() => setCat(cat === c ? "" : c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <label className="blog-search">
                <Icon name="search" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="جست‌وجو در مقاله‌ها"
                  aria-label="جست‌وجو در مقاله‌ها"
                />
              </label>
            </div>

            <p className="blog-count" role="status" aria-live="polite">
              {fa(shown.length)} مقاله{cat ? ` در «${cat}»` : ""}
              {term ? ` برای «${term}»` : ""}
            </p>

            {shown.length > 0 ? (
              <div className="art-grid">
                {shown.map((a) => (
                  <ArticleCard key={a.slug} article={a} />
                ))}
              </div>
            ) : (
              <p className="blog-empty">مقاله‌ای با این فیلتر پیدا نشد. فیلتر را پاک کنید.</p>
            )}

            <div className="blog-cta glass">
              <p>موضوعی هست که دوست دارید درباره‌اش بنویسم؟ بنویسید تا در مقاله بعدی به آن بپردازم.</p>
              <a className="btn" href="/#contact" data-track="req:articles">
                <Icon name="send" />
                پیشنهاد موضوع
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
