import fs from 'node:fs';
import path from 'node:path';
import { openDatabase } from '../lib/database.js';
import { acquireStoreLock } from '../lib/store-lock.js';
const items=JSON.parse(fs.readFileSync(0,'utf8'));
if(!Array.isArray(items)||!items.length) throw new Error('Diperlukan array inventaris nyata.');
const dir=process.env.LABPASS_DATA_DIR||path.resolve('data');
fs.mkdirSync(dir,{recursive:true});
const release=acquireStoreLock(dir);
try { const db=openDatabase(path.join(dir,'labpass.sqlite'),{seedDemo:false}); try {db.exec('BEGIN IMMEDIATE');try {for(const a of items){if(!/^[A-Za-z0-9_-]{1,80}$/.test(a.id||'')||![a.name,a.category,a.description,a.condition].every(x=>typeof x==='string'&&x.trim())||!['AVAILABLE','INSPECTION'].includes(a.status)||!Array.isArray(a.components)||!a.components.every(c=>typeof c.name==='string'&&c.name.trim()&&Number.isSafeInteger(c.quantity)&&c.quantity>0)) throw new Error('Data inventaris tidak valid');db.prepare('INSERT INTO assets(id,name,category,description,inventory_number,condition,status) VALUES(?,?,?,?,?,?,?)').run(a.id,a.name,a.category,a.description,a.inventory_number||null,a.condition,a.status);a.components.forEach((c,i)=>db.prepare('INSERT INTO asset_components VALUES(?,?,?,?)').run(`${a.id}-C${i+1}`,a.id,c.name,c.quantity));}db.exec('COMMIT');console.log('Inventaris ditambahkan.');}catch(e){db.exec('ROLLBACK');throw e;}}finally{db.close();}}finally{release();}
