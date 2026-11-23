import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../lib/database.js';
import { LabService } from '../lib/service.js';
import { openChain } from '../lib/chain.js';

test('Tandai sudah diperiksa tercatat di aplikasi dengan aktor, waktu, dan tx hash yang cocok dengan kontrak', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labpass-asset-events-'));
  const db = openDatabase(':memory:');
  const chain = await openChain(dir, { memory: true, users: db.prepare('SELECT id,role FROM users').all() });
  const service = new LabService(db, dir, chain);
  t.after(async () => {
    await chain.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const user = id => db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const staff = user('staff-pkl');
  const assetId = 'LP-SPC-001'; // data dummy: unit ini dimulai dengan status perlu pemeriksaan

  // Mahasiswa tidak boleh melepas alat, dan percobaan yang ditolak tidak meninggalkan catatan.
  assert.throws(() => service.releaseAsset(assetId, user('mhs-4')), { status: 403 });
  assert.equal(db.prepare('SELECT count(*) n FROM asset_events').get().n, 0);

  const before = new Date().toISOString();
  service.releaseAsset(assetId, staff);
  // Sebelum antrian diproses, catatan aplikasi sudah ada tetapi belum tercatat di kontrak.
  const pending = service.assetEvents(assetId);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].chain_status, 'PENDING');
  await service.flushEvidence();

  const [event] = service.assetEvents(assetId);
  assert.equal(event.type, 'release');
  assert.equal(event.actor_id, staff.id);
  assert.equal(event.previous_status, 'INSPECTION');
  assert.equal(event.previous_condition, 'Perlu pemeriksaan');
  assert.ok(event.created_at >= before);
  assert.equal(event.chain_method, 'releaseAsset');
  assert.equal(event.chain_status, 'RECORDED');
  assert.match(event.tx_hash, /^0x[0-9a-f]{64}$/);
  assert.equal(event.chain_from.toLowerCase(), chain.walletOf(staff.id).toLowerCase());

  // Modal detail alat memakai listAssets; riwayat on-chain mencocokkan event AssetReleased dengan catatan aplikasi.
  assert.equal(service.listAssets().find(asset => asset.id === assetId).events.length, 1);
  const history = await service.assetHistory(assetId);
  const release = history.items.find(item => item.kind === 'release');
  assert.equal(release.txHash, event.tx_hash);
  assert.equal(release.appEvent.id, event.id);
  assert.equal(release.appEvent.actorMatches, true);
  assert.equal(history.appEvents.length, 1);
  assert.equal(service.asset(assetId).status, 'AVAILABLE');
});

test('releaseAsset lama yang hanya ada di antrian transaksi dipulihkan sebagai catatan aplikasi', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labpass-asset-events-migrate-'));
  const file = path.join(dir, 'labpass.sqlite');
  let db = openDatabase(file);
  // Meniru data sebelum revisi: baris chain_ops releaseAsset tanpa asset_event_id.
  db.prepare("INSERT INTO chain_ops(id,loan_id,asset_id,actor_id,method,args_json,status,tx_hash,created_at) VALUES('OP-LAMA',NULL,'LP-SPC-001','staff-zaenal','releaseAsset',?,'RECORDED','0xabc','2026-11-20T10:00:00.000Z')")
    .run(JSON.stringify({ assetId: 'LP-SPC-001' }));
  db.close();

  db = openDatabase(file);
  // Tutup database dulu sebelum menghapus folder (Windows mengunci file yang masih terbuka).
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const events = db.prepare('SELECT * FROM asset_events').all();
  assert.equal(events.length, 1);
  assert.equal(events[0].actor_id, 'staff-zaenal');
  assert.equal(events[0].created_at, '2026-11-20T10:00:00.000Z');
  assert.equal(db.prepare("SELECT asset_event_id FROM chain_ops WHERE id='OP-LAMA'").get().asset_event_id, events[0].id);

  // Membuka ulang tidak membuat catatan ganda.
  db.close();
  db = openDatabase(file);
  assert.equal(db.prepare('SELECT count(*) n FROM asset_events').get().n, 1);
});
