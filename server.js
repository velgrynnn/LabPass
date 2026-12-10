import { exportLogbook } from './lib/logbook.js';
import { importTemplate, parseAssetSheet } from './lib/asset-import.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { openDatabase, passwordMatches } from './lib/database.js';
import { LabService, AppError, REJECTION_SCENARIOS } from './lib/service.js';
import { openChain } from './lib/chain.js';
import { createRegistration, verifyPassword } from './lib/registration.js';
import { createStaffLogin } from './lib/staff-login.js';
import { createNotifications, createBrevoSender } from './lib/notifications.js';
import { acquireStoreLock } from './lib/store-lock.js';
import { parseAllowedOrigin, originAllowed } from './lib/origin.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicMode = process.env.LABPASS_PUBLIC === '1';
const publicOrigin = process.env.LABPASS_PUBLIC_ORIGIN;
if (publicMode && (!publicOrigin || !/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(publicOrigin) || !process.env.BREVO_API_KEY || !process.env.LABPASS_EMAIL_FROM || process.env.LABPASS_OTP_MODE === 'demo' || process.env.LABPASS_DEMO_SHORTCUTS === '1')) throw new Error('Mode publik membutuhkan HTTPS origin, Brevo, dan OTP nyata tanpa demo.');
// Mode demo lewat HTTPS (Cloudflare Tunnel / Caddy): izinkan tepat satu origin HTTPS tambahan.
// Mode publik tetap hanya memakai LABPASS_PUBLIC_ORIGIN.
const allowedOrigin = publicMode ? null : parseAllowedOrigin(process.env.LABPASS_ALLOWED_ORIGIN);
if (publicMode && process.env.LABPASS_ALLOWED_ORIGIN) console.warn('LABPASS_ALLOWED_ORIGIN diabaikan pada mode publik; gunakan LABPASS_PUBLIC_ORIGIN.');
const dataDir = process.env.LABPASS_DATA_DIR || path.join(root, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const releaseStore = acquireStoreLock(dataDir);
process.once('exit', releaseStore);
const db = openDatabase(path.join(dataDir, 'labpass.sqlite'), { seedDemo: !publicMode });

if (publicMode && db.prepare("SELECT id FROM users WHERE id LIKE 'mhs-%' OR id IN ('staff-zaenal','staff-pkl') AND email IS NULL").get()) throw new Error('Database demo tidak boleh dipakai di mode publik. Gunakan volume baru.');
let chain = null;
let chainError = null;
try {
  chain = await openChain(dataDir, { users: db.prepare('SELECT id,role FROM users').all() });
} catch (error) {
  chainError = error.message;
  console.error('Blockchain lokal belum tersedia:', error.message);
}
const notificationConfig = { publicKey:process.env.VAPID_PUBLIC_KEY, privateKey:process.env.VAPID_PRIVATE_KEY, subject:process.env.VAPID_SUBJECT };
let sendPush = null;
if (Object.values(notificationConfig).every(Boolean)) {
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(notificationConfig.subject,notificationConfig.publicKey,notificationConfig.privateKey);
  sendPush = (subscription,payload) => webpush.sendNotification(subscription,JSON.stringify(payload),{TTL:3600,timeout:15000});
} else if (Object.values(notificationConfig).some(Boolean)) console.warn('VAPID belum lengkap; push dinonaktifkan.');
const sendMail = createBrevoSender({apiKey:process.env.BREVO_API_KEY,from:process.env.LABPASS_EMAIL_FROM,demo:!publicMode && process.env.LABPASS_OTP_MODE==='demo'});
const notifications = createNotifications(db,{sendPush,sendMail,publicKey:sendPush?notificationConfig.publicKey:null});
const service = new LabService(db, dataDir, chain, notifications.queueEvent);
const allowedStaffEmails = new Set((process.env.LABPASS_STAFF_EMAILS||'').split(',').map(e=>e.trim().toLowerCase()).filter(Boolean));
const otpSecretPath=path.join(dataDir,'otp-secret');
if(!fs.existsSync(otpSecretPath)) fs.writeFileSync(otpSecretPath,randomBytes(32).toString('hex'),{mode:0o600});
const otpSecret=fs.readFileSync(otpSecretPath,'utf8');
const registration=createRegistration({db,otpSecret,
  findUserByNim:nim=>db.prepare('SELECT id FROM users WHERE nim=? OR id=?').get(nim,nim),
  findUserByEmail:email=>db.prepare('SELECT id FROM users WHERE lower(email)=?').get(email),
  staffAllowed:email=>allowedStaffEmails.has(email),
  blockedPassword:p=>/^(.)\1+$/.test(p)||/^(password|qwerty|1234567890)/i.test(p),
  async sendOtp({to,otp}) {
    if(process.env.LABPASS_OTP_MODE==='demo') { console.log(`[OTP DEMO - lokal] ${to}: ${otp}`); return; }
    if(!process.env.BREVO_API_KEY||!process.env.LABPASS_EMAIL_FROM) throw new Error('Email belum dikonfigurasi');
    const response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':process.env.BREVO_API_KEY,'content-type':'application/json'},body:JSON.stringify({sender:{name:'LabPass',email:process.env.LABPASS_EMAIL_FROM},to:[{email:to}],subject:'Verifikasi akun LabPass',textContent:`Kode OTP LabPass: ${otp}. Berlaku 5 menit. Jangan bagikan kode ini.`}),signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw new Error('Email gagal dikirim');
  },
  async activateUser(u){
    if(!chain) throw new AppError('Blockchain belum tersedia. Coba verifikasi kembali.',503);
    await chain.provisionUser(u.id,u.role);
    db.prepare('INSERT INTO users(id,name,nim,role,password_hash,email,email_verified_at,profile_photo) VALUES(?,?,?,?,?,?,?,?)').run(u.id,u.name,u.nim,u.role,u.password_hash,u.email,u.email_verified_at,u.profile_photo);
  }
});
const staffLogin=createStaffLogin({db,secret:otpSecret,async sendOtp({to,otp}){
  if(!publicMode&&process.env.LABPASS_OTP_MODE==='demo'){console.log(`[OTP LOGIN STAFF DEMO] ${to}: ${otp}`);return;}
  if(!sendMail)throw Error('Email belum dikonfigurasi');
  await sendMail({to,title:'Kode login staf',body:`Kode login LabPass: ${otp}. Berlaku 5 menit. Jangan bagikan.`});
}});
const sessions = new Map();
const attempts = new Map();
const port = Number(process.env.PORT || 8787);
const demoShortcuts = !publicMode && process.env.LABPASS_DEMO_SHORTCUTS === '1';
const secureCookie = publicMode ? '; Secure' : '';
const clientIp = req => publicMode && process.env.LABPASS_TRUST_PROXY === '1' ? String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').at(-1).trim() : req.socket.remoteAddress;

function json(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4500000) throw new AppError('Permintaan terlalu besar.', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    throw new AppError('Format JSON tidak valid.');
  }
}

function session(req) {
  const token = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith('labpass='))?.slice(8);
  const active = token && sessions.get(token);
  if (!active || active.expires < Date.now()) throw new AppError('Silakan masuk kembali.', 401);
  return { token, user: db.prepare('SELECT * FROM users WHERE id=?').get(active.userId) };
}

function finishLogin(res,user,input){
  notifications.detachOther(user.id,input.subscription);
  const token=randomBytes(32).toString('hex');
  sessions.set(token,{userId:user.id,expires:Date.now()+8*60*60*1000});
  return json(res,200,{user:me(user)},{'Set-Cookie':`labpass=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie}`});
}
const me = user => ({ ...service.publicUser(user), wallet: chain?.walletOf(user.id) || null, email:user.email, profile_photo:user.profile_photo });

// Detail peminjaman + status menurut kontrak, agar UI bisa membandingkan database dan chain.
async function fullDetail(id, user) {
  const detail = service.detail(id, user);
  try {
    detail.chainState = await service.chainState(id, user);
  } catch (error) {
    detail.chainState = { available: false, error: error.message };
  }
  return detail;
}

const server = http.createServer(async (req, res) => {
  if(publicMode) res.setHeader('Strict-Transport-Security','max-age=31536000');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const route = url.pathname;
    if (!originAllowed({ method: req.method, origin: req.headers.origin, host: req.headers.host, publicMode, publicOrigin, allowedOrigin })) {
      throw new AppError('Origin tidak diizinkan.', 403);
    }

    const registrationRoutes={'/api/auth/register':'register','/api/auth/resend-otp':'resend','/api/auth/verify-email':'verify'};
    if(req.method==='POST' && Object.hasOwn(registrationRoutes,route)) return json(res,200,await registration[registrationRoutes[route]](await body(req),clientIp(req)));
    if (route === '/api/login/staff-otp' && req.method === 'POST') {
      const input=await body(req);const id=staffLogin.verify(String(input.challenge_id||''),input.otp);
      const user=db.prepare('SELECT * FROM users WHERE id=?').get(id);
      if(!user||user.role!=='staff'||!user.email_verified_at)throw new AppError('Akun staf tidak tersedia.',401);
      return finishLogin(res,user,input);
    }
    if (route === '/api/login' && req.method === 'POST') {
      const input = await body(req);
      const ipKey = 'ip:'+clientIp(req);
      const ipTrial = attempts.get(ipKey);
      if(ipTrial && ipTrial.until>Date.now() && ipTrial.count>=40) throw new AppError('Terlalu banyak percobaan.',429);
      attempts.set(ipKey,{count:ipTrial && ipTrial.until>Date.now()?ipTrial.count+1:1,until:ipTrial && ipTrial.until>Date.now()?ipTrial.until:Date.now()+60000});
      const key = String(input.id || '').trim().slice(0, 80);
      const trial = attempts.get(key);
      if (trial && trial.until > Date.now() && trial.count >= 10) throw new AppError('Terlalu banyak percobaan. Tunggu satu menit.', 429);
      const user = db.prepare('SELECT * FROM users WHERE id=? OR nim=?').get(key,key);
      if (!user || typeof input.password !== 'string' || input.password.length > 128 || !(user.password_hash.startsWith('scrypt$') ? await verifyPassword(input.password,user.password_hash) : passwordMatches(input.password,user.password_hash))) {
        const old = trial && trial.until > Date.now() ? trial : { count: 0, until: Date.now() + 60000 };
        attempts.set(key, { ...old, count: old.count + 1 });
        throw new AppError('Akun atau kata sandi salah.', 401);
      }
      attempts.delete(key);
      if(user.role==='staff'&&user.email_verified_at) return json(res,200,await staffLogin.issue(user));
      return finishLogin(res,user,input);
    }

    if (route === '/api/demo-accounts' && req.method === 'GET') {
      return json(res, 200, {
        demoShortcuts, publicMode,
        accounts: demoShortcuts ? db.prepare('SELECT id,name,role FROM users WHERE email IS NULL ORDER BY role,id').all() : [],
        warning: 'Akun simulasi untuk penggunaan lokal.'
      });
    }

    if (route.startsWith('/api/')) {
      const { user, token } = session(req);
      let match;

      if (route === '/api/me') return json(res, 200, { user: me(user) });
      if (route === '/api/push/config' && req.method === 'GET') return json(res,200,{publicKey:notifications.publicKey});
      if (route === '/api/push/subscribe' && req.method === 'POST') { const input=await body(req); notifications.subscribe(user.id,input.subscription); return json(res,200,{ok:true}); }
      if (route === '/api/push/unsubscribe' && req.method === 'POST') { const input=await body(req); notifications.unsubscribe(user.id,input.endpoint); return json(res,200,{ok:true}); }
      if (route === '/api/logout' && req.method === 'POST') {
        const input=await body(req); if(input.endpoint) notifications.unsubscribe(user.id,input.endpoint);
        sessions.delete(token);
        return json(res, 200, { ok: true }, { 'Set-Cookie': `labpass=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}` });
      }
      if (route === '/api/health') {
        const names = Object.fromEntries(db.prepare('SELECT id,name,role FROM users').all().map(item => [item.id, item]));
        return json(res, 200, {
          database: 'sqlite',
          chain: chain
            ? { ...chain.metadata, status: 'CONNECTED', wallets: Object.entries(chain.metadata.wallets).filter(([id])=>!publicMode || user.role==='staff' || id===user.id).map(([id, address]) => ({ id, address, name: names[id]?.name, role: names[id]?.role })) }
            : { mode: 'unavailable', status: 'FAILED', error: chainError },
          trustModel: 'custodial-wallet-per-akun',
          scenarios: publicMode ? {} : REJECTION_SCENARIOS, publicMode,
          pending: service.pendingCount()
        });
      }
      if (route === '/api/logbook' && req.method === 'GET') return json(res,200,service.dailyLog(user,new URL(req.url,'http://local').searchParams.get('date')));
      if (route === '/api/assets' && req.method === 'POST') return json(res,201,{asset:service.saveAsset(user,await body(req))});
      if (route === '/api/assets/import' && req.method === 'POST') {
        service.checkRole(user,'staff');
        const upload=await body(req);
        if(typeof upload.base64!=='string'||!upload.base64||!/\.(xlsx|xls|csv)$/i.test(String(upload.filename||''))) throw new AppError('Pilih file .xlsx, .xls, atau .csv.');
        const assets=service.importAssets(user,parseAssetSheet(Buffer.from(upload.base64,'base64')));
        return json(res,201,{imported:assets.length,assets:assets.map(a=>({id:a.id,code:a.code,name:a.name}))});
      }
      if (route === '/api/assets/import-template' && req.method === 'GET') {
        service.checkRole(user,'staff');
        const file=importTemplate();
        res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="Template-Inventaris-LabPass.xlsx"','Content-Length':file.length,'Cache-Control':'no-store'});
        return res.end(file);
      }
      if ((match=route.match(/^\/api\/assets\/([^/]+)$/)) && req.method==='PUT') return json(res,200,{asset:service.saveAsset(user,await body(req),match[1])});
      if ((match=route.match(/^\/api\/assets\/([^/]+)\/qr$/)) && req.method==='GET') {
        service.checkRole(user,'staff');
        const asset=service.asset(match[1]);
        const QR=(await import('qrcode')).default;
        return json(res,200,{code:asset.code,payload:`LABPASS:${asset.code}`,image:await QR.toDataURL(`LABPASS:${asset.code}`,{width:360,margin:4,errorCorrectionLevel:'M'})});
      }
      if (route === '/api/assets' && req.method === 'GET') return json(res, 200, { assets: service.listAssets() });
      if ((match = route.match(/^\/api\/assets\/([^/]+)\/chain-history$/)) && req.method === 'GET') {
        return json(res, 200, await service.assetHistory(match[1]));
      }
      if ((match = route.match(/^\/api\/assets\/([^/]+)\/release$/)) && req.method === 'POST') {
        const asset = service.releaseAsset(match[1], user);
        await service.flushEvidence();
        return json(res, 200, { asset });
      }
      if (
  route === '/api/logbook/export' &&
  req.method === 'GET'
) {
  service.checkRole(user, 'staff');

  const url = new URL(req.url, 'http://localhost');

  const selectedDate =
    url.searchParams.get('date');

  const { buffer, filename } =
    await exportLogbook(db, selectedDate || '');

  res.writeHead(200, {
    'Content-Type': 'application/vnd.ms-excel',
    'Content-Disposition':
      `attachment; filename="${filename}"`,
    'Content-Length': buffer.length,
    'Cache-Control': 'no-store'
  });

  return res.end(buffer);
}
      if (route === '/api/loans' && req.method === 'GET') return json(res, 200, { loans: service.listLoans(user) });
      if (route === '/api/loans' && req.method === 'POST') {
        const loan = service.createLoan(user, await body(req));
        await service.flushEvidence();
        return json(res, 201, { loan });
      }
      if ((match = route.match(/^\/api\/loans\/([^/]+)$/)) && req.method === 'GET') return json(res, 200, await fullDetail(match[1], user));
      if ((match = route.match(/^\/api\/loans\/([^/]+)\/actions\/([a-z-]+)$/)) && req.method === 'POST') {
        const detail = service.action(match[1], user, match[2], await body(req));
        await service.flushEvidence();
        return json(res, 200, await fullDetail(detail.loan.id, user));
      }
      if ((match = route.match(/^\/api\/loans\/([^/]+)\/attachments$/)) && req.method === 'POST') {
        return json(res, 201, service.addAttachment(match[1], user, await body(req)));
      }
      if ((match = route.match(/^\/api\/evidence\/([^/]+)\/verify$/)) && req.method === 'POST') {
        const input = await body(req);
        return json(res, 200, await service.verify(match[1], user, input.candidate ?? null));
      }
      if ((match = route.match(/^\/api\/evidence\/([^/]+)\/download$/)) && req.method === 'GET') {
        const proof = service.proof(match[1], user);
        res.setHeader('Content-Disposition', `attachment; filename="${proof.id}.json"`);
        return json(res, 200, JSON.parse(proof.payload_json));
      }
      if (route === '/api/evidence/retry' && req.method === 'POST') {
        service.checkRole(user, 'staff');
        await service.flushEvidence();
        return json(res, 200, { ok: true });
      }
      if (route === '/api/chain/rejection-test' && req.method === 'POST') {
        if(publicMode) throw new AppError('Uji demo dinonaktifkan.',403);
        const input = await body(req);
        const result = await service.rejectionTest(user, String(input.scenario || ''), input.loanId ? String(input.loanId) : null);
        console.log(`Uji penolakan ${result.scenario}: ${result.error}, tx ${result.txHash}, status ${result.status}`);
        return json(res, 200, result);
      }
      if ((match = route.match(/^\/api\/attachments\/([^/]+)$/)) && req.method === 'GET') {
        const file = db.prepare('SELECT * FROM attachments WHERE id=?').get(match[1]);
        if (!file) throw new AppError('Foto tidak ditemukan.', 404);
        service.loan(file.loan_id, user);
        const data = fs.readFileSync(path.join(dataDir, file.relative_path));
        res.writeHead(200, { 'Content-Type': file.mime, 'Cache-Control': 'no-store' });
        return res.end(data);
      }
      throw new AppError('Endpoint tidak ditemukan.', 404);
    }

    if (req.method !== 'GET') throw new AppError('Metode tidak diizinkan.', 405);
    if(route==='/vendor/jsQR.js'){
      const file=path.join(root,'node_modules','jsqr','dist','jsQR.js');
      if(!fs.existsSync(file)) throw new AppError('Jalankan npm install untuk scanner QR.',503);
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'});return res.end(fs.readFileSync(file));
    }
    const files = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/sw.js':'sw.js', '/manifest.webmanifest':'manifest.webmanifest','/icon-192.png':'icon-192.png','/icon-512.png':'icon-512.png' };
    const file = files[route];
    if (!file) throw new AppError('Halaman tidak ditemukan.', 404);
    const type = file.endsWith('.js') ? 'text/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css; charset=utf-8' : file.endsWith('.webmanifest') ? 'application/manifest+json' : file.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(path.join(root, 'public', file)));
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    json(res, error.status || 500, { error: (error instanceof AppError || (Number.isInteger(error.status)&&error.status>=400&&error.status<600)) ? error.message : 'Terjadi kesalahan server. Coba lagi.' });
    if (!(error instanceof AppError)) console.error(error);
  }
});

await service.flushEvidence();
const notificationTimer=setInterval(()=>void notifications.tick(),60000);
server.listen(port, process.env.LABPASS_HOST || '127.0.0.1', () => {
  // Dicetak sebelum "LabPass siap" agar sudah ada di log saat penanda siap terlihat (dipakai test/origin.test.js).
  if (allowedOrigin) console.log(`Origin HTTPS tambahan yang diizinkan: ${allowedOrigin}`);
  console.log(`LabPass siap: http://127.0.0.1:${port}`);
  console.log(`Database SQLite aktif. Blockchain: ${chain ? `Ethereum lokal, chain ID 1337, kontrak v${chain.metadata.version} ${chain.metadata.address}` : 'belum tersedia (bukan simulasi sukses)'}.`);
  if (chain?.metadata.legacy?.length) console.log(`Kontrak lama tetap dibaca untuk bukti sebelumnya: ${chain.metadata.legacy.map(item => item.address).join(', ')}`);
  void notifications.tick();
  console.log('Gunakan ID akun dan kata sandi pada README untuk masuk.');
});

async function close() {
  clearInterval(notificationTimer);
  server.close();
  await notifications.stop();
  if (chain) await chain.close();
  db.close();
  process.exit(0);
}
process.on('SIGINT', close);
process.on('SIGTERM', close);
