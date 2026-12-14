import { articleCover, newestFirst } from "../articles";
import type { Article } from "../articles";
import { getArticles } from "../articles";
import ArticleBody from "./ArticleBody";
import ArticleCard from "./ArticleCard";
import Icon from "./Icon";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** One article page: /articles/slug */
export default function ArticlePage({ article }: { article: Article }) {
  const cover = articleCover(article);
  const others = newestFirst(getArticles())
    .filter((a) => a.slug !== article.slug)
    .slice(0, 2);

  return (
    <article className="article" aria-labelledby="article-title">
      <div className="wrap article-wrap">
        <nav className="crumbs" aria-label="مسیر صفحه">
          <a href="/">خانه</a>
          <span aria-hidden="true">/</span>
          <a href="/articles">مقالات</a>
          <span aria-hidden="true">/</span>
          <span>{article.category}</span>
        </nav>

        <header className="article-head">
          <p className="art-meta">
            <span className="tag">{article.category}</span>
            <time dateTime={article.date}>{article.dateFa}</time>
            <span>{fa(article.minutes)} دقیقه مطالعه</span>
          </p>
          <h1 id="article-title">{article.title}</h1>
          <p className="article-lead">{article.lead}</p>
        </header>

        {cover && (
          <figure className="article-cover">
            <img src={cover} alt="" width={1200} height={630} />
          </figure>
        )}

        <div className="article-body">
          <ArticleBody blocks={article.blocks} />
        </div>

        <div className="article-foot">
          <span className="tag">{article.category}</span>
          <a className="article-back" href="/articles">
            <Icon name="arrow" />
            همه مقاله‌ها
          </a>
        </div>

        <div className="article-cta glass">
          <p>
            می‌خواهید همین موضوع را روی کسب‌وکار خودتان بررسی کنیم؟ جلسه اول یک ساعت است و رایگان.
          </p>
          <a className="btn hot" href="/#contact" data-track="req:article">
            <Icon name="calendar" />
            درخواست مشاوره
          </a>
        </div>

        {others.length > 0 && (
          <section className="article-more" aria-labelledby="more-title">
            <h2 id="more-title">مقاله‌های دیگر</h2>
            <div className="art-grid">
              {others.map((a) => (
                <ArticleCard key={a.slug} article={a} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
