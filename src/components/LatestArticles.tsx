import { articleCover, articlePath, getArticles, newestFirst } from "../articles";
import Eyebrow from "./Eyebrow";
import Icon from "./Icon";

/** Home-page section: a short, plain list of the newest articles (four at most). */
export default function LatestArticles() {
  const LATEST = newestFirst(getArticles()).slice(0, 4);
  if (LATEST.length === 0) return null;
  return (
    <section className="latest" id="articles" aria-labelledby="latest-title">
      <div className="wrap">
        <div className="latest-head">
          <div>
            <Eyebrow>مقالات آموزشی</Eyebrow>
            <h2 id="latest-title" data-reveal>
              تازه‌ترین مقاله‌ها
            </h2>
          </div>
          <a className="latest-all" href="/articles">
            همه مقاله‌ها <Icon name="arrow" />
          </a>
        </div>
        <ul className="latest-list">
          {LATEST.map((a) => {
            const cover = articleCover(a);
            return (
              <li key={a.slug} className="glass" data-reveal>
                <a href={articlePath(a.slug)}>
                  <span className={cover ? "latest-thumb has-img" : "latest-thumb"} aria-hidden="true">
                    {cover ? <img src={cover} alt="" loading="lazy" decoding="async" /> : <Icon name="power" />}
                  </span>
                  <span className="latest-body">
                    <span className="latest-cat">{a.category}</span>
                    <span className="latest-name">{a.title}</span>
                    <span className="latest-meta">
                      {a.dateFa} · {a.minutes.toLocaleString("fa-IR")} دقیقه
                    </span>
                  </span>
                  <Icon name="arrow" />
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
