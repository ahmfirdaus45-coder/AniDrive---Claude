// Server Cast di HP hanya mendengar di alamat Wi-Fi/LAN yang diberikan ke TV, bukan di semua jaringan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../android/app/src/main/java/com/anidrive/app/CastServer.java', import.meta.url), 'utf8');

test('server Cast diikat ke alamat LAN', () => {
  assert.match(src, /InetAddress at = InetAddress\.getByName\(ip\)/);
  assert.match(src, /new ServerSocket\(0, 50, at\)/);
  assert.doesNotMatch(src, /new ServerSocket\(0\)/);
});

test('alamat HP berubah: server dibuka ulang, bukan memakai alamat lama', () => {
  assert.match(src, /!at\.equals\(ss\.getInetAddress\(\)\)/);
});
