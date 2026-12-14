import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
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
function Detail({ s, onStatus, onClose }: { s: Submission; onStatus: (id: string, status: StatusKey) => Promise<void>; onClose: () => void }) {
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
          <button className="btn small ghost" type="button" onClick={onClose}>بستن</button>
        </div>
      </div>
    </div>
  );
}

function Table({ rows, onOpen }: { rows: Submission[]; onOpen: (s: Submission) => void }) {
  return (
    <div className="panel-tablewrap">
      <table className="panel-table">
        <thead>
          <tr>
            <th>نام</th>
            <th>کسب‌وکار</th>
            <th>تماس</th>
            <th>وضعیت</th>
            <th>تاریخ</th>
            <th aria-label="جزئیات" />
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const status = statusOf(s);
            return (
              <tr key={s.id} onClick={() => onOpen(s)}>
                <td><b>{s.name}</b></td>
                <td>{s.biz || "—"}</td>
                <td dir="ltr">{s.contact || "—"}</td>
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
          <ul className="panel-articlelist">
            {list.map((a) => (
              <li key={a.slug}>
                <div>
                  <b>{a.title}</b>
                  <span className="panel-empty" dir="ltr">{a.slug}</span>
                  <span className="panel-empty">{a.dateFa} · {a.published !== false ? "منتشرشده" : "پیش‌نویس"}</span>
                </div>
                <a className="btn small ghost" href={`/articles/${a.slug}`} target="_blank" rel="noreferrer">دیدن</a>
                <button className="btn small ghost" type="button" onClick={() => open(a, a.slug)}>ویرایش</button>
                <button className="btn small ghost" type="button" onClick={() => remove(a.slug)}>حذف</button>
              </li>
            ))}
          </ul>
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
      const json = (await res.json()) as { submissions: Submission[]; users: UserRow[] };
      setSubs(json.submissions);
      setUsers(json.users);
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
          <p className="panel-sub">کاربر: <b>{username}</b></p>
        </div>
        <div className="panel-actions">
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
        <Users users={users} username={username} reload={load} />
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
          {opened && <Detail s={opened} onStatus={setStatus} onClose={() => setOpenId(null)} />}
        </>
      )}
    </div>
  );
}

function Users({ users, username, reload }: { users: UserRow[]; username: string; reload: () => void }) {
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await post("/api/panel/users", { username: name.trim().toLowerCase(), password: pass });
      if (res.status === 409) throw new Error("این نام کاربری قبلاً گرفته شده.");
      if (res.status === 400) throw new Error("نام کاربری ۳ تا ۳۲ حرف لاتین و رمز حداقل ۶ حرف باشد.");
      if (!res.ok) throw new Error("کاربر ساخته نشد.");
      setMsg(`کاربر «${name.trim().toLowerCase()}» ساخته شد.`);
      setName("");
      setPass("");
      reload();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "کاربر ساخته نشد.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u: string) => {
    if (!confirm(`کاربر «${u}» حذف شود؟`)) return;
    setMsg("");
    setErr("");
    const res = await post(`/api/panel/users/${encodeURIComponent(u)}`, undefined, "DELETE");
    if (!res.ok) setErr("کاربر حذف نشد.");
    else setMsg(`کاربر «${u}» حذف شد.`);
    reload();
  };

  return (
    <div className="panel-users">
      <form className="panel-card" onSubmit={add}>
        <h2>کاربر جدید</h2>
        <label className="field">
          <span>نام کاربری <small>(حروف لاتین)</small></span>
          <input type="text" dir="ltr" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>رمز <small>(حداقل ۶ حرف)</small></span>
          <input type="password" dir="ltr" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
        </label>
        <p className="err" role="alert">{err}</p>
        <p className="form-note" role="status">{msg}</p>
        <button className="btn hot" type="submit" disabled={busy}>{busy ? "در حال ساخت…" : "ساختن کاربر"}</button>
      </form>

      <div className="panel-card">
        <h2>کاربران</h2>
        <ul className="panel-userlist">
          {users.map((u) => (
            <li key={u.username}>
              <b dir="ltr">{u.username}</b>
              {u.username === username && <span className="tag">شما</span>}
              {u.username !== username && (
                <button className="btn small ghost" type="button" onClick={() => remove(u.username)}>حذف</button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <Password />
    </div>
  );
}

function Password() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await post("/api/panel/password", { current, next });
    if (res.status === 403) return setErr("رمز فعلی درست نیست.");
    if (res.status === 400) return setErr("رمز تازه باید حداقل ۶ حرف باشد.");
    if (!res.ok) return setErr("رمز عوض نشد.");
    setMsg("رمز عوض شد.");
    setCurrent("");
    setNext("");
  };

  return (
    <form className="panel-card" onSubmit={submit}>
      <h2>رمز خودم</h2>
      <label className="field">
        <span>رمز فعلی</span>
        <input type="password" dir="ltr" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        <span>رمز تازه</span>
        <input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <p className="err" role="alert">{err}</p>
      <p className="form-note" role="status">{msg}</p>
      <button className="btn" type="submit">عوض کردن رمز</button>
    </form>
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
