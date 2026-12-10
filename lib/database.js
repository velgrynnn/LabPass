import { DatabaseSync } from 'node:sqlite';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

export function passwordHash(password, salt = randomBytes(16).toString('hex')) { return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`; }
export function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(hash, 'hex'));
}
export function openDatabase(filename, { seedDemo = true } = {}) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,nim TEXT,role TEXT NOT NULL CHECK(role IN ('student','staff')),password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,inventory_number TEXT,condition TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('AVAILABLE','RESERVED','BORROWED','INSPECTION')));
    CREATE TABLE IF NOT EXISTS asset_components(id TEXT PRIMARY KEY,asset_id TEXT NOT NULL REFERENCES assets(id),name TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0));
    CREATE TABLE IF NOT EXISTS loans(id TEXT PRIMARY KEY,asset_id TEXT NOT NULL REFERENCES assets(id),borrower_id TEXT NOT NULL REFERENCES users(id),purpose TEXT NOT NULL,lecturer TEXT NOT NULL,start_date TEXT NOT NULL,due_date TEXT NOT NULL,status TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,staff_id TEXT REFERENCES users(id),rejection_note TEXT,checkout_json TEXT,return_json TEXT);
    CREATE TABLE IF NOT EXISTS loan_events(id TEXT PRIMARY KEY,loan_id TEXT NOT NULL REFERENCES loans(id),actor_id TEXT NOT NULL REFERENCES users(id),type TEXT NOT NULL,created_at TEXT NOT NULL,note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS evidence_records(id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES loan_events(id),payload_json TEXT NOT NULL,digest TEXT NOT NULL,archive_path TEXT NOT NULL,chain_status TEXT NOT NULL DEFAULT 'PENDING',tx_hash TEXT,block_number INTEGER,gas_used TEXT,chain_error TEXT);
    CREATE TABLE IF NOT EXISTS attachments(id TEXT PRIMARY KEY,loan_id TEXT NOT NULL REFERENCES loans(id),filename TEXT NOT NULL,mime TEXT NOT NULL,digest TEXT NOT NULL,relative_path TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_custody ON loans(asset_id) WHERE status IN ('APPROVED','HANDOVER_PENDING','BORROWED','RETURN_REQUESTED','RETURN_PENDING');
  `);
  // Existing photos keep an explicit legacy label. Archived proofs are never rewritten.
  const attachmentColumns = db.prepare('PRAGMA table_info(attachments)').all();
  if (!attachmentColumns.some(column => column.name === 'stage')) {
    db.exec("ALTER TABLE attachments ADD COLUMN stage TEXT NOT NULL DEFAULT 'LEGACY' CHECK(stage IN ('CHECKOUT','RETURN','LEGACY'))");
  }
  // Kontrak v2: peminjaman baru dicatat sebagai transisi status on-chain (onchain=1).
  // Peminjaman yang dibuat sebelum v2 tetap onchain=0 dan buktinya dicatat dengan recordEvidence oleh admin.
  if (!db.prepare('PRAGMA table_info(loans)').all().some(column => column.name === 'onchain')) {
    db.exec('ALTER TABLE loans ADD COLUMN onchain INTEGER NOT NULL DEFAULT 0');
  }
  // Antrian transaksi kontrak. Diproses berurutan; satu baris = satu transaksi dari wallet aktor.
  db.exec(`CREATE TABLE IF NOT EXISTS chain_ops(
    id TEXT PRIMARY KEY,
    loan_id TEXT REFERENCES loans(id),
    asset_id TEXT REFERENCES assets(id),
    event_id TEXT REFERENCES loan_events(id),
    evidence_id TEXT REFERENCES evidence_records(id),
    actor_id TEXT NOT NULL,
    method TEXT NOT NULL,
    args_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','RECORDED','FAILED')),
    tx_hash TEXT,
    block_number INTEGER,
    gas_used TEXT,
    from_address TEXT,
    error TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS chain_ops_event ON chain_ops(event_id);`);
  // Kejadian tingkat alat yang tidak terikat satu peminjaman, misalnya petugas menandai alat selesai diperiksa (releaseAsset).
  db.exec(`CREATE TABLE IF NOT EXISTS asset_events(
    id TEXT PRIMARY KEY,
    asset_id TEXT NOT NULL REFERENCES assets(id),
    actor_id TEXT NOT NULL REFERENCES users(id),
    type TEXT NOT NULL,
    previous_status TEXT,
    previous_condition TEXT,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS asset_events_asset ON asset_events(asset_id);`);
  if (!db.prepare('PRAGMA table_info(chain_ops)').all().some(column => column.name === 'asset_event_id')) {
    db.exec('ALTER TABLE chain_ops ADD COLUMN asset_event_id TEXT REFERENCES asset_events(id)');
  }
  // Data lama: releaseAsset yang dulu hanya ada di antrian kontrak dipulihkan sebagai catatan aplikasi.
  const orphanReleases = db.prepare("SELECT id, asset_id, actor_id, created_at FROM chain_ops WHERE method='releaseAsset' AND asset_event_id IS NULL ORDER BY rowid").all();
  for (const op of orphanReleases) {
    const eventId = `AEV-${op.id}`;
    db.prepare("INSERT OR IGNORE INTO asset_events(id,asset_id,actor_id,type,note,created_at) VALUES(?,?,?,'release',?,?)")
      .run(eventId, op.asset_id, op.actor_id, 'Petugas menandai alat selesai diperiksa (dipulihkan dari antrian transaksi lama)', op.created_at);
    db.prepare('UPDATE chain_ops SET asset_event_id=? WHERE id=?').run(eventId, op.id);
  }
  if (seedDemo && !db.prepare('SELECT count(*) as n FROM users').get().n) seed(db);
  const columns=db.prepare('PRAGMA table_info(users)').all().map(c=>c.name);
  for(const [name,type] of [['email','TEXT'],['email_verified_at','TEXT'],['profile_photo','TEXT']]) if(!columns.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS unique_student_nim ON users(nim) WHERE nim IS NOT NULL; CREATE UNIQUE INDEX IF NOT EXISTS unique_student_email ON users(email) WHERE email IS NOT NULL;');
  // Kode stiker dapat berubah; ID internal tetap menjadi kunci FK dan blockchain.
  const ac=db.prepare('PRAGMA table_info(assets)').all().map(c=>c.name);
  if(!ac.includes('code')) db.exec('ALTER TABLE assets ADD COLUMN code TEXT');
  db.exec(`UPDATE assets SET code=id WHERE code IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS asset_unique_code ON assets(code COLLATE NOCASE);
    CREATE TABLE IF NOT EXISTS asset_code_history(code TEXT COLLATE NOCASE PRIMARY KEY, asset_id TEXT NOT NULL REFERENCES assets(id));
    INSERT OR IGNORE INTO asset_code_history SELECT code,id FROM assets;
    CREATE TRIGGER IF NOT EXISTS asset_initial_code AFTER INSERT ON assets BEGIN
      UPDATE assets SET code=coalesce(NEW.code,NEW.id) WHERE id=NEW.id;
      INSERT INTO asset_code_history(code,asset_id) VALUES(coalesce(NEW.code,NEW.id),NEW.id);
    END;
    CREATE INDEX IF NOT EXISTS loan_event_log ON loan_events(type,created_at,loan_id);`);
  const lc=db.prepare('PRAGMA table_info(loans)').all().map(c=>c.name);
  for(const name of ['asset_code_snapshot','asset_name_snapshot','borrower_name_snapshot']) if(!lc.includes(name)) db.exec(`ALTER TABLE loans ADD COLUMN ${name} TEXT`);
  db.exec(`UPDATE loans SET asset_code_snapshot=coalesce(asset_code_snapshot,(SELECT code FROM assets WHERE id=loans.asset_id)),
      asset_name_snapshot=coalesce(asset_name_snapshot,(SELECT name FROM assets WHERE id=loans.asset_id)),
      borrower_name_snapshot=coalesce(borrower_name_snapshot,(SELECT name FROM users WHERE id=loans.borrower_id))
      WHERE asset_code_snapshot IS NULL OR asset_name_snapshot IS NULL OR borrower_name_snapshot IS NULL;`);
  return db;
}
function seed(db) {
  const users = [ ['staff-zaenal','Pak Zaenal (akun dummy)',null,'staff'],['staff-pkl','Petugas PKL (akun dummy)',null,'staff'],...Array.from({length:5},(_,i)=>[`mhs-${i+1}`,['Alya','Bima','Citra','Dimas','Elin'][i]+' (dummy)',`DUMMY-ET-00${i+1}`,'student']) ];
  const insert = db.prepare('INSERT INTO users(id,name,nim,role,password_hash) VALUES(?,?,?,?,?)');
  for(const u of users) insert.run(...u,passwordHash('demo123'));
  const examples = [
    ['LP-RL-001','Board RL M-2','Board praktikum','Modul latihan RL, unit simulasi 01',null,['Kabel penghubung','Kabel catu daya']],
    ['LP-RL-002','Board RL M-2','Board praktikum','Modul latihan RL, unit simulasi 02',null,['Kabel penghubung','Kabel catu daya']],
    ['LP-DSK-001','DSP Starter Kit','Pemrosesan sinyal','Paket DSP untuk latihan, bukan inventaris resmi',null,['Adaptor','Kabel USB']],
    ['LP-PLT-001','ADALM-Pluto','Radio digital','Paket radio simulasi untuk penelitian',null,['Kabel USB','Kabel coax','Antena']],
    ['LP-OSC-001','Osiloskop Digital','Pengukuran','Unit simulasi untuk pengukuran dasar','DUMMY-ASSET-005',['Probe kanal 1','Probe kanal 2','Kabel daya']],
    ['LP-PSU-001','Power Supply DC','Catu daya','Catu daya laboratorium simulasi','DUMMY-ASSET-006',['Kabel daya','Kabel keluaran']],
    ['LP-SGN-001','Signal Generator','Pengukuran','Generator sinyal simulasi','DUMMY-ASSET-007',['Kabel daya','Kabel BNC']],
    ['LP-SPC-001','Spectrum Analyzer','Pengukuran','Unit dummy sedang menunggu pemeriksaan','DUMMY-ASSET-008',['Kabel daya','Atenuator']]
  ];
  for (const [id,name,cat,desc,inv,parts] of examples) {
    db.prepare('INSERT INTO assets(id,name,category,description,inventory_number,condition,status) VALUES(?,?,?,?,?,?,?)').run(id,name,cat,desc,inv,id==='LP-SPC-001'?'Perlu pemeriksaan':'Baik',id==='LP-SPC-001'?'INSPECTION':'AVAILABLE');
    parts.forEach((p,i)=>db.prepare('INSERT INTO asset_components VALUES(?,?,?,?)').run(`${id}-C${i+1}`,id,p,1));
  }
}
