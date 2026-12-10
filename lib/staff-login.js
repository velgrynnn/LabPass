import { randomInt, randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
// Short staff passwords are not sufficient authentication. A fresh OTP is required on every login for verified staff.
export function createStaffLogin({db,secret,sendOtp,now=Date.now}){
  const challenges=new Map();
  db.exec('CREATE TABLE IF NOT EXISTS staff_login_rate(user_id TEXT NOT NULL, at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS staff_login_rate_user ON staff_login_rate(user_id,at)');
  const digest=(id,otp)=>createHmac('sha256',secret).update(`${id}:${otp}`).digest();
  async function issue(user){
    const t=now();for(const [id,c] of challenges)if(c.expires<=t)challenges.delete(id);
    db.prepare('DELETE FROM staff_login_rate WHERE at<?').run(t-3600000);
    const rows=db.prepare('SELECT at FROM staff_login_rate WHERE user_id=? ORDER BY at DESC').all(user.id);
    if(rows.length>=5||(rows[0]&&t-rows[0].at<60000))throw fail(429,'Tunggu sebelum meminta OTP login staf lagi.');
    db.prepare('INSERT INTO staff_login_rate VALUES(?,?)').run(user.id,t);
    const id=randomUUID(),otp=String(randomInt(0,1000000)).padStart(6,'0');
    for(const [key,c] of challenges)if(c.userId===user.id)challenges.delete(key);
    challenges.set(id,{userId:user.id,hash:digest(id,otp),expires:t+300000,attempts:0,ready:false});
    try{await sendOtp({to:user.email,otp});}catch{challenges.delete(id);throw fail(503,'OTP login staf belum dapat dikirim.');}
    const c=challenges.get(id);if(c)c.ready=true;
    return {otp_required:true,challenge_id:id};
  }
  function verify(id,otp){
    const c=challenges.get(id);
    if(!c||!c.ready||c.expires<=now()||c.attempts>=5){challenges.delete(id);throw fail(401,'OTP login tidak berlaku. Silakan masuk kembali.');}
    c.attempts++;
    if(typeof otp!=='string'||!/^\d{6}$/.test(otp)||!timingSafeEqual(c.hash,digest(id,otp))){if(c.attempts>=5)challenges.delete(id);throw fail(400,'OTP login salah.');}
    challenges.delete(id);return c.userId;
  }
  return {issue,verify};
}
