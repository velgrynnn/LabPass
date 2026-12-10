import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {openDatabase} from '../lib/database.js';
import {LabService} from '../lib/service.js';
import {parseAssetSheet, importTemplate} from '../lib/asset-import.js';
import {exportLogbook} from '../lib/logbook.js';
const setup=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'labpass-import-'));
  const db=openDatabase(path.join(dir,'test.sqlite'));
  const service=new LabService(db,dir,null);
  t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
  const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id);
  return {db,service,staff:user('staff-zaenal'),student:user('mhs-1')};
};
const xlsx=rows=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Inventaris');return XLSX.write(wb,{bookType:'xlsx',type:'buffer'});};
const header=['Kode alat','Nama alat','Kategori','Deskripsi','No. Inventaris','Kondisi','Kelengkapan'];

test('impor Excel menyimpan banyak alat sekaligus; kode kosong memakai nomor inventaris',t=>{
  const {service:s,staff,student}=setup(t);
  const before=s.listAssets().length;
  const rows=parseAssetSheet(xlsx([header,
    ['DSP01','DSP Starter Kit','Board praktik','Board DSP','INV/STEI/2024/0012','baik','Adaptor | 1; Kabel USB | 2'],
    ['','Osiloskop Digital','Alat ukur','','INV/STEI/2023/0031','',''],
    ['','','','','','',''],
    ['0012','Probe','Aksesori','Probe 10x','','Lecet','Probe']]));
  assert.equal(rows.length,3);
  assert.throws(()=>s.importAssets(student,rows),{status:403});
  const saved=s.importAssets(staff,rows);
  assert.equal(saved.length,3);assert.equal(s.listAssets().length,before+3);
  assert.equal(saved[0].condition,'Baik');assert.deepEqual(saved[0].components.map(c=>[c.name,c.quantity]),[['Adaptor',1],['Kabel USB',2]]);
  assert.equal(saved[1].code,'INV/STEI/2023/0031');assert.equal(saved[1].description,'Osiloskop Digital');
  assert.equal(saved[2].code,'0012');assert.equal(saved[2].status,'AVAILABLE');assert.equal(saved[2].components[0].quantity,1);
  assert.equal(s.assetEvents(saved[1].id)[0].type,'create');
});

test('satu baris salah membatalkan seluruh impor dan menyebut nomor barisnya',t=>{
  const {service:s,staff}=setup(t);
  const before=s.listAssets().length;
  const rows=parseAssetSheet(xlsx([['Daftar alat lab radar'],[],header,
    ['DSP01','DSP Starter Kit','Board praktik','Board DSP','','Baik',''],
    ['dsp01','Duplikat','Board praktik','Kode sama','','Baik',''],
    ['DSP02','Rusak total','Board praktik','x','','Hancur',''],
    ['DSP 03','Spasi','Board praktik','x','','Baik','']]));
  assert.equal(rows[0].row,4);
  assert.throws(()=>s.importAssets(staff,rows),err=>err.status===400&&/baris 5: Kode sudah/.test(err.message)&&/baris 6: Kondisi/.test(err.message)&&/baris 7: Kode alat/.test(err.message));
  assert.equal(s.listAssets().length,before);
  assert.throws(()=>parseAssetSheet(xlsx([['Nama','Kategori']])),/tidak berisi data/);
  assert.throws(()=>parseAssetSheet(xlsx([['A','B'],['1','2']])),/judul kolom/);
});

test('CSV dan template bisa dibaca; Excel logbook memakai kode stiker, bukan ID internal',async t=>{
  const {db,service:s,staff,student}=setup(t);
  const csv=Buffer.from('Kode alat,Nama alat,Kategori,Deskripsi,No. Inventaris,Kondisi,Kelengkapan\nRDR-07,Radar Kit,Board praktik,Kit radar,,Baik,Antena | 2\n');
  const [asset]=s.importAssets(staff,parseAssetSheet(csv));
  assert.equal(asset.code,'RDR-07');assert.equal(asset.components[0].quantity,2);
  assert.equal(parseAssetSheet(importTemplate()).length,2);
  const loan=s.createLoan(student,{asset_id:asset.id,purpose:'Praktikum',lecturer:'Dosen',start_date:'2026-12-08',due_date:'2026-12-09'});
  db.prepare("UPDATE loan_events SET created_at=? WHERE loan_id=?").run('2026-12-08T03:00:00.000Z',loan.id);
  const {buffer}=await exportLogbook(db,'2026-12-08');
  const sheet=XLSX.read(buffer).Sheets.Selasa;
  const table=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
  const row=table.find(r=>r[13]===loan.id);
  assert.equal(row[5],'RDR-07');assert.notEqual(row[5],asset.id);
});
