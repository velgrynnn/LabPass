import path from 'node:path';
import fs from 'node:fs';
import { openDatabase } from '../lib/database.js';
import { hashPassword } from '../lib/registration.js';
import { acquireStoreLock } from '../lib/store-lock.js';
const [id,name]=process.argv.slice(2);
const password=fs.readFileSync(0,'utf8').replace(/\r?\n$/,'');
if(!/^staff-[a-z0-9-]{3,50}$/.test(id||'') || ['staff-zaenal','staff-pkl'].includes(id) || !name?.trim() || password.length<15 || password.length>128) throw new Error('ID staff unik (bukan ID demo), nama, dan password 15–128 karakter dari stdin diperlukan.');
const dir=process.env.LABPASS_DATA_DIR||path.resolve('data');
fs.mkdirSync(dir,{recursive:true});
const release=acquireStoreLock(dir);
try { const db=openDatabase(path.join(dir,'labpass.sqlite'),{seedDemo:false}); try {db.prepare('INSERT INTO users(id,name,role,password_hash) VALUES(?,?,?,?)').run(id,name.trim(),'staff',await hashPassword(password)); console.log('Akun staff dibuat. Jalankan server untuk provisioning role.');} finally {db.close();} } finally {release();}
