import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const src = /function natSubs\(e\)\{.*\}/.exec(html)[0];
const mk = (subOn = true) => new Function('subOn', 'location', 'isIdLab', src + ';return natSubs')(subOn, { origin: 'https://x' }, l => /^(id|ind)$/i.test(l));

test('subtitel terpisah dikirim ke pemutar aplikasi, Indonesia jadi pilihan awal', () => {
  const e = { subs: [{ id: 'a', fmt: 'ass', label: 'English' }, { id: 'b', fmt: 'srt', label: 'Indonesia' }] };
  const l = mk()(e);
  assert.deepEqual(l.map(x => [x.src, x.fmt, x.lang, x.def]), [['https://x/drive/a', 'ass', 'und', false], ['https://x/drive/b', 'srt', 'id', true]]);
  assert.deepEqual(mk(false)(e).map(x => x.def), [false, false]);
  assert.deepEqual(mk()({}), []);
});
