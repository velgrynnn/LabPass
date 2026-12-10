import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createStaffLogin} from '../lib/staff-login.js';
test('staff login challenge, cooldown, wrong OTP, replay and expiry',async()=>{
 const db=new DatabaseSync(':memory:');let t=Date.now(),sent;
 const service=createStaffLogin({db,secret:'a'.repeat(32),now:()=>t,sendOtp:async x=>{sent=x}});
 const user={id:'staff-1',email:'staff@example.org'};
 const c=await service.issue(user);assert.equal(sent.to,user.email);assert.equal(c.otp_required,true);
 await assert.rejects(service.issue(user),{status:429});
 assert.throws(()=>service.verify(c.challenge_id,'bad'),{status:400});
 assert.equal(service.verify(c.challenge_id,sent.otp),user.id);
 assert.throws(()=>service.verify(c.challenge_id,sent.otp),{status:401});
 t+=61000;const c2=await service.issue(user);t+=300001;assert.throws(()=>service.verify(c2.challenge_id,sent.otp),{status:401});db.close();
});
