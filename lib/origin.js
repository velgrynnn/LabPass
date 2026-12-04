// Pemeriksaan header Origin untuk permintaan yang mengubah data (POST/PUT/DELETE/PATCH).
// Tujuannya mencegah situs lain mengirim permintaan atas nama sesi login pengguna (CSRF).

const WRITE_METHODS = ['POST', 'PUT', 'DELETE', 'PATCH'];

/**
 * Membaca LABPASS_ALLOWED_ORIGIN: satu origin HTTPS persis, misalnya https://labpass.contoh.id.
 * Mengembalikan origin yang sudah dinormalkan, null jika kosong, atau melempar error jika tidak aman.
 */
export function parseAllowedOrigin(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const text = String(value).trim();
  const invalid = () => new Error(`LABPASS_ALLOWED_ORIGIN tidak valid: "${text}". Isi dengan satu origin HTTPS persis, misalnya https://labpass.contoh.id (tanpa path, tanpa wildcard).`);
  if (/[\s,*]/.test(text)) throw invalid();
  let url;
  try {
    url = new URL(text);
  } catch {
    throw invalid();
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || /[?#]/.test(text)) throw invalid();
  // Bentuk yang dikirim browser: huruf kecil dan tanpa :443, misalnya https://labpass.contoh.id
  return url.origin;
}

/**
 * Menentukan apakah permintaan boleh diproses.
 * - Mode publik: Origin wajib sama persis dengan LABPASS_PUBLIC_ORIGIN (perilaku asli).
 * - Mode non-publik: tanpa Origin boleh (curl/skrip lokal); Origin http://<host> boleh;
 *   Origin yang sama persis dengan LABPASS_ALLOWED_ORIGIN boleh; selain itu ditolak.
 */
export function originAllowed({ method, origin, host, publicMode, publicOrigin, allowedOrigin = null }) {
  if (!WRITE_METHODS.includes(method)) return true;
  if (publicMode) return origin === publicOrigin;
  if (!origin) return true;
  if (origin === `http://${host}`) return true;
  return allowedOrigin !== null && origin === allowedOrigin;
}
