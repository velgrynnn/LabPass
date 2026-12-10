import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openDatabase} from '../lib/database.js';
import {LabService,digest} from '../lib/service.js';
const setup=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'labpass-inventory-'));
  const db=openDatabase(path.join(dir,'test.sqlite'));
  const service=new LabService(db,dir,null);
  t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
  const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id);
  return {db,service,staff:user('staff-zaenal'),student:user('mhs-1'),dir};
};
const assetData=(code)=>({code,name:'DSP Starter Kit',category:'DSP',description:'Unit laboratorium',condition:'Baik',components:[{name:'Kabel USB',quantity:1}]});
const loanData=id=>({asset_id:id,purpose:'Praktikum',lecturer:'Dosen',start_date:'2026-12-08',due_date:'2026-12-10'});
const checklist=(s,id,qr)=>({condition:'Baik',components:s.asset(id).components.map(c=>({id:c.id,received:c.quantity})),qr_payload:qr});
test('staff-only create/edit, historical codes cannot be assigned to another unit, stable ID',t=>{
 const {service:s,staff,student}=setup(t);
 assert.throws(()=>s.saveAsset(student,assetData('DSP01')),{status:403});
 const a=s.saveAsset(staff,assetData('DSP01'));
 assert.equal(a.code,'DSP01');assert.notEqual(a.id,a.code);assert.equal(a.components.length,1);
 assert.throws(()=>s.saveAsset(staff,assetData('dsp01')),{status:409});
 assert.throws(()=>s.saveAsset(student,assetData('DSP03'),a.id),{status:403});
 const edited=s.saveAsset(staff,assetData('DSP03'),a.id);
 assert.equal(edited.id,a.id);assert.equal(edited.code,'DSP03');
 assert.throws(()=>s.saveAsset(staff,assetData('DSP01')),{status:409});
 assert.equal(s.assetEvents(a.id).length,2);
});
test('mandatory backend QR at handover/return, wrong code changes neither status nor events; proof and snapshot preserved',t=>{
 const {db,service:s,staff,student}=setup(t);
 const a=s.saveAsset(staff,assetData('DSP01'));s.saveAsset(staff,assetData('DSP02'));
 const l=s.createLoan(student,loanData(a.id));
 assert.throws(()=>s.saveAsset(staff,assetData('DSP03'),a.id),{status:409});
 s.action(l.id,staff,'approve');const n=s.detail(l.id,staff).events.length;
 assert.throws(()=>s.action(l.id,staff,'handover',checklist(s,a.id,undefined)),/Scan QR/);
 assert.throws(()=>s.action(l.id,staff,'handover',checklist(s,a.id,'LABPASS:DSP02')),{status:409});
 assert.equal(s.loan(l.id,staff).status,'APPROVED');assert.equal(s.detail(l.id,staff).events.length,n);
 s.action(l.id,staff,'handover',checklist(s,a.id,'LABPASS:DSP01'));
 s.action(l.id,student,'confirm-pickup');
 assert.equal(JSON.parse(s.loan(l.id,staff).checkout_json).qr.scannedCode,'DSP01');
 s.action(l.id,student,'request-return');
 assert.throws(()=>s.action(l.id,staff,'inspect-return',checklist(s,a.id,'DSP02')),{status:409});
 assert.equal(s.loan(l.id,staff).status,'RETURN_REQUESTED');
 s.action(l.id,staff,'inspect-return',checklist(s,a.id,'DSP01'));s.action(l.id,student,'confirm-return');
 const proof=db.prepare("SELECT p.* FROM evidence_records p JOIN loan_events e ON e.id=p.event_id WHERE e.loan_id=? AND e.type='confirm-pickup'").get(l.id);
 assert.equal(JSON.parse(proof.payload_json).loan.assetCode,'DSP01');assert.equal(digest(proof.payload_json),proof.digest);
 assert.equal(JSON.parse(proof.payload_json).evidence.qr.result,'MATCH');
 s.saveAsset(staff,{...assetData('DSP03'),name:'Nama baru'},a.id);
 assert.equal(s.loan(l.id,staff).asset_code,'DSP01');assert.equal(s.loan(l.id,staff).asset_name,'DSP Starter Kit');
 assert.equal(s.asset(a.id).code,'DSP03');assert.equal(s.proof(proof.id,student).digest,proof.digest);
 assert.throws(()=>s.checkQr(s.asset(a.id),'DSP01',staff),{status:409});
});
test('logbook WIB includes loans crossing midnight, excludes unconfirmed, reports real evidence/status; staff only',t=>{
 const {db,service:s,staff,student}=setup(t);
 const a=s.saveAsset(staff,assetData('DSP01'));
 const l=s.createLoan(student,loanData(a.id));s.action(l.id,staff,'approve');s.action(l.id,staff,'handover',checklist(s,a.id,'DSP01'));
 assert.equal(s.dailyLog(staff,'2026-12-08').rows.length,0);
 s.action(l.id,student,'confirm-pickup');s.action(l.id,student,'request-return');s.action(l.id,staff,'inspect-return',checklist(s,a.id,'DSP01'));s.action(l.id,student,'confirm-return');
 // Synthetic timestamps only for selection / duration test (22:00 WIB day 8, 02:00 WIB day 9).
 db.prepare("UPDATE loan_events SET created_at=? WHERE loan_id=? AND type='confirm-pickup'").run('2026-12-08T15:00:00.000Z',l.id);
 db.prepare("UPDATE loan_events SET created_at=? WHERE loan_id=? AND type='confirm-return'").run('2026-12-08T19:00:00.000Z',l.id);
 s.saveAsset(staff,assetData('DSP03'),a.id);
 assert.throws(()=>s.dailyLog(student,'2026-12-08'),{status:403});
 assert.throws(()=>s.dailyLog(staff,'2026-02-30'),/Tanggal/);
 const first=s.dailyLog(staff,'2026-12-08').rows[0];const second=s.dailyLog(staff,'2026-12-09').rows[0];
 assert.equal(first.code,'DSP01');assert.equal(first.elapsedSeconds,7200);assert.equal(second.elapsedSeconds,14400);assert.equal(first.plannedDays,3);
 assert.equal(first.pickup.status,'PENDING');assert.equal(first.pickup.txHash,null);assert.match(first.pickup.digest,/^0x[0-9a-f]{64}$/);
 assert.equal(first.qr.scannedCode,'DSP01');assert.equal(s.dailyLog(staff,'2026-12-10').rows.length,0);
});
test('migrasi SQLite lama menambahkan kode dan snapshot tanpa mengganti ID maupun transaksi',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'labpass-inventory-migration-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'old.sqlite');let db=openDatabase(file);
 try {
   db.prepare('INSERT INTO loans(id,asset_id,borrower_id,purpose,lecturer,start_date,due_date,status,created_at,updated_at,onchain) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('OLD','LP-RL-001','mhs-1','Praktikum','Dosen','2026-12-07','2026-12-08','CLOSED','2026-12-07T00:00:00.000Z','2026-12-08T00:00:00.000Z',1);
   db.exec('DROP TRIGGER asset_initial_code; DROP INDEX asset_unique_code; DROP TABLE asset_code_history; ALTER TABLE assets DROP COLUMN code; ALTER TABLE loans DROP COLUMN asset_code_snapshot; ALTER TABLE loans DROP COLUMN asset_name_snapshot; ALTER TABLE loans DROP COLUMN borrower_name_snapshot;');
 }finally{db.close();}
 for(let i=0;i<2;i++){
   db=openDatabase(file);
   try{
     assert.equal(db.prepare("SELECT code FROM assets WHERE id='LP-RL-001'").get().code,'LP-RL-001');
     const loan=db.prepare("SELECT * FROM loans WHERE id='OLD'").get();assert.equal(loan.asset_id,'LP-RL-001');assert.equal(loan.asset_code_snapshot,'LP-RL-001');assert.equal(loan.onchain,1);
     assert.equal(db.prepare('SELECT count(*) n FROM assets').get().n,8);
   }finally{db.close();}
 }
});
