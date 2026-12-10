import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { openDatabase } from '../lib/database.js';
import { LabService, canonical, digest } from '../lib/service.js';
import { openChain } from '../lib/chain.js';

async function setup(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const db = openDatabase(':memory:');
  const chain = await openChain(dir, { memory: true, users: db.prepare('SELECT id,role FROM users').all() });
  const service = new LabService(db, dir, chain);
  t.after(async () => {
    await chain.close();
    db.close();
    if (path.basename(dir).startsWith(prefix)) fs.rmSync(dir, { recursive: true, force: true });
  });
  const user = id => db.prepare('SELECT * FROM users WHERE id=?').get(id);
  return { dir, db, chain, service, user };
}

// Menjalankan satu peminjaman sampai pemeriksaan pengembalian: menghasilkan tiga bukti berturut-turut untuk satu alat.
async function threeProofs(service, db, user) {
  const student = user('mhs-4');
  const staff = user('staff-pkl');
  const assetId = 'LP-PSU-001';
  const check = { condition: 'Baik', components: service.asset(assetId).components.map(item => ({ id: item.id, received: item.quantity })) };
  const loan = service.createLoan(student, { asset_id: assetId, purpose: 'Uji rantai hash', lecturer: 'Dosen Demo', start_date: '2026-11-23', due_date: '2026-11-24' });
  service.action(loan.id, staff, 'approve');
  service.action(loan.id, staff, 'handover', {...check,qr_payload:service.loan(loan.id,staff).asset_code});
  service.action(loan.id, student, 'confirm-pickup');
  service.action(loan.id, student, 'request-return');
  service.action(loan.id, staff, 'inspect-return', {...check,qr_payload:service.loan(loan.id,staff).asset_code});
  await service.flushEvidence();
  const proofs = db.prepare(`SELECT p.* FROM evidence_records p JOIN loan_events e ON e.id=p.event_id
    WHERE e.loan_id=? ORDER BY p.rowid`).all(loan.id);
  assert.equal(proofs.length, 3);
  return { proofs, student, staff };
}

test('Rantai tiga bukti berturut-turut untuk satu alat cocok di database dan di event kontrak', async t => {
  const { db, service, user } = await setup(t, 'labpass-hashchain-');
  const { proofs, student } = await threeProofs(service, db, user);
  const payloads = proofs.map(proof => JSON.parse(proof.payload_json));

  for (const payload of payloads) assert.equal(payload.schema, 'labpass-evidence-v2');
  assert.equal(payloads[0].previousDigest, null);
  assert.equal(payloads[1].previousDigest, proofs[0].digest);
  assert.equal(payloads[2].previousDigest, proofs[1].digest);

  for (const proof of proofs) {
    const result = await service.verify(proof.id, student);
    assert.equal(result.dbMatches, true);
    assert.equal(result.chainMatches, true);
    assert.equal(result.chainLink.applicable, true);
    assert.equal(result.chainLink.previousMatchesDb, true, proof.id);
    assert.equal(result.chainLink.previousMatchesChain, true, proof.id);
  }
  const first = await service.verify(proofs[0].id, student);
  assert.equal(first.chainLink.previousDigest, null);
  assert.equal(first.chainLink.chainPreviousDigest, null);
  assert.equal(first.chainLink.previousRecordIntact, null);
});

test('Mengubah bukti di tengah rantai terdeteksi oleh bukti itu sendiri dan bukti sesudahnya', async t => {
  const { db, service, user } = await setup(t, 'labpass-hashchain-tamper-');
  const { proofs, student } = await threeProofs(service, db, user);
  const [, middle, last] = proofs;
  const tampered = JSON.parse(middle.payload_json);
  tampered.evidence.notes = 'Catatan diubah diam-diam';
  const tamperedJson = canonical(tampered);

  // Kasus 1: isi bukti tengah diubah, digest tersimpan dibiarkan.
  db.prepare('UPDATE evidence_records SET payload_json=? WHERE id=?').run(tamperedJson, middle.id);
  assert.equal((await service.verify(middle.id, student)).dbMatches, false);
  const afterContentChange = await service.verify(last.id, student);
  assert.equal(afterContentChange.chainLink.previousRecordIntact, false);
  assert.equal(afterContentChange.chainLink.previousMatchesDb, true);

  // Kasus 2: isi dan digest tersimpan sama-sama diganti agar database terlihat konsisten.
  db.prepare('UPDATE evidence_records SET digest=? WHERE id=?').run(digest(tamperedJson), middle.id);
  const middleResult = await service.verify(middle.id, student);
  assert.equal(middleResult.dbMatches, true);
  assert.equal(middleResult.chainMatches, false);
  const lastResult = await service.verify(last.id, student);
  assert.equal(lastResult.chainLink.previousRecordIntact, true);
  assert.equal(lastResult.chainLink.previousMatchesDb, false);
  // Event kontrak tetap menyimpan digest asli, sehingga bukti terakhir masih cocok dengan chain.
  assert.equal(lastResult.chainLink.previousMatchesChain, true);
  assert.equal(lastResult.chainLink.chainPreviousDigest, middle.digest);
});

test('Bukti schema v1 tidak diubah dan tetap terverifikasi tanpa pemeriksaan rantai', async t => {
  const { db, service, user, chain } = await setup(t, 'labpass-hashchain-v1-');
  const student = user('mhs-1');
  const loan = service.createLoan(student, { asset_id: 'LP-RL-001', purpose: 'Bukti lama', lecturer: 'Dosen Demo', start_date: '2026-11-23', due_date: '2026-11-24' });
  // Bukti gaya lama (tanpa previousDigest) dicatat admin lewat recordEvidence, seperti data sebelum revisi.
  const eventId = randomUUID();
  db.prepare('INSERT INTO loan_events VALUES(?,?,?,?,?,?)').run(eventId, loan.id, student.id, 'handover', new Date().toISOString(), 'Bukti lama');
  const proofId = 'PROOF-' + randomUUID();
  const payload = canonical({ schema: 'labpass-evidence-v1', id: proofId, eventId, borrower: service.publicUser(student), attachments: [] });
  db.prepare('INSERT INTO evidence_records(id,event_id,payload_json,digest,archive_path) VALUES(?,?,?,?,?)').run(proofId, eventId, payload, digest(payload), `archives/${proofId}.json`);
  fs.writeFileSync(path.join(service.dataDir, 'archives', `${proofId}.json`), payload);
  await chain.anchor(proofId, digest(payload));
  db.prepare("UPDATE evidence_records SET chain_status='RECORDED' WHERE id=?").run(proofId);

  const result = await service.verify(proofId, student);
  assert.equal(result.dbMatches, true);
  assert.equal(result.archiveMatches, true);
  assert.equal(result.chainMatches, true);
  assert.equal(result.chainLink.applicable, false);
  assert.equal(db.prepare('SELECT payload_json FROM evidence_records WHERE id=?').get(proofId).payload_json, payload);
});
