import { useEffect, useState, type FormEvent } from "react";
import { REQUEST_TYPES, TRAINING_TOPICS } from "../data";
import { source, track } from "../track";
import Icon from "./Icon";

const MODES = ["حضوری", "آنلاین", "فرقی ندارد"];
// Phone digits only: Persian/Arabic digits and spaces become plain numbers.
const digits = (v: string) =>
  v
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
// Sends one request to /api/request; it shows up in the admin panel.
export default function RequestForm({ idPrefix = "req", initialType = "" }: { idPrefix?: string; initialType?: string }) {
  const [type, setType] = useState(initialType);
  const [topic, setTopic] = useState("");
  const [name, setName] = useState("");
  const [biz, setBiz] = useState("");
  // The phone is required, the email is not; they are sent and shown as two fields.
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  // Hidden from people; a bot that fills it gets its request dropped (server side).
  const [website, setWebsite] = useState("");
  const [mode, setMode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");
  const [src, setSrc] = useState("");

  // Client-only: the source tag must not change the server-rendered markup.
  useEffect(() => setSrc(source()), []);

  // "Request" links elsewhere on the page ([data-req]) preselect a type.
  useEffect(() => {
    const onClick = (e: globalThis.MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-req]");
      if (el?.dataset.req) setType(el.dataset.req);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const current = REQUEST_TYPES.find((t) => t.id === type);

  const check = () => {
    if (!type) return "نوع درخواست را انتخاب کنید.";
    if (!name.trim()) return "نامتان را بنویسید.";
    if (digits(phone).length < 10) return "شماره تماس را کامل بنویسید.";
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return "ایمیل درست نیست.";
    return "";
  };
  // Once an error is showing, re-check as the visitor fixes it.
  useEffect(() => { if (error) setError(check()); }, [type, name, phone, email]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = check();
    setError(problem);
    if (problem || sending) return;
    setSending(true);
    setSendError("");
    try {
      const res = await fetch("/api/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, typeLabel: current?.label || "", topic, name, biz, phone: digits(phone), email: email.trim(), mode, note, src, website }),
      });
      if (!res.ok) throw new Error(String(res.status));
      track("cta", { c: "email", p: `form-${type}` });
      setSent(true);
    } catch {
      setSendError("ثبت نشد. دوباره تلاش کنید.");
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="request glass" id={idPrefix === "req" ? "request" : `${idPrefix}-request`} onSubmit={onSubmit} noValidate aria-labelledby={`${idPrefix}-request-title`}>
      <h3 id={`${idPrefix}-request-title`}>{idPrefix === "req" ? "فرم درخواست" : "درخواست مشاوره"}</h3>
      <div className="row">
        <label className="field">
          <span>نام و نام خانوادگی</span>
          <input id={`${idPrefix}-name`} type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="field">
          <span>نام کسب‌وکار <small>(اختیاری)</small></span>
          <input id={`${idPrefix}-biz`} type="text" autoComplete="organization" value={biz} onChange={(e) => setBiz(e.target.value)} />
        </label>
      </div>
      <label className="hp" aria-hidden="true">
        <span>Website</span>
        <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </label>
      <div className="row">
        <label className="field">
          <span>شماره تماس <small>(برای پاسخ)</small></span>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            required
          />
        </label>
        <label className="field">
          <span>ایمیل <small>(اختیاری)</small></span>
          <input
            id={`${idPrefix}-email`}
            type="email"
            autoComplete="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>
      </div>
      <fieldset>
        <legend>درخواست شما درباره چیست؟</legend>
        <div className="choices">
          {REQUEST_TYPES.map((t) => (
            <label key={t.id} className={type === t.id ? "on" : undefined}>
              <input type="radio" name={`${idPrefix}-type`} id={`${idPrefix}-${t.id}`} value={t.id} checked={type === t.id} onChange={() => setType(t.id)} />
              <b>{t.label}</b>
              <small>{t.hint}</small>
            </label>
          ))}
        </div>
      </fieldset>
      {current?.training && (
        <label className="field">
          <span>موضوع آموزش</span>
          <select id={`${idPrefix}-topic`} value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">انتخاب کنید (اختیاری)</option>
            {TRAINING_TOPICS.map((t) => <option key={t.id} value={t.label}>{t.label}</option>)}
            <option value="چند موضوع با هم">چند موضوع با هم</option>
          </select>
        </label>
      )}
      <fieldset>
        <legend>جلسه را چطور ترجیح می‌دهید؟</legend>
        <div className="pills">
          {MODES.map((m) => (
            <label key={m} className={mode === m ? "on" : undefined}>
              <input type="radio" name={`${idPrefix}-mode`} id={`${idPrefix}-mode-${m}`} value={m} checked={mode === m} onChange={() => setMode(m)} />
              {m}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">
        <span>توضیح کوتاه <small>(اختیاری)</small></span>
        <textarea id={`${idPrefix}-note`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="در یکی دو جمله بگویید چه می‌فروشید و کجا گیر کرده‌اید." />
      </label>
      <p className="err" role="alert">{error}</p>
      <p className="form-note" role="status" aria-live="polite">
        {sent ? "درخواست شما ثبت شد و به زودی با شما تماس می‌گیریم." : sendError}
      </p>
      <div className="ctas">
        <button className="btn hot" type="submit" disabled={sending}>
          <Icon name="mail" />{sending ? "در حال ارسال…" : "ارسال درخواست"}
        </button>
      </div>
    </form>
  );
}
