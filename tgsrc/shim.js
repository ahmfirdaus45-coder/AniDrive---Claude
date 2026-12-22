// GramJS mengenali "browser" lewat `window`. Di Web Worker tidak ada window, jadi diarahkan ke global worker
// (punya WebSocket, crypto.subtle, addEventListener online/offline). Harus dimuat sebelum GramJS.
import { Buffer } from 'buffer';
if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;
if (typeof globalThis.global === 'undefined') globalThis.global = globalThis;
if (typeof globalThis.Buffer === 'undefined') globalThis.Buffer = Buffer;
