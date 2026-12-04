import { randomInt, randomUUID, randomBytes, createHmac, timingSafeEqual, scrypt as rawScrypt } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(rawScrypt);
const fail = (status,message) => Object.assign(new Error(message),{status});
export async function hashPassword(password) {
  const salt=randomBytes(16); const key=await scrypt(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function verifyPassword(password, encoded) {
  if(typeof password!=='string'||password.length>128||!/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(encoded||''))return false;
  const [,salt,key]=encoded.split('$'); const actual=await scrypt(password,Buffer.from(salt,'hex'),64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
  return timingSafeEqual(actual,Buffer.from(key,'hex'));
}
// db: node:sqlite DatabaseSync or compatible synchronous SQLite adapter.
// activateStudent must be idempotent by id/NIM and complete wallet + role provisioning before returning.
export function createRegistration({db,otpSecret,sendOtp,findUserByNim,activateStudent,now=Date.now,blockedPassword=()=>false}) {
  if(typeof otpSecret!=='string'||Buffer.byteLength(otpSecret)<32)throw new Error('OTP_SECRET must contain at least 32 random bytes');
  db.exec(`CREATE TABLE IF NOT EXISTS registration_pending (id TEXT PRIMARY KEY, nim TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, password_hash TEXT NOT NULL, photo TEXT, digest TEXT NOT NULL, sent_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, verified INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS registration_rate (k TEXT NOT NULL, at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS registration_rate_idx ON registration_rate(k,at);`);
  const get=id=>db.prepare('SELECT * FROM registration_pending WHERE id=?').get(id);
  const digest=(id,otp)=>createHmac('sha256',otpSecret).update(`${id}:${otp}`).digest('hex');
  const lock=new Set();
  function limit(k,max,window){const t=now();db.prepare('DELETE FROM registration_rate WHERE at<?').run(t-86400000);if(db.prepare('SELECT count(*) n FROM registration_rate WHERE k=? AND at>?').get(k,t-window).n>=max)throw fail(429,'Terlalu banyak percobaan. Coba lagi nanti.');db.prepare('INSERT INTO registration_rate VALUES (?,?)').run(k,t);}
  function cleanup(){db.prepare('DELETE FROM registration_pending WHERE created_at<?').run(now()-86400000);}
  function photoValue(photo){if(!photo)return null;if(typeof photo!=='string'||photo.length>2800000||!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo))throw fail(400,'Foto harus PNG/JPEG maksimal 2 MB.');const b=Buffer.from(photo.split(',')[1],'base64');const png=photo.startsWith('data:image/png;');if(b.length>2097152||!(png?b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):b.subarray(0,3).equals(Buffer.from('ffd8ff','hex'))))throw fail(400,'Format foto tidak valid.');return photo;}
  async function issue(row){const otp=String(randomInt(0,1000000)).padStart(6,'0');const t=now();db.prepare('UPDATE registration_pending SET digest=?,sent_at=?,expires_at=?,attempts=0 WHERE id=?').run(digest(row.id,otp),t,t+300000,row.id);try{await sendOtp({to:row.email,otp,expiresMinutes:5});}catch{db.prepare('UPDATE registration_pending SET expires_at=0,sent_at=0 WHERE id=?').run(row.id);throw fail(503,'Email belum dapat dikirim. Coba lagi.');}return {registration_id:row.id,email:row.email,resend_after:60};}
  async function register(body,ip){cleanup();limit(`ip:${ip}`,10,3600000);const {name,nim,password,confirm_password,photo}=body||{};if(typeof name!=='string'||!name.trim()||name.trim().length>150||typeof nim!=='string'||!/^\d{8}$/.test(nim))throw fail(400,'Nama atau NIM tidak valid.');if(typeof password!=='string'||password.length<15||password.length>128||password!==confirm_password||await blockedPassword(password))throw fail(400,'Password tidak memenuhi ketentuan.');const image=photoValue(photo);limit(`send:${nim}`,5,3600000);if(await findUserByNim(nim))throw fail(409,'NIM sudah terdaftar. Silakan login.');const id=randomUUID(),email=`${nim}@mahasiswa.itb.ac.id`,hash=await hashPassword(password);db.prepare('INSERT INTO registration_pending(id,nim,name,email,password_hash,photo,digest,sent_at,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id,nim,name.trim(),email,hash,image,'',0,0,now());return issue(get(id));}
  async function resend(body,ip){limit(`ip:${ip}`,10,3600000);const row=get(String(body?.registration_id||''));if(!row||lock.has(row.nim)||now()-row.created_at>86400000)throw fail(400,'Registrasi tidak berlaku.');if(now()-row.sent_at<60000)throw fail(429,'Tunggu 60 detik sebelum meminta kode baru.');limit(`send:${row.nim}`,5,3600000);lock.add(row.nim);try{return await issue(row);}finally{lock.delete(row.nim);}}
  async function verify(body,ip){limit(`verify:${ip}`,40,3600000);const id=String(body?.registration_id||'');const row=get(id);if(!row||row.expires_at<=now()||row.attempts>=5)throw fail(400,'Kode kedaluwarsa atau batas percobaan tercapai. Minta kode baru.');if(lock.has(row.nim))throw fail(409,'Registrasi sedang diproses.');lock.add(row.nim);try{const otp=String(body?.otp||'');if(!/^\d{6}$/.test(otp)||!timingSafeEqual(Buffer.from(digest(id,otp),'hex'),Buffer.from(row.digest,'hex'))){db.prepare('UPDATE registration_pending SET attempts=attempts+1 WHERE id=?').run(id);throw fail(400,'Kode OTP salah.');}const existing=await findUserByNim(row.nim);if(existing&&existing.id!==id)throw fail(409,'NIM sudah terdaftar.');db.prepare('UPDATE registration_pending SET verified=1 WHERE id=?').run(id);await activateStudent({id,nim:row.nim,name:row.name,email:row.email,password_hash:row.password_hash,profile_photo:row.photo,role:'student',email_verified_at:new Date(now()).toISOString()});db.prepare('DELETE FROM registration_pending WHERE nim=?').run(row.nim);return {ok:true};}finally{lock.delete(row.nim);}}
  return {register,resend,verify};
}
