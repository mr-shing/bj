import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import ArticleBody from "../components/ArticleBody";
import type { Block } from "../articles";
import Editor from "./Editor";

interface SubData {
  score?: number;
  tier?: string;
  budget?: string;
  answers?: { q: string; a: string }[];
  type?: string;
  topic?: string;
  email?: string;
  mode?: string;
  note?: string;
  src?: string;
}
interface Submission {
  id: string;
  at: string;
  kind: "request" | "check";
  name: string;
  biz: string;
  contact: string;
  status?: string;
  data: SubData;
}

// A submission starts as "new" (the server sets it); the panel moves it on.
// The order is the way a submission moves, and the labels differ only in the first step.
type Kind = "request" | "check";
const STATUS = [
  { key: "new", request: "درخواست جدید", check: "نتیجه جدید" },
  { key: "following", request: "در حال پیگیری", check: "در حال پیگیری" },
  { key: "reviewed", request: "بررسی شده", check: "بررسی شده" },
] as const;
type StatusKey = (typeof STATUS)[number]["key"];
type Filter = "all" | StatusKey;
const statusLabel = (kind: Kind, key: StatusKey) => STATUS.find((s) => s.key === key)![kind];
const statusOf = (s: Submission): StatusKey =>
  STATUS.some((st) => st.key === s.status) ? (s.status as StatusKey) : "new";
const kindLabel = (kind: Kind) => (kind === "check" ? "سنجش رشد" : "درخواست");
interface UserRow {
  username: string;
  createdAt: string;
  role: "admin" | "editor";
}

const fa = (v: string | number) => String(v).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
};
const SOURCE: Record<string, string> = { ig: "اینستاگرام" };

async function post(url: string, body?: unknown, method = "POST") {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}

function Login({ onLogin }: { onLogin: (username: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("نام کاربری و رمز را بنویسید.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await post("/api/panel/login", { username, password });
      if (res.status === 401) throw new Error("نام کاربری یا رمز درست نیست.");
      if (res.status === 429) throw new Error("تلاش زیاد. چند دقیقه بعد دوباره امتحان کنید.");
      if (!res.ok) throw new Error("ورود انجام نشد. دوباره تلاش کنید.");
      onLogin(username.trim().toLowerCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : "ورود انجام نشد.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-login">
      <form className="panel-card" onSubmit={submit} noValidate>
        <h1>پنل مدیریت</h1>
        <p className="panel-sub">برای دیدن فرم‌ها وارد شوید.</p>
        <label className="field">
          <span>نام کاربری</span>
          <input type="text" autoComplete="username" dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="field">
          <span>رمز</span>
          <input type="password" autoComplete="current-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <p className="err" role="alert">{error}</p>
        <button className="btn hot" type="submit" disabled={busy}>{busy ? "در حال ورود…" : "ورود"}</button>
      </form>
    </div>
  );
}

// A row of the table opens this popup. Escape, the X button and the backdrop all close it, and the
// status can be changed right here without closing it.
function Detail({ s, onStatus, onRemove, onClose }: { s: Submission; onStatus: (id: string, status: StatusKey) => Promise<void>; onRemove: (id: string) => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const status = statusOf(s);
  const answers = s.data.answers || [];
  const rows: [string, string][] = s.kind === "check"
    ? [
        ["امتیاز", s.data.score !== undefined ? `${fa(s.data.score)} از ۱۰۰` : ""],
        ["نتیجه", s.data.tier || ""],
        ["بودجه ماهانه", s.data.budget || ""],
      ]
    : [
        ["نوع درخواست", s.data.type || ""],
        ["موضوع آموزش", s.data.topic || ""],
        ["ترجیح جلسه", s.data.mode || ""],
        ["ایمیل", s.data.email || ""],
        ["منبع", SOURCE[s.data.src || ""] || s.data.src || ""],
        ["توضیح", s.data.note || ""],
      ];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="panel-modal"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="panel-modal-card" role="dialog" aria-modal="true" aria-labelledby="panel-modal-title">
        <header className="panel-modal-head">
          <div>
            <span className={s.kind === "check" ? "tag check" : "tag"}>{kindLabel(s.kind)}</span>
            <h2 id="panel-modal-title">{s.name}</h2>
            <p className="panel-sub">
              {when(s.at)}
              {s.contact && <> · <span dir="ltr">{s.contact}</span></>}
            </p>
          </div>
          <button type="button" className="panel-close" onClick={onClose} aria-label="بستن">×</button>
        </header>
        <label className="panel-status">
          <span>{s.kind === "check" ? "وضعیت نتیجه" : "وضعیت درخواست"}</span>
          <select
            value={status}
            disabled={busy}
            onChange={async (e) => {
              setBusy(true);
              await onStatus(s.id, e.target.value as StatusKey);
              setBusy(false);
            }}
          >
            {STATUS.map((st) => <option key={st.key} value={st.key}>{statusLabel(s.kind, st.key)}</option>)}
          </select>
        </label>
        <dl>
          {s.biz && <div><dt>کسب‌وکار</dt><dd>{s.biz}</dd></div>}
          {rows.filter(([, v]) => v).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        {answers.length > 0 && <h3 className="panel-modal-label">پاسخ‌های سنجش</h3>}
        {answers.length > 0 && (
          <ol className="panel-answers">
            {answers.map((a, i) => (
              <li key={`${s.id}-${i}`}><span>{a.q}</span><b>{a.a}</b></li>
            ))}
          </ol>
        )}
        <div className="panel-actions">
          <button
            className="btn small ghost"
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!confirm("این فرم برای همیشه حذف شود؟")) return;
              setBusy(true);
              await onRemove(s.id);
              setBusy(false);
            }}
          >حذف فرم</button>
          <button className="btn small ghost" type="button" onClick={onClose}>بستن</button>
        </div>
      </div>
    </div>
  );
}

// Sorting: every table keeps one key and a direction; clicking the same header flips the direction.
type Sort = { key: string; dir: 1 | -1 };

function useSort(key: string, dir: 1 | -1 = 1): [Sort, (k: string) => void] {
  const [sort, setSort] = useState<Sort>({ key, dir });
  const onSort = useCallback((k: string) => {
    setSort((s) => (s.key === k ? { key: k, dir: s.dir === 1 ? -1 : 1 } : { key: k, dir: 1 }));
  }, []);
  return [sort, onSort];
}

function sortRows<T>(rows: T[], sort: Sort, get: (row: T, key: string) => string | number): T[] {
  return [...rows].sort((a, b) => {
    const va = get(a, sort.key);
    const vb = get(b, sort.key);
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * sort.dir;
    return String(va).localeCompare(String(vb), "fa") * sort.dir;
  });
}

function Th({ label, k, sort, onSort }: { label: string; k: string; sort: Sort; onSort: (k: string) => void }) {
  const on = sort.key === k;
  return (
    <th scope="col" aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" className="th-sort" onClick={() => onSort(k)}>
        {label}
        <span className="th-arrow" aria-hidden="true">{on ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
      </button>
    </th>
  );
}

const submissionValue = (s: Submission, k: string): string | number => {
  switch (k) {
    case "name": return s.name;
    case "biz": return s.biz || "";
    case "contact": return s.contact || "";
    case "status": return STATUS.findIndex((st) => st.key === statusOf(s));
    case "at": return new Date(s.at).getTime() || 0;
    default: return "";
  }
};

function Table({ rows, onOpen }: { rows: Submission[]; onOpen: (s: Submission) => void }) {
  const [sort, onSort] = useSort("at", -1);
  const sorted = useMemo(() => sortRows(rows, sort, submissionValue), [rows, sort]);
  return (
    <div className="panel-tablewrap">
      <table className="panel-table subs">
        <thead>
          <tr>
            <Th label="نام" k="name" sort={sort} onSort={onSort} />
            <Th label="کسب‌وکار" k="biz" sort={sort} onSort={onSort} />
            <Th label="تماس" k="contact" sort={sort} onSort={onSort} />
            <Th label="وضعیت" k="status" sort={sort} onSort={onSort} />
            <Th label="تاریخ" k="at" sort={sort} onSort={onSort} />
            <th scope="col" aria-label="جزئیات" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => {
            const status = statusOf(s);
            return (
              <tr key={s.id} onClick={() => onOpen(s)}>
                <td><b>{s.name}</b></td>
                <td>{s.biz || "—"}</td>
                <td className="panel-cell-contact" dir="ltr">{s.contact || "—"}</td>
                <td><span className={`tag status ${status}`}>{statusLabel(s.kind, status)}</span></td>
                <td className="panel-table-when">{when(s.at)}</td>
                <td>
                  <button
                    className="btn small ghost"
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onOpen(s); }}
                  >
                    جزئیات
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface Article {
  slug: string;
  title: string;
  description: string;
  lead: string;
  category: string;
  date: string;
  dateFa: string;
  minutes: number;
  image: string;
  blocks: Block[];
  published: boolean;
}

const ARTICLE_ERRORS: Record<string, string> = {
  bad_slug: "نشانی مقاله باید ۳ تا ۸۰ حرف لاتین کوچک، عدد یا خط تیره باشد.",
  bad_title: "عنوان را بنویسید (حداقل ۵ حرف).",
  bad_description: "خلاصه مقاله را بنویسید.",
  bad_blocks: "متن مقاله خالی است.",
  slug_taken: "این نشانی برای مقاله دیگری است.",
  bad_image: "نشانی عکس درست نیست. عکس را دوباره بارگذاری کنید.",
};

const DEFAULT_IMAGE = "/og-bj.jpg";

const today = () => new Date().toISOString().slice(0, 10);
const emptyArticle = (): Article => ({
  slug: `article-${Date.now().toString(36)}`,
  title: "",
  description: "",
  lead: "",
  category: "",
  date: today(),
  dateFa: "",
  minutes: 5,
  image: DEFAULT_IMAGE,
  blocks: [],
  published: true,
});

type Draft = { article: Article; original: string; blocks: Block[] };

const articleValue = (a: Article, k: string): string | number => {
  switch (k) {
    case "title": return a.title;
    case "slug": return a.slug;
    case "category": return a.category || "";
    case "date": return a.date;
    case "published": return a.published === false ? 0 : 1;
    default: return "";
  }
};

function ArticleTable({ list, onOpen, onRemove }: {
  list: Article[];
  onOpen: (a: Article, original: string) => void;
  onRemove: (slug: string) => void;
}) {
  const [sort, onSort] = useSort("date", -1);
  const sorted = useMemo(() => sortRows(list, sort, articleValue), [list, sort]);
  return (
    <div className="panel-tablewrap">
      <table className="panel-table articles">
        <thead>
          <tr>
            <Th label="عنوان" k="title" sort={sort} onSort={onSort} />
            <Th label="نشانی" k="slug" sort={sort} onSort={onSort} />
            <Th label="دسته" k="category" sort={sort} onSort={onSort} />
            <Th label="تاریخ" k="date" sort={sort} onSort={onSort} />
            <Th label="وضعیت" k="published" sort={sort} onSort={onSort} />
            <th scope="col" aria-label="عملیات" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((a) => (
            <tr key={a.slug}>
              <td className="panel-cell-title"><b>{a.title}</b></td>
              <td dir="ltr" className="panel-table-when">{a.slug}</td>
              <td>{a.category || "—"}</td>
              <td className="panel-table-when">{a.dateFa || a.date}</td>
              <td>
                <span className={a.published === false ? "tag" : "tag status following"}>
                  {a.published === false ? "پیش‌نویس" : "منتشرشده"}
                </span>
              </td>
              <td className="panel-cell-actions">
                <a className="btn small ghost" href={`/articles/${a.slug}`} target="_blank" rel="noreferrer">دیدن</a>
                <button className="btn small ghost" type="button" onClick={() => onOpen(a, a.slug)}>ویرایش</button>
                <button className="btn small ghost" type="button" onClick={() => onRemove(a.slug)}>حذف</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Articles() {
  const [list, setList] = useState<Article[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"write" | "preview">("write");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/panel/articles", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setList(((await res.json()) as { articles: Article[] }).articles);
    } catch {
      setList([]);
      setErr("مقاله‌ها خوانده نشد.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // One draft holds the article, its saved slug and the body as plain text.
  const open = (article: Article, original: string) => {
    setDraft({ article: { ...article, published: article.published !== false }, original, blocks: article.blocks });
    setView("write");
    setMsg("");
    setErr("");
  };
  const create = () => open(emptyArticle(), "");

  const set = (patch: Partial<Article>) =>
    setDraft((d) => (d ? { ...d, article: { ...d.article, ...patch } } : d));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await post("/api/panel/articles", {
        ...draft.article,
        originalSlug: draft.original,
        blocks: draft.blocks,
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(ARTICLE_ERRORS[json.error || ""] || "مقاله ذخیره نشد.");
      }
      const json = (await res.json()) as { article: Article };
      open(json.article, json.article.slug);
      setMsg("مقاله ذخیره شد و روی سایت رفت.");
      load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "مقاله ذخیره نشد.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (slug: string) => {
    if (!confirm(`مقاله «${slug}» حذف شود؟`)) return;
    setMsg("");
    setErr("");
    const res = await post(`/api/panel/articles/${encodeURIComponent(slug)}`, undefined, "DELETE");
    if (!res.ok) setErr("مقاله حذف نشد.");
    else setMsg("مقاله حذف شد.");
    if (draft?.article.slug === slug) setDraft(null);
    load();
  };

  const upload = async (file: File | undefined) => {
    if (!file || !draft) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      setErr("عکس باید PNG، JPG، WEBP یا GIF باشد.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErr("حجم عکس باید کمتر از ۵ مگابایت باشد.");
      return;
    }
    setUploading(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/panel/upload", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!res.ok) throw new Error("عکس ذخیره نشد. دوباره تلاش کنید.");
      const json = (await res.json()) as { url: string };
      set({ image: json.url });
      setMsg("عکس اضافه شد. با «ذخیره و انتشار» روی مقاله می‌آید.");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "عکس ذخیره نشد.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="panel-articles">
      <div className="panel-card">
        <div className="panel-articles-head">
          <h2>مقاله‌ها</h2>
          <button className="btn small hot" type="button" onClick={create}>مقاله جدید</button>
        </div>
        {list === null ? (
          <p className="panel-empty">در حال خواندن…</p>
        ) : list.length === 0 ? (
          <p className="panel-empty">هنوز مقاله‌ای نیست.</p>
        ) : (
          <ArticleTable list={list} onOpen={open} onRemove={remove} />
        )}
      </div>

      {draft && (
        <form className="panel-card" onSubmit={save}>
          <h2>{draft.original ? "ویرایش مقاله" : "مقاله جدید"}</h2>
          <div className="field cover-field">
            <span>عکس شاخص <small>(اندازه پیشنهادی ۱۲۰۰×۶۳۰)</small></span>
            <div className="cover-box">
              <div className="cover-preview">
                {draft.article.image && draft.article.image !== DEFAULT_IMAGE ? (
                  <img src={draft.article.image} alt="" />
                ) : (
                  <span>بدون عکس — کارت مقاله با طرح رنگی سایت نشان داده می‌شود.</span>
                )}
              </div>
              <div className="cover-actions">
                <label className="btn small ghost">
                  {uploading ? "در حال بارگذاری…" : "انتخاب عکس"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    hidden
                    disabled={uploading}
                    onChange={(e) => {
                      const input = e.currentTarget;
                      void upload(input.files?.[0]);
                      input.value = "";
                    }}
                  />
                </label>
                {draft.article.image !== DEFAULT_IMAGE && (
                  <button className="btn small ghost" type="button" onClick={() => set({ image: DEFAULT_IMAGE })}>
                    حذف عکس
                  </button>
                )}
              </div>
            </div>
          </div>
          <label className="field">
            <span>عنوان</span>
            <input type="text" value={draft.article.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="field">
            <span>نشانی صفحه <small>(حروف لاتین، مثل customer-drop-off)</small></span>
            <input type="text" dir="ltr" autoComplete="off" value={draft.article.slug} onChange={(e) => set({ slug: e.target.value })} />
          </label>
          <div className="row">
            <label className="field">
              <span>دسته</span>
              <input type="text" value={draft.article.category} onChange={(e) => set({ category: e.target.value })} />
            </label>
            <label className="field">
              <span>تاریخ <small>(میلادی)</small></span>
              <input type="date" dir="ltr" value={draft.article.date} onChange={(e) => set({ date: e.target.value })} />
            </label>
          </div>
          <label className="field">
            <span>خلاصه <small>(برای نتیجه جستجو و کارت‌ها)</small></span>
            <textarea rows={2} value={draft.article.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <label className="field">
            <span>متن آغاز</span>
            <textarea rows={2} value={draft.article.lead} onChange={(e) => set({ lead: e.target.value })} />
          </label>
          <div className="field">
            <div className="editor-tabs">
              <span>متن مقاله</span>
              <div>
                <button type="button" className={view === "write" ? "on" : undefined} onClick={() => setView("write")}>نوشتن</button>
                <button type="button" className={view === "preview" ? "on" : undefined} onClick={() => setView("preview")}>پیش‌نمایش</button>
              </div>
            </div>
            {view === "write" ? (
              <Editor blocks={draft.blocks} onChange={(blocks) => setDraft((d) => (d ? { ...d, blocks } : d))} />
            ) : (
              <div className="article-body panel-preview">
                <ArticleBody blocks={draft.blocks} />
              </div>
            )}
          </div>
          <div className="row">
            <label className="field">
              <span>زمان خواندن <small>(دقیقه)</small></span>
              <input type="number" min={1} max={60} dir="ltr" value={draft.article.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>وضعیت</span>
              <label className="panel-check">
                <input type="checkbox" checked={draft.article.published} onChange={(e) => set({ published: e.target.checked })} />
                روی سایت باشد
              </label>
            </label>
          </div>
          <p className="err" role="alert">{err}</p>
          <p className="form-note" role="status">{msg}</p>
          <div className="panel-actions">
            <button className="btn hot" type="submit" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره و انتشار"}</button>
            <button className="btn ghost" type="button" onClick={() => setDraft(null)}>بستن</button>
          </div>
        </form>
      )}
    </div>
  );
}

function Dashboard({ username, onLogout }: { username: string; onLogout: () => void }) {
  const [tab, setTab] = useState<"check" | "request" | "users" | "articles">("check");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [role, setRole] = useState<"admin" | "editor">("editor");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/panel/data", { cache: "no-store" });
      if (res.status === 401) {
        onLogout();
        return;
      }
      if (!res.ok) throw new Error();
      const json = (await res.json()) as { submissions: Submission[]; users: UserRow[]; me?: { role: "admin" | "editor" } };
      setSubs(json.submissions);
      setUsers(json.users);
      setRole(json.me?.role === "admin" ? "admin" : "editor");
    } catch {
      setError("داده‌ها خوانده نشد. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }, [onLogout]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setFilter("all"); setOpenId(null); }, [tab]);

  const setStatus = useCallback(async (id: string, status: StatusKey) => {
    try {
      const res = await post("/api/panel/status", { id, status });
      if (!res.ok) throw new Error();
      setSubs((list) => list.map((s) => (s.id === id ? { ...s, status } : s)));
      setError("");
    } catch {
      setError("وضعیت ذخیره نشد. دوباره تلاش کنید.");
    }
  }, []);

  const removeSub = useCallback(async (id: string) => {
    try {
      const res = await post(`/api/panel/submissions/${encodeURIComponent(id)}`, undefined, "DELETE");
      if (!res.ok) throw new Error();
      setSubs((list) => list.filter((s) => s.id !== id));
      setOpenId(null);
      setError("");
    } catch {
      setError("فرم حذف نشد. دوباره تلاش کنید.");
    }
  }, []);

  const counts = useMemo(() => ({
    check: subs.filter((s) => s.kind === "check").length,
    request: subs.filter((s) => s.kind === "request").length,
  }), [subs]);

  // The filter is per tab and resets to "all" when the tab changes.
  const page: Kind = tab === "check" ? "check" : "request";
  const ofTab = useMemo(() => subs.filter((s) => s.kind === page), [subs, page]);
  const byStatus = useMemo(() => {
    const out: Record<Filter, number> = { all: ofTab.length, new: 0, following: 0, reviewed: 0 };
    for (const s of ofTab) out[statusOf(s)] += 1;
    return out;
  }, [ofTab]);
  const shown = filter === "all" ? ofTab : ofTab.filter((s) => statusOf(s) === filter);
  const opened = shown.find((s) => s.id === openId) || null;

  return (
    <div className="panel-shell">
      <header className="panel-top">
        <div>
          <h1>پنل مدیریت</h1>
        </div>
        <div className="panel-actions">
          <p className="panel-sub">کاربر: <b>{username}</b></p>
          <button className="btn small" type="button" onClick={load} disabled={loading}>به‌روزرسانی</button>
          <button className="btn small ghost" type="button" onClick={onLogout}>خروج</button>
        </div>
      </header>

      <nav className="panel-tabs">
        <button type="button" className={tab === "check" ? "on" : undefined} onClick={() => setTab("check")}>
          سنجش رشد <span>{fa(counts.check)}</span>
        </button>
        <button type="button" className={tab === "request" ? "on" : undefined} onClick={() => setTab("request")}>
          فرم درخواست <span>{fa(counts.request)}</span>
        </button>
        <button type="button" className={tab === "articles" ? "on" : undefined} onClick={() => setTab("articles")}>
          مقاله‌ها
        </button>
        <button type="button" className={tab === "users" ? "on" : undefined} onClick={() => setTab("users")}>
          کاربران
        </button>
      </nav>

      {error && <p className="err" role="alert">{error}</p>}

      {tab === "articles" ? (
        <Articles />
      ) : tab === "users" ? (
        <Users users={users} username={username} canManage={role === "admin"} reload={load} />
      ) : loading ? (
        <p className="panel-empty">در حال خواندن…</p>
      ) : (
        <>
          <div className="panel-filters" role="group" aria-label="تفکیک بر اساس وضعیت">
            {([{ key: "all", label: "همه" }, ...STATUS.map((st) => ({ key: st.key, label: statusLabel(page, st.key) }))] as const).map((f) => (
              <button key={f.key} type="button" className={filter === f.key ? "on" : undefined} onClick={() => setFilter(f.key)}>
                {f.label} <span>{fa(byStatus[f.key])}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="panel-empty">{byStatus.all === 0 ? "هنوز چیزی پر نشده." : "چیزی با این وضعیت نیست."}</p>
          ) : (
            <Table rows={shown} onOpen={(s) => setOpenId(s.id)} />
          )}
          {opened && <Detail s={opened} onStatus={setStatus} onRemove={removeSub} onClose={() => setOpenId(null)} />}
        </>
      )}
    </div>
  );
}

const userValue = (u: UserRow, k: string): string | number => {
  switch (k) {
    case "username": return u.username;
    case "createdAt": return new Date(u.createdAt).getTime() || 0;
    default: return "";
  }
};

function UserTable({ users, username, canManage, onRemove, onPassword }: { users: UserRow[]; username: string; canManage: boolean; onRemove: (u: string) => void; onPassword: () => void }) {
  const [sort, onSort] = useSort("username");
  // The signed-in user always sorts last, so the row you cannot delete never sits first.
  const sorted = useMemo(
    () => sortRows(users, sort, (u, k) => (k === "me" ? (u.username === username ? 1 : 0) : userValue(u, k))),
    [users, sort, username],
  );
  return (
    <div className="panel-tablewrap">
      <table className="panel-table users">
        <thead>
          <tr>
            <Th label="نام کاربری" k="username" sort={sort} onSort={onSort} />
            <Th label="تاریخ ساخت" k="createdAt" sort={sort} onSort={onSort} />
            <Th label="نقش" k="me" sort={sort} onSort={onSort} />
            <th scope="col" aria-label="عملیات" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((u) => {
            const me = u.username === username;
            return (
              <tr key={u.username}>
                <td dir="ltr" className="panel-cell-title"><b>{u.username}</b></td>
                <td className="panel-table-when">{u.createdAt ? when(u.createdAt) : "—"}</td>
                <td>
                  {u.role === "admin" ? "مدیر" : "ویرایشگر"}
                  {me && <> <span className="tag">شما</span></>}
                </td>
                <td className="panel-cell-actions">
                  {me && (
                    <button className="btn small ghost" type="button" onClick={onPassword}>تغییر رمز</button>
                  )}
                  {!me && canManage && (
                    <button className="btn small ghost" type="button" onClick={() => onRemove(u.username)}>حذف</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// A small popup shell for the user forms: Escape, the X and the backdrop close it.
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="panel-modal"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="panel-modal-card panel-modal-form" role="dialog" aria-modal="true" aria-label={title}>
        <header className="panel-modal-head">
          <h2>{title}</h2>
          <button type="button" className="panel-close" onClick={onClose} aria-label="بستن">×</button>
        </header>
        {children}
      </div>
    </div>
  );
}

function NewUser({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [role, setRole] = useState<"editor" | "admin">("editor");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await post("/api/panel/users", { username: name.trim().toLowerCase(), password: pass, role });
      if (res.status === 409) throw new Error("این نام کاربری قبلاً گرفته شده.");
      if (res.status === 400) throw new Error("نام کاربری ۳ تا ۳۲ حرف لاتین باشد. رمز حداقل ۱۲ حرف باشد و با نام کاربری یکی نباشد.");
      if (res.status === 403) throw new Error("فقط مدیر می‌تواند کاربر بسازد.");
      if (!res.ok) throw new Error("کاربر ساخته نشد.");
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "کاربر ساخته نشد.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="کاربر جدید" onClose={onClose}>
      <form className="panel-modal-formbody" onSubmit={add}>
        <label className="field">
          <span>نام کاربری <small>(حروف لاتین)</small></span>
          <input type="text" dir="ltr" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span>رمز <small>(حداقل ۱۲ حرف)</small></span>
          <input type="password" dir="ltr" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
        </label>
        <label className="field">
          <span>نقش</span>
          <select value={role} onChange={(e) => setRole(e.target.value as "editor" | "admin")}>
            <option value="editor">ویرایشگر: فرم‌ها و مقاله‌ها</option>
            <option value="admin">مدیر: کاربرها هم دستش است</option>
          </select>
        </label>
        <p className="err" role="alert">{err}</p>
        <div className="panel-actions">
          <button className="btn hot" type="submit" disabled={busy}>{busy ? "در حال ساخت…" : "ساختن کاربر"}</button>
          <button className="btn ghost" type="button" onClick={onClose}>انصراف</button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await post("/api/panel/password", { current, next });
      if (res.status === 403) throw new Error("رمز فعلی درست نیست.");
      if (res.status === 400) throw new Error("رمز تازه باید حداقل ۱۲ حرف باشد و با نام کاربری یکی نباشد.");
      if (!res.ok) throw new Error("رمز عوض نشد.");
      setMsg("رمز عوض شد.");
      setCurrent("");
      setNext("");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "رمز عوض نشد.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="تغییر رمز خودم" onClose={onClose}>
      <form className="panel-modal-formbody" onSubmit={submit}>
        <label className="field">
          <span>رمز فعلی</span>
          <input type="password" dir="ltr" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span>رمز تازه <small>(حداقل ۱۲ حرف)</small></span>
          <input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <p className="err" role="alert">{err}</p>
        <p className="form-note" role="status">{msg}</p>
        <div className="panel-actions">
          <button className="btn hot" type="submit" disabled={busy}>{busy ? "در حال ذخیره…" : "عوض کردن رمز"}</button>
          <button className="btn ghost" type="button" onClick={onClose}>بستن</button>
        </div>
      </form>
    </Modal>
  );
}

function Users({ users, username, canManage, reload }: { users: UserRow[]; username: string; canManage: boolean; reload: () => void }) {
  const [dialog, setDialog] = useState<"new" | "password" | null>(null);

  const remove = async (u: string) => {
    if (!confirm(`کاربر «${u}» حذف شود؟`)) return;
    const res = await post(`/api/panel/users/${encodeURIComponent(u)}`, undefined, "DELETE");
    if (res.status === 403) alert("فقط مدیر می‌تواند کاربر حذف کند.");
    else if (res.status === 400) alert("این کاربر آخرین مدیر است و حذف نمی‌شود.");
    else if (!res.ok) alert("کاربر حذف نشد.");
    reload();
  };

  return (
    <div className="panel-users">
      <div className="panel-card">
        <div className="panel-head">
          <h2>کاربران</h2>
          {canManage && <button className="btn small hot" type="button" onClick={() => setDialog("new")}>کاربر جدید</button>}
        </div>
        {users.length === 0 ? (
          <p className="panel-empty">هنوز کاربری نیست.</p>
        ) : (
          <UserTable
            users={users}
            username={username}
            canManage={canManage}
            onRemove={remove}
            onPassword={() => setDialog("password")}
          />
        )}
      </div>
      {dialog === "new" && (
        <NewUser onClose={() => setDialog(null)} onDone={() => { setDialog(null); reload(); }} />
      )}
      {dialog === "password" && <PasswordModal onClose={() => setDialog(null)} />}
    </div>
  );
}

export default function Panel() {
  const [user, setUser] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    fetch("/api/panel/session", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ user: { username: string } }>) : null))
      .then((json) => { if (live) setUser(json ? json.user.username : null); })
      .catch(() => { if (live) setUser(null); });
    return () => { live = false; };
  }, []);

  const logout = async () => {
    await post("/api/panel/logout").catch(() => null);
    setUser(null);
  };

  if (user === undefined) return <div className="panel-login"><p className="panel-empty">در حال باز شدن…</p></div>;
  if (user === null) return <Login onLogin={setUser} />;
  return <Dashboard username={user} onLogout={logout} />;
}
