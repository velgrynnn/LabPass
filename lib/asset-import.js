import * as XLSX from 'xlsx';
import { AppError } from './service.js';

// Impor inventaris massal dari Excel/CSV untuk akun staf.
export const IMPORT_HEADERS = ['Kode alat', 'Nama alat', 'Kategori', 'Deskripsi', 'No. Inventaris', 'Kondisi', 'Kelengkapan'];
export const MAX_IMPORT_ROWS = 500;

const KEYS = {
  'kode alat': 'code', 'kode': 'code', 'kode stiker': 'code',
  'nama alat': 'name', 'nama': 'name',
  'kategori': 'category',
  'deskripsi': 'description',
  'no. inventaris': 'inventory_number', 'no inventaris': 'inventory_number', 'nomor inventaris': 'inventory_number',
  'kondisi': 'condition', 'kondisi awal': 'condition',
  'kelengkapan': 'components'
};

const CONDITIONS = ['Baik', 'Lecet', 'Rusak', 'Perlu pemeriksaan'];
const clean = value => String(value ?? '').trim();

// "Adaptor | 1; Kabel USB | 2" atau satu item per baris. Jumlah kosong berarti 1.
export function parseComponents(value) {
  return clean(value).split(/[;\n]/).map(clean).filter(Boolean).map(item => {
    const [name, quantity] = item.split('|').map(clean);
    return { name, quantity: quantity === undefined || quantity === '' ? 1 : Number(quantity) };
  });
}

export function parseAssetSheet(buffer) {
  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', raw: true, cellDates: false });
  } catch {
    throw new AppError('File tidak terbaca. Gunakan .xlsx, .xls, atau .csv.');
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new AppError('File tidak berisi sheet.');
  // raw:false memakai teks yang tampil di Excel, sehingga nomor seperti 0012 tidak kehilangan nol di depan.
  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: true });
  const headerIndex = table.findIndex(row => row.some(cell => KEYS[clean(cell).toLowerCase()] === 'name'));
  if (headerIndex < 0) throw new AppError(`Baris judul kolom tidak ditemukan. Gunakan template: ${IMPORT_HEADERS.join(', ')}.`);
  const columns = table[headerIndex].map(cell => KEYS[clean(cell).toLowerCase()] || null);
  const rows = [];
  table.slice(headerIndex + 1).forEach((cells, offset) => {
    if (!cells.some(cell => clean(cell))) return;
    const item = { row: headerIndex + offset + 2 };
    columns.forEach((key, index) => { if (key) item[key] = clean(cells[index]); });
    item.components = parseComponents(item.components);
    const condition = CONDITIONS.find(c => c.toLowerCase() === (item.condition || '').toLowerCase());
    item.condition = item.condition ? condition || item.condition : 'Baik';
    if (!item.description) item.description = item.name || '';
    // Kode stiker boleh dikosongkan bila sama dengan nomor inventaris.
    if (!item.code && item.inventory_number) item.code = item.inventory_number;
    rows.push(item);
  });
  if (!rows.length) throw new AppError('File tidak berisi data alat.');
  if (rows.length > MAX_IMPORT_ROWS) throw new AppError(`Maksimal ${MAX_IMPORT_ROWS} alat per impor.`);
  return rows;
}

export function importTemplate() {
  const sheet = XLSX.utils.aoa_to_sheet([
    IMPORT_HEADERS,
    ['DSP01', 'DSP Starter Kit', 'Board praktik', 'Board DSP untuk praktikum', 'INV/STEI/2024/0012', 'Baik', 'Adaptor | 1; Kabel USB | 2'],
    ['', 'Osiloskop Digital', 'Alat ukur', 'Osiloskop 2 kanal', 'INV/STEI/2023/0031', 'Baik', 'Probe | 2']
  ]);
  sheet['!cols'] = [14, 26, 18, 36, 22, 16, 36].map(wch => ({ wch }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Inventaris');
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });
}
