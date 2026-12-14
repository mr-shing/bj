import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CHECK, EVALUATION_QUESTIONS as QUESTIONS, RESULT_TIERS } from "../data";
import { track } from "../track";

const fa = (n: number) => Math.round(n).toLocaleString("fa-IR");
const RING = 97.4; // circumference of r=15.5

function Ring({ value, label, big }: { value: number; label: string; big?: boolean }) {
  return (
    <div className={big ? "ring big" : "ring"}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className="rb" cx="18" cy="18" r="15.5" />
        <circle className="rf" cx="18" cy="18" r="15.5" strokeDasharray={RING} strokeDashoffset={RING * (1 - value)} />
      </svg>
      <b>{label}</b>
    </div>
  );
}

// Every question counts the same, from worst to best, mapped to 10–100.
// The budget question is not scored: it sorts leads, it does not show ability.
function score(picks: number[]) {
  let sum = 0;
  let count = 0;
  QUESTIONS.forEach((q, i) => {
    if (q.budget) return;
    const pts = q.options.map((o) => o.points);
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const picked = q.options[picks[i]]?.points ?? min;
    sum += max === min ? 1 : (picked - min) / (max - min);
    count += 1;
  });
  return Math.max(10, Math.min(100, Math.round(10 + (sum / Math.max(1, count)) * 90)));
}

export default function Assessment() {
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  // Name and phone are asked once, after the last question and before the result.
  // The panel shows them, so they are sent together with the answers.
  const [name, setName] = useState("");
  const [biz, setBiz] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");
  const done = step >= QUESTIONS.length;
  useEffect(() => { if (done) track("check_done"); }, [done]);

  const result = useMemo(() => {
    if (!done) return null;
    const value = score(picks);
    const tier = RESULT_TIERS.find((t) => value >= t.min) ?? RESULT_TIERS[RESULT_TIERS.length - 1];
    // Weakest areas: names of the three questions answered furthest below their best option.
    // Budget is reported, never "weak".
    const areas = QUESTIONS.map((q, i) => {
      const best = Math.max(...q.options.map((o) => o.points));
      const got = q.options[picks[i]]?.points ?? best;
      return { area: q.area, budget: !!q.budget, gap: (best - got) / Math.max(1, best) };
    })
      .filter((w) => w.gap > 0 && w.area && !w.budget)
      .sort((a, b) => b.gap - a.gap)
      .slice(0, 3)
      .map((w) => w.area);
    const budgetQ = QUESTIONS.findIndex((q) => q.budget);
    const budget = budgetQ >= 0 ? QUESTIONS[budgetQ].options[picks[budgetQ]]?.label : "";
    return { value, tier, areas, budget };
  }, [done, picks]);

  const q = QUESTIONS[Math.min(step, QUESTIONS.length - 1)];
  const picked = picks[step];

  const choose = (i: number) => {
    if (!picks.length) track("check_start");
    const next = picks.slice();
    next[step] = i;
    setPicks(next);
  };
  // Sends the name, phone and answers to the site, where the panel lists them. The result opens after that.
  const sendResult = async (e: FormEvent) => {
    e.preventDefault();
    if (!result || sending) return;
    if (!name.trim()) {
      setSendError("نامتان را بنویسید.");
      return;
    }
    // Accepts Persian digits, spaces, dashes and a leading +.
    const tel = phone
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[^\d+]/g, "");
    if (tel.replace(/\D/g, "").length < 10) {
      setSendError("شماره تلفن را کامل بنویسید.");
      return;
    }
    setSending(true);
    setSendError("");
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          biz,
          phone: tel,
          score: result.value,
          tier: result.tier.title,
          budget: result.budget,
          // The budget answer is sent once, in "budget"; it is not repeated here.
          answers: QUESTIONS.flatMap((qq, i) => (qq.budget ? [] : [{ q: qq.question, a: qq.options[picks[i]]?.label || "" }])),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      track("cta", { c: "send", p: "check-result" });
      setSent(true);
    } catch {
      setSendError("ثبت نشد. دوباره تلاش کنید.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="check" data-scene="check" aria-labelledby="check-title">
      <div className="wrap">
        <div className="check-head">
          <p className="kicker" data-reveal>کسب‌وکار شما کجا مشتری از دست می‌دهد؟</p>
          <h2 id="check-title" data-reveal>{CHECK.name}</h2>
          <p className="lead" data-reveal>۱۲ سؤال کوتاه، حدود دو دقیقه. آخرش با شماره تلفنتان نتیجه و ضعیف‌ترین بخش‌های کارتان را می‌بینید. اگر خواستید، در یک جلسه یک‌ساعته رایگان، حضوری یا آنلاین، درباره‌اش حرف بزنیم.</p>
        </div>

        <div className="quiz glass">
          {!result ? (
            <>
              <div className="qhead">
                <Ring value={(step + 1) / QUESTIONS.length} label={`${fa(step + 1)}/${fa(QUESTIONS.length)}`} />
                <h3 id="q-title">{q.question}</h3>
              </div>
              <div className="opts" role="group" aria-labelledby="q-title">
                {q.options.map((o, i) => (
                  <button key={o.label} type="button" aria-pressed={picked === i} onClick={() => choose(i)}>
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="qfoot">
                <div className="nav">
                  {step > 0 && (
                    <button className="btn small" type="button" onClick={() => setStep(step - 1)}>قبلی</button>
                  )}
                  <button className="btn small hot" type="button" disabled={picked === undefined} onClick={() => setStep(step + 1)}>
                    {step === QUESTIONS.length - 1 ? "دیدن نتیجه" : "سؤال بعد"}
                  </button>
                </div>
              </div>
            </>
          ) : !sent ? (
            <form className="result-form" onSubmit={sendResult} noValidate>
              <p className="result-form-title">قدم آخر: برای دیدن نتیجه، نام و شماره تلفنتان را بنویسید.</p>
              <div className="row">
                <label className="field">
                  <span>نام و نام خانوادگی</span>
                  <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
                </label>
                <label className="field">
                  <span>نام کسب‌وکار <small>(اختیاری)</small></span>
                  <input type="text" autoComplete="organization" value={biz} onChange={(e) => setBiz(e.target.value)} />
                </label>
              </div>
              <label className="field">
                <span>شماره تلفن <small>(برای هماهنگی جلسه)</small></span>
                <input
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
              <p className="err" role="alert">{sendError}</p>
              <button className="btn hot" type="submit" disabled={sending}>
                {sending ? "در حال ثبت…" : "دیدن نتیجه"}
              </button>
            </form>
          ) : (
            <div className="result">
              <div className="result-top">
                <Ring value={result.value / 100} label={fa(result.value)} big />
                <div>
                  <small>امتیاز شما از ۱۰۰</small>
                  <h3>{result.tier.title}</h3>
                </div>
              </div>
              <p>
                {result.tier.text}
                {result.areas.length > 0 && ` ضعیف‌ترین بخش‌های کارتان: ${result.areas.join("، ")}.`}
              </p>
              <p className="result-note" role="status">نتیجه و شماره تلفنتان ثبت شد. ما با شما تماس می‌گیریم.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
