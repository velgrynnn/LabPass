import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../lib/database.js';
import {createNotifications,PUSH_INTERVAL,validatedSubscription} from '../lib/notifications.js';
const fakeSub=(n=1)=>({endpoint:`https://fcm.googleapis.com/fcm/send/test${n}`,keys:{p256dh:Buffer.alloc(65,n).toString('base64url'),auth:Buffer.alloc(16,n).toString('base64url')}});
test('persistent email once, push 12h, role targeting, status cancellation, restart',async()=>{
 const db=openDatabase(':memory:');let now=Date.parse('2026-12-08T10:00:00Z');const mail=[],push=[];
 db.prepare('UPDATE users SET email=?,email_verified_at=? WHERE id=?').run('student@example.org','2026-12-08','mhs-1');
 db.prepare('UPDATE users SET email=?,email_verified_at=? WHERE id=?').run('staff@example.org','2026-12-08','staff-zaenal');
 db.prepare('INSERT INTO loans(id,asset_id,borrower_id,purpose,lecturer,start_date,due_date,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run('L1','LP-RL-001','mhs-1','Praktikum','Dosen','2026-12-08','2026-12-11','REQUESTED','2026-12-08','2026-12-08');
 const options={now:()=>now,publicKey:'test',sendMail:async x=>mail.push(x),sendPush:async(s,p)=>push.push([s,p])};
 let n=createNotifications(db,options);n.subscribe('staff-zaenal',fakeSub(1));n.subscribe('mhs-1',fakeSub(2));n.queueEvent('e1','L1','REQUESTED','mhs-1');await n.tick();
 assert.equal(mail.length,1);assert.equal(mail[0].to,'staff@example.org');assert.equal(push.length,1);assert.equal(push[0][0].endpoint,fakeSub(1).endpoint);
 now+=PUSH_INTERVAL-1;await n.tick();assert.equal(push.length,1);await n.stop();n=createNotifications(db,options);now+=1;await n.tick();assert.equal(push.length,2);assert.equal(mail.length,1);
 db.prepare("UPDATE loans SET status='APPROVED' WHERE id='L1'").run();n.queueEvent('e2','L1','approve','staff-zaenal');await n.tick();assert.equal(mail.length,2);assert.equal(push.length,3);assert.equal(push[2][0].endpoint,fakeSub(2).endpoint);
 db.prepare("UPDATE loans SET status='CLOSED' WHERE id='L1'").run();now+=PUSH_INTERVAL;await n.tick();assert.equal(push.length,3);assert.equal(mail.length,2);
 n.unsubscribe('mhs-2',fakeSub(2).endpoint);assert.equal(db.prepare('SELECT count(*) n FROM push_subscriptions WHERE user_id=?').get('mhs-1').n,1);n.unsubscribe('mhs-1',fakeSub(2).endpoint);assert.equal(db.prepare('SELECT count(*) n FROM push_subscriptions WHERE user_id=?').get('mhs-1').n,0);
 assert.throws(()=>validatedSubscription({...fakeSub(),endpoint:'https://127.0.0.1/'}),{status:400});
 await n.stop();db.close();
});
test('due reminder begins H-1 Jakarta and stops after return',async()=>{
 const db=openDatabase(':memory:');let now=Date.parse('2026-12-08T16:00:00Z');const mail=[],push=[];
 db.prepare('UPDATE users SET email=?,email_verified_at=? WHERE id=?').run('student@example.org','2026-12-08','mhs-1');
 db.prepare('INSERT INTO loans(id,asset_id,borrower_id,purpose,lecturer,start_date,due_date,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run('L1','LP-RL-001','mhs-1','Praktikum','Dosen','2026-12-08','2026-12-10','BORROWED','2026-12-08','2026-12-08');
 const n=createNotifications(db,{now:()=>now,publicKey:'test',sendMail:async x=>mail.push(x),sendPush:async(s,p)=>push.push([s,p])});n.subscribe('mhs-1',fakeSub());await n.tick();assert.equal(push.length,0);
 now+=3600000;await n.tick();assert.equal(push.length,1);assert.equal(mail.length,1);now+=PUSH_INTERVAL;await n.tick();assert.equal(push.length,2);assert.equal(mail.length,1);db.prepare("UPDATE loans SET status='RETURN_REQUESTED' WHERE id='L1'").run();now+=PUSH_INTERVAL;await n.tick();assert.equal(push.length,2);await n.stop();db.close();
});
