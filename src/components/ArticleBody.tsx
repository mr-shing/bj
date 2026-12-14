import type { Block } from "../articles";

/** The article text. server.js and the panel preview both use this one renderer. */
export default function ArticleBody({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.t === "h2") return <h2 key={i}>{b.text}</h2>;
        if (b.t === "ul")
          return (
            <ul key={i}>
              {b.items.map((item, j) => (
                <li key={`${i}-${j}`}>{item}</li>
              ))}
            </ul>
          );
        if (b.t === "quote") return <blockquote key={i}>{b.text}</blockquote>;
        return <p key={i}>{b.text}</p>;
      })}
    </>
  );
}
