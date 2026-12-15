// AniDrive: bagian bersama untuk fitur AI (asisten penonton dan mode admin).
// File yang namanya diawali "_" tidak dijadikan alamat oleh Vercel, jadi ini hanya dipakai fungsi lain.
//
// Environment variable (diisi di pengaturan proyek Vercel, tidak pernah dikirim ke browser):
//   ANTHROPIC_API_KEY          kunci API Claude (wajib untuk semua fitur AI)
//   ANIDRIVE_ADMIN_EMAIL       email Google pemilik; hanya akun ini yang boleh memakai mode admin
//   ANIDRIVE_ALLOWED_EMAILS    opsional, email lain (pisahkan dengan koma) yang boleh memakai asisten penonton
//   ANIDRIVE_GOOGLE_CLIENT_ID  opsional, OAuth Client ID AniDrive kalau bukan yang bawaan
//   ANIDRIVE_AI_MODEL          opsional, model Claude (bawaan: claude-opus-5-5)
const crypto = require('crypto');
const SDK = require('@anthropic-ai/sdk');
const Anthropic = SDK.default || SDK;

const DEF_CID = '534432662349-etvigc5qip5efrqalb6aqbk0s41vfid8.apps.googleusercontent.com';
const MODEL = (process.env.ANIDRIVE_AI_MODEL || 'claude-opus-5-5').trim();
// Model yang menerima fallbacks:"default" (kalau model menolak menjawab, API mencoba model cadangan di panggilan yang sama).
const FALLBACK_OK = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-1', 'claude-fable-5-2']);

let client = null;
function ai() {
  if (!(process.env.ANTHROPIC_API_KEY || '').trim()) return null;
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim(), maxRetries: 2 });
  return client;
}

// Parameter bersama untuk tiap panggilan Claude.
function base(extra) {
  const p = { model: MODEL, ...extra };
  if (FALLBACK_OK.has(MODEL)) { p.betas = ['server-side-fallback-2026-07-01']; p.fallbacks = 'default'; }
  return p;
}

// Setelah fallback di tengah jawaban, blok thinking/tool_use sebelum blok fallback terakhir tidak boleh dikirim balik.
function echoable(content) {
  const last = content.map(b => b.type).lastIndexOf('fallback');
  if (last < 0) return content;
  return content.filter((b, i) => i >= last || !['thinking', 'redacted_thinking', 'tool_use', 'server_tool_use'].includes(b.type));
}

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const emails = () => {
  const admin = (process.env.ANIDRIVE_ADMIN_EMAIL || '').trim().toLowerCase();
  const others = (process.env.ANIDRIVE_ALLOWED_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return { admin, allowed: new Set([admin, ...others].filter(Boolean)) };
};

// Periksa token Google yang dikirim aplikasi: harus token aktif yang dibuat untuk Client ID AniDrive,
// lalu email akunnya dibaca dari Drive (token AniDrive hanya punya izin Drive, tanpa izin email).
const seen = new Map();
async function whoami(req) {
  const m = /^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/.exec(req.headers.authorization || '');
  if (!m || m[1].length > 4096) return null;
  const tok = m[1], key = sha(tok), now = Date.now();
  const hit = seen.get(key);
  if (hit && hit.exp > now) return hit.email;
  try {
    const ti = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(tok));
    if (!ti.ok) return null;
    const t = await ti.json();
    const cid = (process.env.ANIDRIVE_GOOGLE_CLIENT_ID || DEF_CID).trim();
    if (t.aud !== cid && t.azp !== cid) return null;
    const left = +t.expires_in || 0;
    if (left <= 0) return null;
    const ab = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + tok } });
    if (!ab.ok) return null;
    const email = String(((await ab.json()).user || {}).emailAddress || '').toLowerCase();
    if (!email) return null;
    if (seen.size > 500) for (const [k, v] of seen) if (v.exp <= now) seen.delete(k);
    seen.set(key, { email, exp: now + Math.min(left * 1000, 5 * 60e3) });
    return email;
  } catch (e) { return null; }
}

// 'admin', 'penonton', atau null kalau akun ini tidak boleh memakai AI.
function roleOf(email) {
  const { admin, allowed } = emails();
  if (!email) return null;
  if (admin && email === admin) return 'admin';
  return allowed.has(email) ? 'penonton' : null;
}

// Pembatas pemakaian per akun (di memori fungsi; cukup untuk menahan pemakaian berlebihan, bukan hitungan tagihan resmi).
const uses = new Map();
function limit(email, kind, perHour, perDay) {
  const k = kind + ':' + email, now = Date.now();
  const arr = (uses.get(k) || []).filter(t => now - t < 864e5);
  const hour = arr.filter(t => now - t < 36e5).length;
  if (hour >= perHour || arr.length >= perDay) { uses.set(k, arr); return false; }
  arr.push(now); uses.set(k, arr);
  return true;
}

function json(res, st, obj) {
  res.statusCode = st;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(obj));
}

// Hanya halaman AniDrive sendiri yang boleh memanggil, bukan situs lain.
function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  return !site || site === 'same-origin';
}

async function readBody(req, max) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { if (req.body.length > max) throw new Error('besar'); return JSON.parse(req.body); }
  let s = '';
  for await (const c of req) { s += c; if (s.length > max) throw new Error('besar'); }
  return s ? JSON.parse(s) : {};
}

const textOf = msg => msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();

module.exports = { ai, base, echoable, whoami, roleOf, limit, json, sameOrigin, readBody, textOf, MODEL };
