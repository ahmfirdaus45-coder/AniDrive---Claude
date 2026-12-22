// Bangun ../tg-worker.js (GramJS + pembaca Awanku Drive) jadi satu file untuk Web Worker AniDrive.
//   cd tgsrc && npm ci && npm run build
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const STUB = ['assert', 'constants', 'events', 'fs', 'net', 'os', 'path', 'stream', 'util', 'node-localstorage', 'socks', 'graceful-fs', 'write-file-atomic'];
const plugin = {
  name: 'awk-node',
  setup(b) {
    b.onResolve({ filter: new RegExp('^(' + STUB.join('|') + ')$') }, () => ({ path: path.join(here, 'stub.cjs') }));
    // kripto versi browser milik GramJS (crypto.subtle), bukan modul crypto Node
    b.onResolve({ filter: /^crypto$/ }, () => ({ path: path.join(here, 'node_modules/telegram/crypto/crypto.js') }));
  },
};
await esbuild.build({
  entryPoints: [path.join(here, 'worker.js')],
  bundle: true, platform: 'browser', format: 'iife', minify: true, target: 'es2020', legalComments: 'none',
  outfile: path.join(here, '../tg-worker.js'), plugins: [plugin], define: { global: 'globalThis' },
  banner: { js: '/* AniDrive: pembaca Awanku Drive (Telegram). Dibangun dari tgsrc/ (npm run build), jangan diedit langsung. */' },
});
console.log('tg-worker.js selesai');
