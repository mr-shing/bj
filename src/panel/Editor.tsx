import { useRef } from "react";
import type { Block } from "../articles";

const TYPES: { t: Block["t"]; label: string; hint: string }[] = [
  { t: "p", label: "بند", hint: "متن ساده" },
  { t: "h2", label: "سرتیتر", hint: "عنوان بخش" },
  { t: "ul", label: "فهرست", hint: "هر خط یک آیتم" },
  { t: "quote", label: "نقل‌قول", hint: "جمله تأکیدی" },
];

const blank = (t: Block["t"]): Block => (t === "ul" ? { t: "ul", items: [""] } : ({ t, text: "" } as Block));
const textOf = (b: Block) => (b.t === "ul" ? b.items.join("\n") : b.text);
const fa = (n: number) => n.toLocaleString("fa-IR");

const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};

/** Block editor: one box per paragraph, heading, list or quote. */
export default function Editor({ blocks, onChange }: { blocks: Block[]; onChange: (next: Block[]) => void }) {
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);

  const update = (i: number, block: Block) => onChange(blocks.map((b, j) => (j === i ? block : b)));
  const add = (t: Block["t"]) => {
    const at = blocks.length;
    onChange([...blocks, blank(t)]);
    requestAnimationFrame(() => refs.current[at]?.focus());
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = blocks.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const remove = (i: number) => onChange(blocks.filter((_, j) => j !== i));
  const setText = (i: number, value: string) => {
    const b = blocks[i];
    update(i, b.t === "ul" ? { t: "ul", items: value.split("\n") } : ({ t: b.t, text: value } as Block));
  };
  const setType = (i: number, t: Block["t"]) => {
    const text = textOf(blocks[i]);
    update(i, t === "ul" ? { t: "ul", items: text.split("\n") } : ({ t, text } as Block));
  };

  const words = blocks.reduce(
    (n, b) => n + textOf(b).trim().split(/\s+/).filter(Boolean).length,
    0,
  );

  return (
    <div className="editor">
      <div className="editor-bar">
        <span>افزودن</span>
        {TYPES.map((type) => (
          <button key={type.t} className="btn small ghost" type="button" onClick={() => add(type.t)}>
            + {type.label}
          </button>
        ))}
      </div>

      {blocks.length === 0 ? (
        <p className="panel-empty">هنوز متنی نیست. با «+ بند» شروع کنید.</p>
      ) : (
        <ol className="editor-blocks">
          {blocks.map((b, i) => {
            const type = TYPES.find((x) => x.t === b.t);
            return (
              <li key={i} className={`editor-block is-${b.t}`}>
                <div className="editor-tools">
                  <select value={b.t} onChange={(e) => setType(i, e.target.value as Block["t"])} aria-label="نوع بند">
                    {TYPES.map((type2) => (
                      <option key={type2.t} value={type2.t}>
                        {type2.label}
                      </option>
                    ))}
                  </select>
                  <span className="editor-hint">{type?.hint}</span>
                  <div className="editor-moves">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="یک بند بالاتر">
                      ↑
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label="یک بند پایین‌تر">
                      ↓
                    </button>
                    <button type="button" onClick={() => remove(i)} aria-label="حذف این بند">
                      ×
                    </button>
                  </div>
                </div>
                <textarea
                  ref={(el) => {
                    refs.current[i] = el;
                    grow(el);
                  }}
                  rows={b.t === "p" ? 3 : 1}
                  value={textOf(b)}
                  placeholder={b.t === "ul" ? "هر خط یک آیتم" : b.t === "h2" ? "عنوان بخش" : "متن"}
                  onChange={(e) => {
                    setText(i, e.target.value);
                    grow(e.currentTarget);
                  }}
                />
              </li>
            );
          })}
        </ol>
      )}

      <p className="editor-foot">
        <span>{fa(words)} کلمه</span>
        <span>در فهرست، هر خط یک آیتم است.</span>
      </p>
    </div>
  );
}
