// Pembantu tes: baca index.html dan ambil potongan kode tanpa dependensi luar.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const read = f => readFileSync(join(ROOT, f), 'utf8');
export const html = () => read('index.html');
export const inlineScripts = h => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

// Ambil ekspresi `NAMA=...` (dari `const NAMA=` atau `,NAMA=`) sampai koma/titik koma/baris baru di kedalaman 0.
// Cukup untuk fungsi panah satu baris di index.html (string, template, regex, dan kurung ditangani).
export function extractConst(src, name) {
  const re = new RegExp('(?:\\bconst\\s+|,)' + name.replace(/\$/g, '\\$') + '=');
  const m = re.exec(src);
  if (!m) {
    const f = new RegExp('\\bfunction\\s+' + name + '\\(').exec(src);
    if (f) return extractFn(src, f.index);
  }
  if (!m) throw new Error(`"${name}" tidak ketemu di index.html (namanya diganti?)`);
  let i = m.index + m[0].length, depth = 0, prev = '=';
  const start = i;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipStr(src, i); prev = 'a'; continue; }
    if (c === '/' && /[=(,:[!&|?{};>+\-*%~^<]/.test(prev)) { i = skipRe(src, i); prev = 'a'; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && (c === ',' || c === ';' || c === '\n')) break;
    if (!/\s/.test(c)) prev = c;
  }
  return `const ${name}=${src.slice(start, i)};`;
}
function extractFn(src, at) {
  let i = src.indexOf('{', src.indexOf(')', at)), depth = 0, prev = '{';
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipStr(src, i); prev = 'a'; continue; }
    if (c === '/' && /[=(,:[!&|?{};>+\-*%~^<]/.test(prev)) { i = skipRe(src, i); prev = 'a'; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c) && --depth === 0) return src.slice(at, i + 1);
    if (!/\s/.test(c)) prev = c;
  }
  throw new Error('fungsi tidak tertutup');
}
function skipStr(s, i) {
  const q = s[i];
  for (i++; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (q === '`' && s[i] === '$' && s[i + 1] === '{') { let d = 1; i += 2; for (; i < s.length && d; i++) { if (s[i] === '{') d++; else if (s[i] === '}') d--; else if ('"\'`'.includes(s[i])) i = skipStr(s, i); } i--; continue; }
    if (s[i] === q) return i;
  }
  return i;
}
function skipRe(s, i) {
  let cls = false;
  for (i++; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '[') cls = true; else if (s[i] === ']') cls = false;
    else if (s[i] === '/' && !cls) { while (/[a-z]/i.test(s[i + 1])) i++; return i; }
  }
  return i;
}

// Jalankan beberapa const dari index.html lalu kembalikan nilainya sebagai objek.
export function load(names) {
  const src = html();
  const code = names.map(n => extractConst(src, n)).join('\n') + `\nreturn {${names.join(',')}};`;
  return new Function(code)();
}
