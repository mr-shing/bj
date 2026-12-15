import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// PORT, HOST, DATA_DIR and DIST_DIR can come from .env (never committed).
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {}
// DIST_DIR points a test instance at another build; production serves ./dist.
const dist = process.env.DIST_DIR ? path.resolve(process.env.DIST_DIR) : path.join(__dirname, 'dist');
const indexFile = path.join(dist, 'index.html');

// The SSR bundle renders every page from the saved articles. Without it there is no site.
let ssr;
try {
  ssr = await import(pathToFileURL(path.join(__dirname, '.ssr', 'entry-server.js')).href);
} catch {
  console.error('pages: .ssr/entry-server.js is missing — run `npm run build` first.');
  process.exit(1);
}

// Panel data (users and form submissions) lives in one JSON file outside git.
const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(dataDir, {recursive: true, mode: 0o700});
try { fs.chmodSync(dataDir, 0o700); } catch {}
const storeFile = path.join(dataDir, 'panel.json');

// ---------- keys: owner-only files in the data folder, or env vars ----------
function secureFile(file) {
  try { fs.chmodSync(file, 0o600); } catch {}
}
function readKey(file, envName) {
  const env = process.env[envName];
  if (env && /^[0-9a-f]{64}$/i.test(env)) return Buffer.from(env, 'hex');
  try {
    const v = fs.readFileSync(file, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(v)) return Buffer.from(v, 'hex');
  } catch {}
  const key = crypto.randomBytes(32);
  fs.writeFileSync(file, key.toString('hex') + '\n', {mode: 0o600});
  secureFile(file);
  return key;
}
// dataKey encrypts the form content; sessionSecret signs the login cookie. They are kept apart
// from panel.json, so a leaked copy of panel.json holds neither the data nor the cookie key.
const dataKey = readKey(path.join(dataDir, 'data.key'), 'DATA_KEY');
const sessionSecret = readKey(path.join(dataDir, 'session.key'), 'SESSION_SECRET');

function encryptText(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', dataKey, iv);
  const out = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), out].map((b) => b.toString('base64')).join('.');
}
function decryptText(packed) {
  const parts = String(packed).split('.');
  if (parts.length !== 3) throw new Error('bad_data');
  const [iv, tag, data] = parts.map((p) => Buffer.from(p, 'base64'));
  if (iv.length !== 12 || tag.length !== 16) throw new Error('bad_data');
  const d = crypto.createDecipheriv('aes-256-gcm', dataKey, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

function hashPass(password, salt = crypto.randomBytes(16).toString('hex')) {
  return {salt, hash: crypto.scryptSync(String(password), salt, 64).toString('hex')};
}
function sameText(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
// Name, business, contact and the form content go into one encrypted field. Id, date, kind and
// status stay readable so the panel can list and sort without the key.
const PRIVATE_FIELDS = ['name', 'biz', 'contact', 'data'];
function writeStore() {
  const out = {
    ...store,
    submissions: store.submissions.map((s) => {
      const open = {id: s.id, at: s.at, kind: s.kind, status: s.status};
      if (s.enc) return {...open, enc: s.enc};
      const priv = {};
      for (const k of PRIVATE_FIELDS) if (s[k] !== undefined) priv[k] = s[k];
      return {...open, enc: encryptText(JSON.stringify(priv))};
    }),
  };
  delete out.secret;
  const tmp = `${storeFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(out, null, 2), {mode: 0o600});
  secureFile(tmp);
  fs.renameSync(tmp, storeFile);
}
let store;
try {
  store = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
} catch {}
if (!store || !Array.isArray(store.users)) {
  const first = hashPass('admin');
  store = {users: [], submissions: [], revoked: {}};
  store.users.push({username: 'admin', salt: first.salt, hash: first.hash, createdAt: new Date().toISOString(), role: 'admin', sv: 1});
  writeStore();
}
let needsWrite = Boolean(store.secret);
delete store.secret;
if (!store.revoked || typeof store.revoked !== 'object') store.revoked = {};
if (!Array.isArray(store.submissions)) store.submissions = [];
// Every submission starts as new (a request, or a growth check result).
// Older entries without a status count as new too.
const SUB_STATUS = ['new', 'following', 'reviewed'];
for (const s of store.submissions) if (!SUB_STATUS.includes(s.status)) s.status = 'new';
// Plain entries from before encryption are read into memory and written back encrypted.
// An entry that cannot be decrypted stays untouched with its ciphertext.
for (const s of store.submissions) {
  if (!s.enc) { needsWrite = true; continue; }
  try {
    Object.assign(s, JSON.parse(decryptText(s.enc)));
    delete s.enc;
  } catch {
    console.error(`panel: submission ${s.id} could not be decrypted with the current data key.`);
  }
}
// Roles: the first user is the admin (the owner); other users edit articles and forms.
for (const u of store.users) {
  if (u.role !== 'admin' && u.role !== 'editor') u.role = u.username === store.users[0].username ? 'admin' : 'editor';
  if (!u.sv) u.sv = 1;
}
if (!store.users.some((u) => u.role === 'admin')) store.users[0].role = 'admin';
if (needsWrite) writeStore();

// ---------- articles: the panel writes data/articles.json, the site renders from it ----------
const articlesFile = path.join(dataDir, 'articles.json');
let articles;
try {
  articles = JSON.parse(fs.readFileSync(articlesFile, 'utf8'));
} catch {}
if (!Array.isArray(articles)) {
  // First run: start from the articles that are in the build.
  articles = ssr.getArticles();
  writeArticles();
}
function writeArticles() {
  const tmp = `${articlesFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(articles, null, 2), {mode: 0o600});
  secureFile(tmp);
  fs.renameSync(tmp, articlesFile);
}
const publishedArticles = () => articles.filter((a) => a.published !== false);

// Uploaded cover images live next to the data file, outside git, and are served at /uploads/…
const uploadDir = path.join(dataDir, 'uploads');

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '127.0.0.1';

const app = express();

// Behind nginx: trust exactly one proxy hop so req.ip reflects X-Forwarded-For.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.disable('etag');

// index.html carries one small inline script (theme + loader, runs before first paint).
// Allow it by hash, recomputed whenever a new build replaces index.html.
let cspCache = {mtime: 0, value: ''};
function csp() {
  let mtime = 0;
  try {
    mtime = fs.statSync(indexFile).mtimeMs;
  } catch {}
  if (mtime !== cspCache.mtime) {
    let hashes = [];
    try {
      const html = fs.readFileSync(indexFile, 'utf8');
      // The browser hashes the script after the parser turns CRLF into LF, so hash the same text.
      hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${crypto.createHash('sha256').update(m[1].replace(/\r\n/g, '\n')).digest('base64')}'`
      );
    } catch {}
    cspCache = {
      mtime,
      value: [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        ["script-src 'self'", ...hashes].join(' '),
        // React sets inline style attributes (CSS custom properties).
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self'",
        // three.js builds textures from canvas/data: URLs.
        "img-src 'self' data: blob:",
        "worker-src 'self' blob:",
        "connect-src 'self'",
        "manifest-src 'self'",
      ].join('; '),
    };
  }
  return cspCache.value;
}

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', csp());
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  // Browsers only use HSTS over HTTPS; set behind the TLS proxy as well.
  if (isSecure(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  next();
});

const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
// Phone digits only: Persian/Arabic digits and spaces become plain numbers.
const phoneDigits = (v, max = 24) =>
  clean(v, max)
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
// Iranian phone numbers: mobile (09xxxxxxxxx) or landline (0xx...). +98 and 0098 become a leading 0.
const normalizePhone = (v, max = 24) => {
  let d = phoneDigits(v, max);
  if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
  else if (d.startsWith('9') && d.length === 10) d = '0' + d;
  return d;
};
const validPhone = (v) => /^09\d{9}$/.test(v) || /^0[1-8]\d{8,9}$/.test(v);
// A plain email address: one @, a dotted domain and a letters-only ending.
const validEmail = (v) =>
  v.length <= 120 && !v.includes('..') &&
  /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(v);

// ---------- panel storage, sessions and routes (/login-panel) ----------

const MAX_SUBMISSIONS = 2000;
function addSubmission(entry) {
  store.submissions.push({id: crypto.randomBytes(8).toString('hex'), at: new Date().toISOString(), ...entry});
  if (store.submissions.length > MAX_SUBMISSIONS) store.submissions.splice(0, store.submissions.length - MAX_SUBMISSIONS);
  writeStore();
}

const limits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const hits = (limits.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) return true;
  hits.push(now);
  limits.set(key, hits);
  if (limits.size > 5000) limits.clear();
  return false;
}

function cookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
const sign = (value) => crypto.createHmac('sha256', sessionSecret).update(value).digest('base64url');
const WEEK = 7 * 24 * 60 * 60;
// Token: username | expiry | session version | random id. The version goes up with a password
// change and the id goes on the revoke list at logout, so an old cookie stops working at once.
function makeToken(user) {
  const payload = `${user.username}|${Date.now() + WEEK * 1000}|${user.sv || 1}|${crypto.randomBytes(8).toString('hex')}`;
  return `${Buffer.from(payload).toString('base64url')}.${sign(payload)}`;
}
function tokenFromRequest(req) {
  const [b64, mac] = cookie(req, 'bjp').split('.');
  if (!b64 || !mac) return null;
  let payload = '';
  try { payload = Buffer.from(b64, 'base64url').toString('utf8'); } catch { return null; }
  if (!sameText(mac, sign(payload))) return null;
  const [username, exp, sv, jti] = payload.split('|');
  if (!username || !jti || !(Number(exp) > Date.now())) return null;
  if (store.revoked[jti]) return null;
  return {username, exp: Number(exp), sv: Number(sv) || 1, jti};
}
function userFromRequest(req) {
  const t = tokenFromRequest(req);
  if (!t) return null;
  const user = store.users.find((u) => u.username === t.username);
  if (!user || (user.sv || 1) !== t.sv) return null;
  return user;
}
function isSecure(req) {
  return Boolean(req.secure) || req.get('x-forwarded-proto') === 'https';
}
function setSession(req, res, user) {
  const secure = isSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `bjp=${makeToken(user)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${WEEK}${secure}`);
}
function clearSession(req, res) {
  const secure = isSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `bjp=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
}
function requireUser(req, res, next) {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({error: 'unauthorized'});
  req.user = user;
  next();
}
// Only an admin (the owner) creates or removes panel users.
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({error: 'forbidden'});
  next();
}
// Cookie-guarded POSTs also need a same-site Origin (blocks cross-site form posts).
function sameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch {}
    if (host !== req.get('host')) return res.status(403).json({error: 'bad_origin'});
  }
  next();
}
function checkPassword(user, password) {
  const {hash} = hashPass(String(password), user.salt);
  return sameText(hash, user.hash);
}
const panelJson = express.json({limit: '8kb'});
const noStore = (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };

// Public: the growth check sends its result here, so the panel can show it.
app.post('/api/check', express.json({limit: '32kb'}), noStore, (req, res) => {
  const body = req.body || {};
  if (clean(body.website, 20)) return res.json({ok: true});
  if (limited(`check:${req.ip || '?'}`, 10, 600_000)) return res.status(429).json({error: 'too_many_requests'});
  const name = clean(body.name, 100);
  if (!name) return res.status(400).json({error: 'name_required'});
  // The form asks for the phone before it shows the result, so it always arrives here.
  const phone = normalizePhone(body.phone);
  if (!validPhone(phone)) return res.status(400).json({error: 'invalid_phone'});
  const answers = (Array.isArray(body.answers) ? body.answers.slice(0, 20) : [])
    .map((a) => ({q: clean(a?.q, 200), a: clean(a?.a, 300)}))
    .filter((a) => a.q && a.a);
  addSubmission({
    kind: 'check', name, status: 'new',
    biz: clean(body.biz, 120),
    contact: phone,
    data: {
      score: Math.max(0, Math.min(100, Math.round(Number(body.score) || 0))),
      tier: clean(body.tier, 60),
      budget: clean(body.budget, 80),
      answers,
    },
  });
  res.json({ok: true});
});

app.post('/api/panel/login', panelJson, noStore, sameOrigin, (req, res) => {
  const username = clean(req.body?.username, 40).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (limited(`login:${req.ip || '?'}`, 10, 600_000)) return res.status(429).json({error: 'too_many_tries'});
  const user = store.users.find((u) => u.username === username);
  // Hash even when the name does not exist, so response time does not show which names are valid.
  const pass = hashPass(password || 'x', user ? user.salt : 'no-such-user-salt-000000000000');
  if (!user || !password || !sameText(pass.hash, user.hash)) return res.status(401).json({error: 'wrong_login'});
  setSession(req, res, user);
  res.json({ok: true, user: {username: user.username, role: user.role}});
});

// Logout revokes this token on the server, so a copied cookie stops working too.
app.post('/api/panel/logout', noStore, sameOrigin, (req, res) => {
  const t = tokenFromRequest(req);
  if (t) {
    store.revoked[t.jti] = t.exp;
    for (const [id, exp] of Object.entries(store.revoked)) if (Number(exp) < Date.now()) delete store.revoked[id];
    writeStore();
  }
  clearSession(req, res);
  res.json({ok: true});
});

app.get('/api/panel/session', noStore, requireUser, (req, res) => {
  res.json({user: {username: req.user.username, role: req.user.role}});
});

app.get('/api/panel/data', noStore, requireUser, (req, res) => {
  res.json({
    me: {username: req.user.username, role: req.user.role},
    users: store.users.map((u) => ({username: u.username, createdAt: u.createdAt, role: u.role})),
    submissions: store.submissions.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))),
  });
});

// ---------- panel: articles ----------
const articleJson = express.json({limit: '300kb'});
function cleanBlocks(input) {
  const out = [];
  for (const b of Array.isArray(input) ? input.slice(0, 150) : []) {
    if (b?.t === 'ul') {
      const items = (Array.isArray(b.items) ? b.items : []).map((i) => clean(i, 300)).filter(Boolean).slice(0, 20);
      if (items.length) out.push({t: 'ul', items});
    } else if (b?.t === 'p' || b?.t === 'h2' || b?.t === 'quote') {
      const text = clean(b.text, 4000);
      if (text) out.push({t: b.t, text});
    }
  }
  return out;
}
function faDate(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString('fa-IR', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
  } catch {
    return iso;
  }
}
function readArticle(body = {}) {
  const slug = clean(body.slug, 80).toLowerCase();
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return {error: 'bad_slug'};
  const title = clean(body.title, 160);
  if (title.length < 5) return {error: 'bad_title'};
  const description = clean(body.description, 300);
  if (!description) return {error: 'bad_description'};
  const blocks = cleanBlocks(body.blocks);
  if (!blocks.length) return {error: 'bad_blocks'};
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? body.date : new Date().toISOString().slice(0, 10);
  const image = clean(body.image, 200) || '/og-bj.jpg';
  // Only a local path or an https URL, so a saved article cannot point at a script URL.
  if (!/^\/[\w./-]+$/.test(image) && !/^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(image)) return {error: 'bad_image'};
  return {
    article: {
      slug,
      title,
      description,
      lead: clean(body.lead, 600) || description,
      category: clean(body.category, 60) || 'مقاله',
      date,
      dateFa: faDate(date),
      minutes: Math.max(1, Math.min(60, Math.round(Number(body.minutes) || 5))),
      image,
      blocks,
      published: body.published !== false,
    },
  };
}

const uploadRaw = express.raw({type: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], limit: '5mb'});

// Cover image upload: the panel sends the file body, the server names the file and returns its URL.
app.post('/api/panel/upload', uploadRaw, noStore, sameOrigin, requireUser, (req, res) => {
  const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!buf.length) return res.status(400).json({error: 'empty'});
  const ascii = (a, b) => buf.toString('ascii', a, b);
  const ext =
    buf.length > 8 && buf[0] === 0x89 && ascii(1, 4) === 'PNG' ? 'png'
    : buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff ? 'jpg'
    : buf.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP' ? 'webp'
    : buf.length > 6 && ascii(0, 4) === 'GIF8' ? 'gif'
    : '';
  // The bytes must match a real image, not only the Content-Type header.
  if (!ext) return res.status(400).json({error: 'bad_image'});
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  try {
    fs.mkdirSync(uploadDir, {recursive: true});
    fs.writeFileSync(path.join(uploadDir, name), buf);
  } catch {
    return res.status(500).json({error: 'write_failed'});
  }
  res.json({ok: true, url: `/uploads/${name}`});
});

app.get('/api/panel/articles', noStore, requireUser, (_req, res) => {
  res.json({articles: articles.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))});
});

app.post('/api/panel/articles', articleJson, noStore, sameOrigin, requireUser, (req, res) => {
  const parsed = readArticle(req.body || {});
  if (parsed.error) return res.status(400).json({error: parsed.error});
  const article = parsed.article;
  const original = clean(req.body?.originalSlug, 80).toLowerCase();
  const index = articles.findIndex((a) => a.slug === (original || article.slug));
  if (articles.some((a, i) => a.slug === article.slug && i !== index)) return res.status(409).json({error: 'slug_taken'});
  if (index >= 0) articles[index] = {...articles[index], ...article};
  else articles.push(article);
  writeArticles();
  refreshArticlePages();
  res.json({ok: true, article});
});

app.delete('/api/panel/articles/:slug', noStore, sameOrigin, requireUser, (req, res) => {
  const slug = clean(req.params.slug, 80).toLowerCase();
  const before = articles.length;
  articles = articles.filter((a) => a.slug !== slug);
  if (articles.length === before) return res.status(404).json({error: 'not_found'});
  writeArticles();
  refreshArticlePages();
  res.json({ok: true});
});

// The panel moves a submission through: new -> following -> reviewed.
app.post('/api/panel/status', panelJson, noStore, sameOrigin, requireUser, (req, res) => {
  const id = clean(req.body?.id, 40);
  const status = clean(req.body?.status, 20);
  if (!SUB_STATUS.includes(status)) return res.status(400).json({error: 'bad_status'});
  const sub = store.submissions.find((s) => s.id === id);
  if (!sub) return res.status(404).json({error: 'not_found'});
  sub.status = status;
  writeStore();
  res.json({ok: true, status});
});

// Deleting a form removes its personal data for good (for a privacy request, for example).
app.delete('/api/panel/submissions/:id', noStore, sameOrigin, requireUser, (req, res) => {
  const id = clean(req.params.id, 40);
  const before = store.submissions.length;
  store.submissions = store.submissions.filter((s) => s.id !== id);
  if (store.submissions.length === before) return res.status(404).json({error: 'not_found'});
  writeStore();
  res.json({ok: true});
});

const WEAK_PASSWORDS = new Set(['admin', 'password', '123456789012', 'qwertyuiop12', 'aaaaaaaaaaaa', 'pentest12345']);
// A password needs at least 12 characters, and must not equal the username or a common word.
function passwordProblem(password, username) {
  if (typeof password !== 'string' || password.length < 12) return 'short_password';
  if (password.length > 200) return 'long_password';
  const low = password.toLowerCase();
  if (low === String(username).toLowerCase() || WEAK_PASSWORDS.has(low)) return 'weak_password';
  return '';
}

app.post('/api/panel/users', panelJson, noStore, sameOrigin, requireUser, requireAdmin, (req, res) => {
  const username = clean(req.body?.username, 32).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return res.status(400).json({error: 'bad_username'});
  const problem = passwordProblem(password, username);
  if (problem) return res.status(400).json({error: problem});
  if (store.users.some((u) => u.username === username)) return res.status(409).json({error: 'username_taken'});
  const pass = hashPass(password);
  store.users.push({
    username, salt: pass.salt, hash: pass.hash, createdAt: new Date().toISOString(),
    role: req.body?.role === 'admin' ? 'admin' : 'editor', sv: 1,
  });
  writeStore();
  res.json({ok: true});
});

app.delete('/api/panel/users/:username', noStore, sameOrigin, requireUser, requireAdmin, (req, res) => {
  const username = clean(req.params.username, 32).toLowerCase();
  if (username === req.user.username) return res.status(400).json({error: 'cannot_delete_self'});
  const target = store.users.find((u) => u.username === username);
  if (!target) return res.status(404).json({error: 'not_found'});
  // Never remove the last admin: nobody could manage users after that.
  if (target.role === 'admin' && store.users.filter((u) => u.role === 'admin').length < 2) {
    return res.status(400).json({error: 'last_admin'});
  }
  store.users = store.users.filter((u) => u.username !== username);
  writeStore();
  res.json({ok: true});
});

app.post('/api/panel/password', panelJson, noStore, sameOrigin, requireUser, (req, res) => {
  const current = typeof req.body?.current === 'string' ? req.body.current : '';
  const next = typeof req.body?.next === 'string' ? req.body.next : '';
  if (!checkPassword(req.user, current)) return res.status(403).json({error: 'wrong_password'});
  const problem = passwordProblem(next, req.user.username);
  if (problem) return res.status(400).json({error: problem});
  const pass = hashPass(next);
  req.user.salt = pass.salt;
  req.user.hash = pass.hash;
  // A new session version kills every older cookie of this user; this browser gets a fresh one.
  req.user.sv = (req.user.sv || 1) + 1;
  writeStore();
  setSession(req, res, req.user);
  res.json({ok: true});
});

// Five submissions per IP per 10 minutes; enough for people, too few for a spam script.
const recent = new Map();
function throttled(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 600_000);
  if (hits.length >= 5) return true;
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5_000) recent.clear();
  return false;
}

app.post('/api/request', express.json({limit: '16kb'}), (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  // Hidden field: a filled value means a bot.
  if (clean(body.website, 20)) return res.json({ok: true});
  if (throttled(req.ip || 'unknown')) return res.status(429).json({error: 'too_many_requests'});

  const data = {
    type: clean(body.typeLabel, 60) || clean(body.type, 40),
    topic: clean(body.topic, 80),
    name: clean(body.name, 100),
    biz: clean(body.biz, 120),
    contact: normalizePhone(body.phone),
    email: clean(body.email, 120),
    mode: clean(body.mode, 40),
    note: clean(body.note, 2000),
    src: clean(body.src, 24),
  };
  if (!data.name || !data.type) return res.status(400).json({error: 'name_and_type_required'});
  // The phone is required, so a request in the panel can always be answered.
  if (!validPhone(data.contact)) return res.status(400).json({error: 'invalid_phone'});
  if (data.email && !validEmail(data.email)) return res.status(400).json({error: 'invalid_email'});

  // The panel is the only place a request goes; nothing is mailed.
  addSubmission({kind: 'request', name: data.name, biz: data.biz, contact: data.contact, status: 'new',
    data: {type: data.type, topic: data.topic, mode: data.mode, note: data.note, src: data.src, email: data.email}});
  res.json({ok: true});
});

// Only GET/HEAD make sense for a static SPA.
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  res.set('Allow', 'GET, HEAD').status(405).type('text/plain').send('Method Not Allowed');
});

// ---------- pages rendered from data/articles.json ----------
// Every page is rendered by the SSR bundle from the saved articles, so a publish in the panel
// is live at once. A page stays in the cache until the article list changes.
const pageCache = new Map();
let sitemapCache = '';

function refreshArticlePages() {
  pageCache.clear();
  sitemapCache = '';
}

// dist/index.html is the built shell (empty root). Re-read it after a new build.
let shellMtime = 0;
let shellHtml = '';
function shell() {
  let mtime = 0;
  try {
    mtime = fs.statSync(indexFile).mtimeMs;
  } catch {}
  if (mtime !== shellMtime) {
    shellMtime = mtime;
    shellHtml = fs.readFileSync(indexFile, 'utf8');
  }
  return shellHtml;
}

function renderPage(route) {
  let html = pageCache.get(route);
  if (!html) {
    ssr.setArticles(publishedArticles());
    html = ssr.renderPage(shell(), route);
    pageCache.set(route, html);
  }
  return html;
}

function sendPage(res, route, status = 200) {
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.status(status).type('html').send(renderPage(route));
}

const hasArticle = (slug) => publishedArticles().some((a) => a.slug === slug);

app.get(['/articles', '/articles/'], (_req, res) => sendPage(res, '/articles'));
app.get('/articles/:slug', (req, res) => {
  const slug = String(req.params.slug || '').replace(/\/+$/, '');
  // For an unknown slug the browser shows the article list, so send that page.
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !hasArticle(slug)) return sendPage(res, '/articles', 404);
  sendPage(res, `/articles/${slug}`);
});

app.get('/sitemap.xml', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  if (!sitemapCache) {
    ssr.setArticles(publishedArticles());
    sitemapCache = ssr.sitemapXml();
  }
  res.type('application/xml').send(sitemapCache);
});

// Admin panel page. It is not prerendered and not in the sitemap; robots.txt blocks it too.
app.get(['/login-panel', '/login-panel/'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(dist, 'login-panel.html'), (err) => {
    if (err && !res.headersSent) res.status(404).type('text/plain').send('Not Found');
  });
});

// Hashed build output is safe to cache forever; everything else revalidates.
app.use(
  '/assets',
  express.static(path.join(dist, 'assets'), {
    immutable: true,
    maxAge: '1y',
    fallthrough: false,
    index: false,
  })
);

app.use(
  '/fonts',
  express.static(path.join(dist, 'fonts'), {maxAge: '30d', fallthrough: false, index: false})
);

app.use(
  '/uploads',
  express.static(uploadDir, {maxAge: '30d', immutable: true, fallthrough: false, index: false})
);

app.use(
  express.static(dist, {
    maxAge: '1h',
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-transform');
      }
    },
  })
);

app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));

// Short link for the Instagram DM («رشد»): opens the growth check and tags the visit as coming from Instagram.
app.get('/roshd', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, '/?src=ig#check');
});

// First-party visit/click counter (see src/track.ts). One JSON line per event in logs/events-YYYY-MM.jsonl.
// No cookies, no IP addresses, no assessment answers. Summarise with `npm run stats`.
const logDir = process.env.LOG_DIR || path.join(__dirname, 'logs');
fs.mkdirSync(logDir, {recursive: true});
const field = (v, max = 24) => String(v ?? '').replace(/[^\w:.-]/g, '').slice(0, max);
let budget = {minute: 0, left: 0};
app.get('/e', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // Global cap of 600 events a minute, so a script can't fill the disk.
  const minute = Math.floor(Date.now() / 60000);
  if (budget.minute !== minute) budget = {minute, left: 600};
  const ev = {t: new Date().toISOString(), n: field(req.query.n), s: field(req.query.s), d: field(req.query.d, 1), c: field(req.query.c), p: field(req.query.p)};
  if (ev.n && budget.left-- > 0) {
    fs.appendFile(path.join(logDir, `events-${ev.t.slice(0, 7)}.jsonl`), JSON.stringify(ev) + '\n', () => {});
  }
  res.status(204).end();
});

// The home page. Anything else is a real 404 (still showing the article list, so visitors aren't
// stranded). no-transform: Cloudflare must not rewrite the HTML (e.g. email obfuscation), or
// React's hydration no longer matches it.
app.get('/', (_req, res) => sendPage(res, '/'));
app.use((_req, res) => sendPage(res, '/articles', 404));

const server = app.listen(PORT, HOST, () => {
  console.log(`bj listening on http://${HOST}:${PORT}`);
});

// Longer than nginx's 75s default keepalive so we don't race it into 502s.
server.keepAliveTimeout = 80_000;
server.headersTimeout = 90_000;

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
