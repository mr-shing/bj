import { articleCover, articlePath, type Article } from "../articles";
import Icon from "./Icon";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** One article in a list: a cover, category, title, short text and reading time. */
export default function ArticleCard({ article }: { article: Article }) {
  const path = articlePath(article.slug);
  const cover = articleCover(article);
  return (
    <article className="art-card glass" data-reveal>
      <div className={cover ? "art-cover has-img" : "art-cover"}>
        {cover ? <img src={cover} alt="" loading="lazy" /> : <Icon name="power" />}
        <span className="art-time">{fa(article.minutes)} دقیقه</span>
      </div>
      <div className="art-body">
        <p className="art-meta">
          <span className="tag">{article.category}</span>
          <time dateTime={article.date}>{article.dateFa}</time>
        </p>
        <h3>
          <a href={path}>{article.title}</a>
        </h3>
        <p className="art-ex">{article.description}</p>
        <a className="more" href={path}>
          خواندن مقاله <Icon name="arrow" />
        </a>
      </div>
    </article>
  );
}
