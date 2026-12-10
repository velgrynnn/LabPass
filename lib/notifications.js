// Persistent notification outbox. No secret or subscription is logged.
const HOUR = 3600000;
export const PUSH_INTERVAL = 12 * HOUR;
const eventRules = {
  REQUESTED: ['staff','Pengajuan peminjaman baru','REQUESTED',true],
  approve: ['student','Peminjaman disetujui','APPROVED',true],
  reject: ['student','Peminjaman ditolak','REJECTED',false],
  cancel: ['staff','Peminjaman dibatalkan','CANCELLED',false],
  handover: ['student','Konfirmasi pengambilan alat','HANDOVER_PENDING',true],
  'confirm-pickup': ['staff','Pengambilan alat dikonfirmasi','BORROWED',false],
  'request-return': ['staff','Pengajuan pengembalian alat','RETURN_REQUESTED',true],
  'inspect-return': ['student','Konfirmasi pengembalian alat','RETURN_PENDING',true],
  'confirm-return': ['staff','Pengembalian selesai','CLOSED',false]
};
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const todayJakarta=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;};
export function validatedSubscription(s) {
  if(!s||typeof s.endpoint!=='string'||s.endpoint.length>2048) throw fail('Subscription tidak valid.');
  let u; try{u=new URL(s.endpoint);}catch{throw fail('Endpoint push tidak valid.');}
  const h=u.hostname;
  const allowed=h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com');
  if(!allowed||u.protocol!=='https:'||u.port||u.username||u.password||u.hash) throw fail('Layanan push browser tidak didukung.');
  const key=(v,n)=>typeof v==='string'&&/^[A-Za-z0-9_-]+={0,2}$/.test(v)&&Buffer.from(v,'base64url').length===n;
  if(!key(s.keys?.p256dh,65)||!key(s.keys?.auth,16)) throw fail('Kunci subscription tidak valid.');
  return {endpoint:u.href,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
export function createBrevoSender({apiKey,from,demo=false}={}) {
  if(demo) return async ({to,title})=>console.log(`[EMAIL DEMO] ${to}: ${title}`);
  if(!apiKey||!from) return null;
  return async ({to,title,body})=>{
    const response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':apiKey,'content-type':'application/json'},body:JSON.stringify({sender:{name:'LabPass',email:from},to:[{email:to}],subject:`LabPass — ${title}`,textContent:body}),signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error(`Brevo HTTP ${response.status}`);
  };
}
export function createNotifications(db,{sendPush=null,sendMail=null,publicKey=null,now=Date.now}={}) {
  db.exec(`CREATE TABLE IF NOT EXISTS push_subscriptions(endpoint TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),p256dh TEXT NOT NULL,auth TEXT NOT NULL,created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions(user_id);
  CREATE TABLE IF NOT EXISTS notification_jobs(id TEXT PRIMARY KEY,loan_id TEXT NOT NULL REFERENCES loans(id),user_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,expected_status TEXT NOT NULL,repeat_push INTEGER NOT NULL,created_at INTEGER NOT NULL,email_state TEXT NOT NULL DEFAULT 'pending',next_push_at INTEGER,push_count INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS notification_jobs_due ON notification_jobs(next_push_at,email_state);`);
  // An interrupted email attempt is never automatically re-sent (avoid duplicates).
  db.exec("UPDATE notification_jobs SET email_state='unknown' WHERE email_state='sending'");
  const insert=db.prepare('INSERT OR IGNORE INTO notification_jobs(id,loan_id,user_id,title,expected_status,repeat_push,created_at,next_push_at) VALUES(?,?,?,?,?,?,?,?)');
  function queueEvent(eventId,loanId,type,actorId) {
    const rule=eventRules[type]; if(!rule)return;
    const [role,title,status,repeat]=rule;
    const loan=db.prepare('SELECT borrower_id FROM loans WHERE id=?').get(loanId); if(!loan)return;
    const recipients=role==='student'?[{id:loan.borrower_id}]:db.prepare("SELECT id FROM users WHERE role='staff'").all();
    for(const {id} of recipients) if(id!==actorId) insert.run(`${eventId}:${id}`,loanId,id,title,status,Number(repeat),now(),now());
  }
  function subscribe(userId,raw) {
    if(!sendPush||!publicKey)throw fail('Push belum dikonfigurasi di server.',503);
    const s=validatedSubscription(raw);
    const old=db.prepare('SELECT * FROM push_subscriptions WHERE endpoint=?').get(s.endpoint);
    if(old&&(old.p256dh!==s.keys.p256dh||old.auth!==s.keys.auth))throw fail('Subscription berbeda. Nonaktifkan lalu aktifkan kembali.',409);
    if(!old&&db.prepare('SELECT count(*) n FROM push_subscriptions WHERE user_id=?').get(userId).n>=20)throw fail('Batas perangkat tercapai.',409);
    db.prepare('INSERT INTO push_subscriptions VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,created_at=excluded.created_at').run(s.endpoint,userId,s.keys.p256dh,s.keys.auth,now());
  }
  function unsubscribe(userId,endpoint){if(typeof endpoint==='string')db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND user_id=?').run(endpoint,userId);}
  function detachOther(userId,raw){if(!raw)return;try{const s=validatedSubscription(raw);db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND p256dh=? AND auth=? AND user_id<>?').run(s.endpoint,s.keys.p256dh,s.keys.auth,userId);}catch{/* ignore malformed optional device */}}
  function dueReminders(){
    const tomorrow=todayJakarta(now()+24*HOUR);
    for(const l of db.prepare("SELECT id,borrower_id,due_date FROM loans WHERE status='BORROWED' AND due_date<=?").all(tomorrow)){
      insert.run(`due:${l.id}:${l.due_date}`,l.id,l.borrower_id,'Pengingat pengembalian alat','BORROWED',1,now(),now());
    }
  }
  let running=null,stopped=false;
  async function run(){
    dueReminders();
    const jobs=db.prepare(`SELECT j.*,l.status,l.due_date,u.email,u.email_verified_at FROM notification_jobs j JOIN loans l ON l.id=j.loan_id JOIN users u ON u.id=j.user_id WHERE j.email_state='pending' OR (j.next_push_at IS NOT NULL AND j.next_push_at<=?) ORDER BY j.created_at`).all(now());
    for(const j of jobs){
      if(stopped)break;
      const body=`${j.title}. Buka LabPass untuk memeriksa transaksi ${j.loan_id}.`;
      // Email: one attempt per event (record before request to avoid retry after uncertain delivery).
      if(j.email_state==='pending'&&sendMail){
        if(!j.email||!j.email_verified_at)db.prepare("UPDATE notification_jobs SET email_state='skipped' WHERE id=?").run(j.id);
        else{
          db.prepare("UPDATE notification_jobs SET email_state='sending' WHERE id=?").run(j.id);
          try{await sendMail({to:j.email,title:j.title,body});db.prepare("UPDATE notification_jobs SET email_state='sent' WHERE id=?").run(j.id);}
          catch(e){db.prepare("UPDATE notification_jobs SET email_state='failed' WHERE id=?").run(j.id);console.warn('Email notifikasi gagal:',j.id,e.message);}
        }
      }
      if(j.next_push_at===null||j.next_push_at>now())continue;
      // A repeated reminder stops as soon as its actionable state no longer applies.
      const current=db.prepare('SELECT status FROM loans WHERE id=?').get(j.loan_id)?.status;
      if(j.repeat_push&&current!==j.expected_status){db.prepare('UPDATE notification_jobs SET next_push_at=NULL WHERE id=?').run(j.id);continue;}
      if(!sendPush)continue;
      const subs=db.prepare('SELECT * FROM push_subscriptions WHERE user_id=?').all(j.user_id);
      if(!subs.length){
        if(!j.repeat_push)db.prepare('UPDATE notification_jobs SET next_push_at=NULL WHERE id=?').run(j.id);
        continue;
      }
      // Claim before network I/O; never flood after a restart. One push cycle per 12 h.
      db.prepare('UPDATE notification_jobs SET next_push_at=?,push_count=push_count+1 WHERE id=?').run(j.repeat_push?now()+PUSH_INTERVAL:null,j.id);
      for(const s of subs){
        if(stopped)break;
        if(!db.prepare('SELECT 1 FROM push_subscriptions WHERE endpoint=? AND user_id=?').get(s.endpoint,j.user_id))continue;
        try{await sendPush({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},{title:'LabPass',body:j.title+' — buka LabPass untuk detail.',tag:j.id,url:'/'});}
        catch(e){if([404,410].includes(e.statusCode))unsubscribe(j.user_id,s.endpoint);else console.warn('Push notifikasi gagal:',j.id,e.statusCode||'network');}
      }
    }
  }
  function tick(){if(stopped)return Promise.resolve();if(!running)running=run().catch(e=>console.error('Scheduler notifikasi:',e.message)).finally(()=>{running=null;});return running;}
  async function stop(){stopped=true;await running;}
  return {queueEvent,subscribe,unsubscribe,detachOther,tick,stop,publicKey};
}
