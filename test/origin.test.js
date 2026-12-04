import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseAllowedOrigin, originAllowed } from '../lib/origin.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = 'https://labpass.contoh.id';

test('LABPASS_ALLOWED_ORIGIN hanya menerima satu origin HTTPS persis', () => {
  assert.equal(parseAllowedOrigin(undefined), null);
  assert.equal(parseAllowedOrigin(''), null);
  assert.equal(parseAllowedOrigin('https://labpass.contoh.id'), ALLOWED);
  assert.equal(parseAllowedOrigin('https://LabPass.Contoh.id/'), ALLOWED);
  assert.equal(parseAllowedOrigin('https://demo.cloudapp.azure.com:8443'), 'https://demo.cloudapp.azure.com:8443');
  for (const bad of ['*', 'https://*.contoh.id', 'http://labpass.contoh.id', 'https://labpass.contoh.id/app', 'https://a.id,https://b.id',
    'https://labpass.contoh.id?x=1', 'https://user:pw@labpass.contoh.id', 'labpass.contoh.id', 'null']) {
    assert.throws(() => parseAllowedOrigin(bad), /LABPASS_ALLOWED_ORIGIN tidak valid/, bad);
  }
});

test('Cek Origin: origin yang diizinkan lolos, origin lain ditolak, mode publik tidak berubah', () => {
  const local = { method: 'POST', host: '127.0.0.1:8787', publicMode: false, publicOrigin: undefined };
  // Perilaku lama mode non-publik tetap sama.
  assert.equal(originAllowed({ ...local, origin: undefined }), true);
  assert.equal(originAllowed({ ...local, origin: 'http://127.0.0.1:8787' }), true);
  assert.equal(originAllowed({ ...local, origin: ALLOWED }), false);
  assert.equal(originAllowed({ ...local, method: 'GET', origin: 'https://jahat.example' }), true);
  // Dengan LABPASS_ALLOWED_ORIGIN: hanya origin itu yang ditambahkan.
  const tunnel = { ...local, host: 'labpass.contoh.id', allowedOrigin: ALLOWED };
  assert.equal(originAllowed({ ...tunnel, origin: ALLOWED }), true);
  // Aturan lama http://<host> tetap berlaku (tidak dilonggarkan maupun diperketat).
  assert.equal(originAllowed({ ...tunnel, origin: 'http://labpass.contoh.id' }), true);
  for (const bad of ['https://jahat.example', 'https://labpass.contoh.id.jahat.example', 'https://sub.labpass.contoh.id', 'https://labpass.contoh.id:8443', 'null']) {
    assert.equal(originAllowed({ ...tunnel, origin: bad }), false, bad);
  }
  // Mode publik: origin wajib sama dengan LABPASS_PUBLIC_ORIGIN, termasuk saat header Origin tidak ada.
  const pub = { method: 'POST', host: 'labpass.contoh.id', publicMode: true, publicOrigin: ALLOWED, allowedOrigin: null };
  assert.equal(originAllowed({ ...pub, origin: ALLOWED }), true);
  assert.equal(originAllowed({ ...pub, origin: undefined }), false);
  assert.equal(originAllowed({ ...pub, origin: 'http://labpass.contoh.id' }), false);
});

// Port kosong dari sistem operasi, agar tidak bentrok dengan proses lain.
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// Menjalankan server.js sungguhan dengan folder data sementara.
async function startServer(t, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labpass-origin-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, LABPASS_DATA_DIR: dir, PORT: String(port), LABPASS_PUBLIC: '', LABPASS_ALLOWED_ORIGIN: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const exited = new Promise(resolve => child.once('exit', code => resolve(code)));
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const ready = await Promise.race([
    new Promise(resolve => {
      const timer = setInterval(() => {
        if (output.includes('LabPass siap')) {
          clearInterval(timer);
          resolve(true);
        }
      }, 100);
      exited.then(() => clearInterval(timer));
    }),
    exited.then(() => false)
  ]);
  return { port, ready, exited, output: () => output };
}

const login = (port, origin, id = 'staff-zaenal', password = 'demo123') => fetch(`http://127.0.0.1:${port}/api/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
  body: JSON.stringify({ id, password })
});

test('Server dengan LABPASS_ALLOWED_ORIGIN menerima login dari origin HTTPS itu dan menolak origin lain', async t => {
  const server = await startServer(t, { LABPASS_ALLOWED_ORIGIN: ALLOWED });
  assert.ok(server.ready, server.output());
  assert.match(server.output(), /Origin HTTPS tambahan yang diizinkan: https:\/\/labpass\.contoh\.id/);

  const status = async origin => {
    const response = await login(server.port, origin);
    return { status: response.status, body: await response.json() };
  };
  for (const origin of [ALLOWED, `http://127.0.0.1:${server.port}`, undefined]) {
    const result = await status(origin);
    assert.equal(result.status, 200, `${origin}: ${JSON.stringify(result.body)}
${server.output()}`);
  }
  for (const bad of ['https://jahat.example', 'http://labpass.contoh.id', 'https://labpass.contoh.id.jahat.example']) {
    const response = await login(server.port, bad);
    assert.equal(response.status, 403, `${bad}
${server.output()}`);
    assert.equal((await response.json()).error, 'Origin tidak diizinkan.');
  }
});

test('Server menolak mulai jika LABPASS_ALLOWED_ORIGIN berisi wildcard', async t => {
  const server = await startServer(t, { LABPASS_ALLOWED_ORIGIN: '*' });
  assert.equal(server.ready, false);
  assert.notEqual(await server.exited, 0);
  assert.match(server.output(), /LABPASS_ALLOWED_ORIGIN tidak valid/);
});

test('Mode publik tetap hanya memakai LABPASS_PUBLIC_ORIGIN walau LABPASS_ALLOWED_ORIGIN diisi', async t => {
  const server = await startServer(t, {
    LABPASS_PUBLIC: '1',
    LABPASS_PUBLIC_ORIGIN: ALLOWED,
    LABPASS_ALLOWED_ORIGIN: 'https://lain.contoh.id',
    BREVO_API_KEY: 'uji-tanpa-kirim-email',
    LABPASS_EMAIL_FROM: 'uji@example.org',
    LABPASS_OTP_MODE: '',
    LABPASS_DEMO_SHORTCUTS: ''
  });
  assert.ok(server.ready, server.output());
  assert.match(server.output(), /LABPASS_ALLOWED_ORIGIN diabaikan pada mode publik/);
  assert.equal((await login(server.port, 'https://lain.contoh.id')).status, 403);
  assert.equal((await login(server.port, undefined)).status, 403);
  // Origin publik lolos cek origin; akun demo tidak ada di mode publik sehingga hasilnya 401, bukan 403.
  assert.equal((await login(server.port, ALLOWED)).status, 401);
});
