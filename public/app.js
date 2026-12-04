// ===== Elemen utama dan state aplikasi =====

const app = document.getElementById('app'), modal = document.getElementById('modal');
const state = { user: null, assets: [], loans: [], health: null, view: 'assets', query: '', filter: 'ALL', detail: null };
let uploadingPhoto = false;

// ===== Label teks UI (status, kejadian, kontrak) =====

const labels = {
  AVAILABLE: 'Tersedia',
  RESERVED: 'Dipesan',
  BORROWED: 'Dipinjam',
  INSPECTION: 'Perlu pemeriksaan',
  REQUESTED: 'Diajukan',
  APPROVED: 'Disetujui',
  HANDOVER_PENDING: 'Konfirmasi pengambilan',
  RETURN_REQUESTED: 'Menunggu pemeriksaan',
  RETURN_PENDING: 'Konfirmasi pengembalian',
  CLOSED: 'Selesai',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
  PENDING: 'Menunggu chain',
  RECORDED: 'Tercatat on-chain',
  FAILED: 'Gagal dicatat'
};

const eventLabels = {
  REQUESTED: 'Pengajuan dibuat',
  approve: 'Pengajuan disetujui',
  reject: 'Pengajuan ditolak',
  cancel: 'Pengajuan dibatalkan',
  handover: 'Petugas menyiapkan serah terima',
  'confirm-pickup': 'Peminjam menerima alat',
  'request-return': 'Pengembalian diajukan',
  'inspect-return': 'Petugas memeriksa pengembalian',
  'confirm-return': 'Pengembalian dikonfirmasi',
  attachment: 'Foto ditambahkan'
};

const chainStatusLabels = {
  None: 'Belum ada',
  Requested: 'Diajukan',
  Approved: 'Disetujui',
  HandoverPending: 'Konfirmasi pengambilan',
  Borrowed: 'Dipinjam',
  ReturnRequested: 'Menunggu pemeriksaan',
  ReturnPending: 'Konfirmasi pengembalian',
  Closed: 'Selesai',
  Rejected: 'Ditolak',
  Cancelled: 'Dibatalkan'
};

const methodLabels = {
  requestLoan: 'requestLoan()',
  approve: 'approve()',
  reject: 'reject()',
  cancel: 'cancel()',
  handover: 'handover()',
  confirmPickup: 'confirmPickup()',
  requestReturn: 'requestReturn()',
  inspectReturn: 'inspectReturn()',
  confirmReturn: 'confirmReturn()',
  recordEvidence: 'recordEvidence()',
  releaseAsset: 'releaseAsset()'
};

// ===== Helper format, panggilan API, toast =====

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = v => v ? `${v.slice(0, 13)}…${v.slice(-7)}` : 'Belum ada';
const date = v => v ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(v)) : '—';
const badge = s => `<span class="badge ${['AVAILABLE', 'RECORDED', 'CLOSED'].includes(s) ? 'good' : ['FAILED', 'REJECTED', 'INSPECTION'].includes(s) ? 'warn' : ''}">${esc(labels[s] || s)}</span>`;

async function api(url, options = {}) {
  const r = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers }, ...(options.body ? { body: JSON.stringify(options.body) } : {}) });
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401 && state.user) {
      state.user = null;
      renderLogin();
    }
    throw new Error(data.error || 'Permintaan gagal.');
  }
  return data;
}

function toast(msg, error = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `show ${error ? 'error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.className = '', 5000);
}

function busy(button, on) {
  if (button) {
    button.disabled = on;
    button.classList.toggle('busy', on);
  }
}

async function refresh() {
  const [a, l, h] = await Promise.all([api('/api/assets'), api('/api/loans'), api('/api/health')]);
  state.assets = a.assets;
  state.loans = l.loans;
  state.health = h;
}

// ===== Login dan kerangka halaman =====

const logo = `<div class="logo-mark">L<span>◆</span></div><span class="brand">LabPass<small>LAB RADAR / PROTOTIPE</small></span>`;

async function renderLogin() {
  state.detail = null;
  const data = await api('/api/demo-accounts');
  const shortcuts = data.demoShortcuts ? `<details><summary>Akun cepat untuk demo lokal</summary>
  <div class="demo-accounts">${data.accounts.map(user => `<button class="demo-account" data-login="${esc(user.id)}">
   <span class="avatar">${esc(user.name[0])}</span><span><strong>${esc(user.name)}</strong>
   <small>${user.role === 'staff' ? 'Petugas lab' : 'Mahasiswa'} · ${esc(user.id)}</small></span></button>`).join('')}</div>
 </details>` : '';
  app.innerHTML = `<main class="login">
  <section class="login-story"><div class="logo">${logo}</div>
   <div class="eyebrow">RUANG BELAJAR, LEBIH TERTATA</div>
   <h1>Alat siap.<br>Riwayat <em>tercatat.</em></h1>
   <p>Peminjaman lab yang mudah dipantau, dengan bukti serah terima yang bisa diperiksa.</p>
   <div class="login-trail"><span>01 Pilih alat</span><span>02 Konfirmasi</span><span>03 Kembalikan</span></div>
  </section>
  <section class="login-form"><div class="eyebrow">SELAMAT DATANG</div><h2>Masuk ke LabPass</h2>
   <p class="muted">Mahasiswa masuk dengan NIM dan password LabPass.</p>
   <form id="login-form">
    <label>NIM / ID akun<input name="account_id" required autocomplete="username" placeholder="NIM atau ID petugas"></label>
    <label>Kata sandi<input name="password" type="password" required autocomplete="current-password"></label>
    <p class="loan-form-error" data-loan-error role="alert" hidden></p>
    <button type="submit" class="primary full">Masuk</button>
   </form>
   <button type="button" class="secondary full" data-register>Daftar akun mahasiswa</button>
   ${shortcuts}
  </section>
 </main>`;
}

// ===== Registrasi mahasiswa dan verifikasi OTP =====

let registrationId = null;

function renderRegister() {
  app.innerHTML = `<main class="login"><section class="login-story"><div class="logo">${logo}</div><h1>Daftar akun<br>mahasiswa.</h1><p>Gunakan NIM dan email mahasiswa ITB.</p></section><section class="login-form"><h2>Buat akun LabPass</h2><form id="register-form">
 <label>Nama lengkap<input name="name" required maxlength="150" autocomplete="name"></label>
 <label>NIM<input name="nim" id="register-nim" required pattern="[0-9]{8}" maxlength="8" inputmode="numeric"></label>
 <label>Email mahasiswa<input id="register-email" readonly placeholder="NIM@mahasiswa.itb.ac.id"></label>
 <label>Password<input name="password" type="password" minlength="15" maxlength="128" required autocomplete="new-password"></label>
 <p class="small muted">Minimal 15 karakter. Gunakan password berbeda dari akun ITB.</p>
 <label>Konfirmasi password<input name="confirm_password" type="password" required autocomplete="new-password"></label>
 <label>Foto profil (opsional)<input name="photo" type="file" accept="image/png,image/jpeg"></label>
 <p class="small muted">PNG/JPEG maksimal 2 MB, hanya untuk profil. Tidak digunakan untuk verifikasi identitas.</p>
 <p class="loan-form-error" data-loan-error role="alert" hidden></p><button type="submit" class="primary full">Daftar & kirim OTP</button></form><button class="secondary full" data-back-login>Kembali ke login</button></section></main>`;
}

function renderOtp(email) {
  app.innerHTML = `<main class="login"><section class="login-story"><div class="logo">${logo}</div><h1>Verifikasi email.</h1></section><section class="login-form"><h2>Masukkan OTP</h2><p>Kode dikirim ke ${esc(email)}. Berlaku 5 menit.</p><form id="otp-form"><label>Kode OTP<input name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><p class="loan-form-error" data-loan-error role="alert" hidden></p><button type="submit" class="primary full">Verifikasi & aktifkan</button></form><button class="secondary full" data-resend-otp>Kirim ulang OTP</button><button class="secondary full" data-back-login>Kembali ke login</button></section></main>`;
}

function readProfile(file) {
  if (!file?.size) return Promise.resolve(null);
  if (file.size > 2097152 || !['image/png', 'image/jpeg'].includes(file.type)) throw new Error('Foto harus PNG/JPEG maksimal 2 MB.');
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Foto gagal dibaca.'));
    r.readAsDataURL(file);
  });
}

// ===== Kerangka halaman setelah login =====

function shell() {
  const staff = state.user.role === 'staff', chain = state.health?.chain;
  app.innerHTML = `<div class="layout"><aside><div class="logo">${logo}</div><div class="workspace">WORKSPACE<span>Laboratorium Radar</span></div><nav aria-label="Navigasi utama"><button data-nav="assets" class="${state.view === 'assets' ? 'active' : ''}"><span>▦</span> Inventaris alat</button><button data-nav="loans" class="${state.view === 'loans' ? 'active' : ''}"><span>⇄</span> ${staff ? 'Kelola peminjaman' : 'Peminjaman saya'}<b>${state.loans.filter(l => !['CLOSED', 'REJECTED', 'CANCELLED'].includes(l.status)).length}</b></button><button data-nav="chain" class="${state.view === 'chain' ? 'active' : ''}"><span>◇</span> Bukti & jaringan</button></nav><div class="side-bottom"><div class="chain-dot ${chain?.status === 'CONNECTED' ? 'online' : ''}"></div><span>${chain?.status === 'CONNECTED' ? 'Ethereum lokal aktif' : 'Chain belum tersedia'}<small>Kontrak v${esc(chain?.version || '—')} · wallet per akun</small></span></div></aside><div class="main"><header><div class="breadcrumb">LabPass <span>/</span> ${state.view === 'assets' ? 'Inventaris' : state.view === 'loans' ? 'Peminjaman' : 'Verifikasi'}</div><div class="account"><span class="avatar">${state.user.profile_photo ? `<img class="profile-avatar" src="${esc(state.user.profile_photo)}" alt="Foto profil">` : esc(state.user.name[0])}</span><div><strong>${esc(state.user.name.replace(' (akun dummy)', '').replace(' (dummy)', ''))}</strong><small>${staff ? 'Petugas lab' : 'Mahasiswa'}</small></div><button class="icon-button" data-logout aria-label="Keluar">↪</button></div></header><main id="content"></main><footer>LabPass / Kelompok 4 <span>Sistem peminjaman laboratorium.</span></footer></div></div>`;
  renderContent();
}

function renderContent() {
  const el = document.getElementById('content');
  if (state.detail) return renderDetail(el);
  if (state.view === 'assets') renderAssets(el);
  else if (state.view === 'loans') renderLoans(el);
  else renderChain(el);
}

// ===== Halaman daftar: inventaris, peminjaman, bukti & jaringan =====

function renderAssets(el) {
  const counts = {
    all: state.assets.length,
    available: state.assets.filter(a => a.status === 'AVAILABLE').length,
    borrowed: state.assets.filter(a => ['BORROWED', 'RESERVED'].includes(a.status)).length,
    inspection: state.assets.filter(a => a.status === 'INSPECTION').length
  };
  const items = state.assets.filter(a => (state.filter === 'ALL' || a.status === state.filter) && `${a.id} ${a.name} ${a.category}`.toLowerCase().includes(state.query.toLowerCase()));
  el.innerHTML = `<div class="page-heading"><div><div class="eyebrow">INVENTARIS LAB</div><h1>Temukan alat untuk<br class="desktop"> ide berikutnya.</h1><p class="muted">Pilih unit, cek kelengkapan, dan ajukan peminjaman.</p></div><div class="hero-note"><span class="big-symbol">∿</span><span>Setiap unit punya<br><strong>riwayat sendiri.</strong></span><small>QR / ID internal LabPass</small></div></div><div class="stats"><div><span>Total unit</span><strong>${counts.all}<small>alat dummy</small></strong></div><div><span>Tersedia</span><strong>${counts.available}<small>siap diajukan</small></strong></div><div><span>Dipesan / dipinjam</span><strong>${counts.borrowed}<small>sedang digunakan</small></strong></div><div><span>Perlu pemeriksaan</span><strong>${counts.inspection}<small>belum tersedia</small></strong></div></div><div class="list-bar"><div class="tabs" role="group" aria-label="Filter ketersediaan">${[['ALL', 'Semua alat'], ['AVAILABLE', 'Tersedia'], ['BORROWED', 'Dipinjam'], ['INSPECTION', 'Pemeriksaan']].map(([id, label]) => `<button data-filter="${id}" class="${state.filter === id ? 'selected' : ''}">${label}</button>`).join('')}</div><label class="search"><span>⌕</span><input id="asset-search" placeholder="Cari nama atau ID alat" aria-label="Cari alat" value="${esc(state.query)}"></label></div><div class="asset-grid">${items.map(a => `<article class="asset-card"><div class="asset-visual ${a.category === 'Board praktikum' ? 'board' : a.category === 'Radio digital' ? 'radio' : ''}"><span class="equipment-symbol">${a.category === 'Board praktikum' ? '▧' : a.category === 'Radio digital' ? '◉' : '∿'}</span><span class="unit-id">${esc(a.id)}</span>${badge(a.status)}</div><div class="asset-body"><small>${esc(a.category)}</small><h3>${esc(a.name)}</h3><p>${esc(a.description)}</p><div class="asset-meta"><span>◌ ${esc(a.condition)}</span><span>${a.components.length} kelengkapan</span></div><button class="${state.user.role === 'student' && a.status === 'AVAILABLE' ? 'primary' : 'secondary'} full" data-asset="${esc(a.id)}">${state.user.role === 'student' && a.status === 'AVAILABLE' ? 'Lihat & ajukan' : 'Detail alat'} <span>↗</span></button></div></article>`).join('') || '<div class="empty">Tidak ada alat yang cocok dengan pencarian.</div>'}</div>`;
}

function renderLoans(el) {
  el.innerHTML = `<div class="page-heading compact"><div><div class="eyebrow">${state.user.role === 'staff' ? 'PENGELOLAAN' : 'AKTIVITAS SAYA'}</div><h1>${state.user.role === 'staff' ? 'Peminjaman lab' : 'Peminjaman saya'}</h1><p class="muted">Pengajuan, serah terima, dan pengembalian dalam satu riwayat.</p></div><button class="secondary" data-refresh>↻ Perbarui</button></div><div class="loan-list">${state.loans.map(l => `<button class="loan-row" data-loan="${esc(l.id)}"><span class="loan-icon">⇄</span><div class="loan-main"><strong>${esc(l.asset_name)}</strong><small>${esc(l.id)} · ${esc(l.borrower_name)}</small><span>${esc(l.purpose)}</span></div><div class="loan-date"><small>Rencana kembali</small>${date(l.due_date)}</div>${badge(l.status)}<span class="chevron">↗</span></button>`).join('') || '<div class="empty"><span class="big-symbol">⇄</span><h3>Belum ada peminjaman</h3><p>Mulai dengan memilih alat yang tersedia di inventaris.</p><button class="primary" data-nav="assets">Jelajahi alat</button></div>'}</div>`;
}

function renderChain(el) {
  const c = state.health.chain, staff = state.user.role === 'staff', connected = c.status === 'CONNECTED';
  const wallets = (c.wallets || []).map(w => `<tr><td>${esc((w.name || w.id).replace(' (akun dummy)', '').replace(' (dummy)', ''))}<small>${esc(w.id)}</small></td><td>${w.role === 'staff' ? 'Staff' : 'Student'}</td><td class="mono">${esc(short(w.address))}</td></tr>`).join('');
  const scenarios = state.health.scenarios || {};
  el.innerHTML = `<div class="page-heading compact"><div><div class="eyebrow">VERIFIKASI BUKTI</div><h1>Riwayat yang bisa diperiksa.</h1><p class="muted">Catatan aplikasi, status peminjaman, dan bukti di jaringan Ethereum lokal.</p></div></div>
 <div class="network-banner"><div><span class="eyebrow">${connected ? 'EVM LOKAL AKTIF' : 'JARINGAN BELUM TERHUBUNG'}</span><h2>${connected ? 'Ganache / Ethereum' : 'Bukti belum tercatat on-chain'}</h2><p>${connected ? 'Transaksi sungguhan di jaringan lokal. Bukan Sepolia atau mainnet.' : 'Tidak ada klaim sukses blockchain ketika jaringan gagal.'}</p></div><span class="network-icon">◇</span></div>
 <div class="info-grid"><section class="surface"><h3>Informasi jaringan</h3><dl>
  <dt>Chain ID</dt><dd>${c.chainId || '—'}</dd>
  <dt>Kontrak aktif</dt><dd class="mono wrap">${esc(c.address || 'Belum tersedia')} ${c.version ? `(v${c.version})` : ''}</dd>
  ${(c.legacy || []).map(l => `<dt>Kontrak lama</dt><dd class="mono wrap">${esc(l.address)} (v${l.version}, hanya dibaca untuk bukti lama)</dd>`).join('')}
  <dt>Admin kontrak</dt><dd class="mono wrap">${esc(c.admin || '—')}</dd>
  <dt>Algoritma bukti</dt><dd>SHA-256 atas JSON kanonik</dd>
  <dt>Belum tercatat</dt><dd>${state.health.pending} transaksi</dd></dl>
  ${staff ? '<button class="secondary" data-retry>↻ Coba catat ulang transaksi</button>' : ''}</section>
 <section class="surface"><h3>Batas kepercayaan</h3>
  <p>Setiap akun punya alamat wallet sendiri. Kontrak menolak panggilan dari peran atau peminjam yang salah, dan menolak urutan status yang tidak sah.</p>
  <p>Kunci semua wallet masih dipegang backend (custodial). Kontrak membuktikan wallet mana yang mengirim transaksi, tetapi belum membuktikan orangnya sendiri yang menekan tombol.</p>
  <p>Hash memeriksa kecocokan data, bukan kebenaran kondisi fisik alat. Database dan arsip asli tetap memerlukan backup.</p></section></div>
 ${wallets ? `<section class="surface"><h3>Wallet akun di chain lokal</h3><p class="small muted">Peran didaftarkan admin kontrak dengan setRole(). Alamat ini yang tercatat sebagai pengirim transaksi.</p><table class="wallet-table"><thead><tr><th>Akun</th><th>Peran on-chain</th><th>Alamat</th></tr></thead><tbody>${wallets}</tbody></table></section>` : ''}
 ${staff && connected && !state.health.publicMode ? `<section class="surface"><h3>Uji penolakan kontrak</h3><p class="small muted">Mengirim transaksi yang memang harus ditolak smart contract. Transaksi gagal tetap masuk blok (status 0) sehingga bisa ditunjukkan sebagai bukti. Database tidak berubah.</p>
  <div class="test-buttons"><button class="secondary" data-reject-test="outsider-record">${esc(scenarios['outsider-record'] || 'Wallet tanpa peran mencatat bukti')}</button><button class="secondary" data-reject-test="student-approve">${esc(scenarios['student-approve'] || 'Wallet mahasiswa menyetujui')}</button></div>
  <p class="small muted">Uji "petugas konfirmasi atas nama peminjam" tersedia di halaman detail peminjaman.</p></section>` : ''}
 <section class="surface"><h3>Cara mencoba verifikasi</h3><ol><li>Selesaikan konfirmasi serah terima atau pengembalian.</li><li>Buka detail transaksi dan pilih <strong>Verifikasi</strong> pada rekaman bukti.</li><li>Unduh JSON asli, lalu gunakan simulasi perubahan identitas atau unggah salinan JSON yang diedit.</li><li>Buka detail alat di inventaris dan pilih <strong>Riwayat on-chain alat</strong> untuk membaca event kontrak per unit.</li></ol></section>`;
}

// ===== Bagian detail peminjaman: checklist, foto, kejadian, status kontrak =====

const checks = r => r ? `<div class="check-summary"><strong>${esc(r.condition)}</strong><p>${esc(r.notes || 'Tidak ada catatan tambahan.')}</p>${r.components.map(c => `<span class="check-chip ${c.received !== c.quantity ? 'missing' : ''}">${esc(c.name)}: ${c.received}/${c.quantity}</span>`).join('')}</div>` : '';
const photoLabels = { CHECKOUT: 'Foto serah terima awal', RETURN: 'Foto pengembalian', LEGACY: 'Foto lama, tahap belum tercatat' };

function currentPhotoStage(status) {
  if (['REQUESTED', 'APPROVED'].includes(status)) return 'CHECKOUT';
  if (['BORROWED', 'RETURN_REQUESTED'].includes(status)) return 'RETURN';
  return null;
}

function photoGallery(attachments, stage) {
  const photos = attachments.filter(photo => (photo.stage || 'LEGACY') === stage);
  return photos.map(photo => `<a href="/api/attachments/${esc(photo.id)}" target="_blank" rel="noopener">
  <img src="/api/attachments/${esc(photo.id)}" alt="${esc(photo.filename)}">
  <small>${esc(photo.filename)}</small></a>`).join('') || '<p class="muted">Belum ada foto pada tahap ini.</p>';
}

function uploadControl(stage) {
  return `<label class="upload-button">+ Tambah foto
  <input type="file" data-photo-upload data-photo-stage="${stage}" accept="image/png,image/jpeg">
 </label>`;
}

function renderPhotos(detail) {
  const stage = currentPhotoStage(detail.loan.status);
  const galleries = ['CHECKOUT', 'RETURN'];
  if (detail.attachments.some(photo => (photo.stage || 'LEGACY') === 'LEGACY')) galleries.push('LEGACY');
  return `<section class="surface">
  <div class="section-heading"><h3>Foto bukti</h3>${stage ? uploadControl(stage) : ''}</div>
  <p class="small muted">${stage ? `Foto baru masuk ke ${photoLabels[stage].toLowerCase()}.` : 'Foto pemeriksaan tersimpan bersama bukti tahapnya.'}
   PNG/JPEG maksimal 3 MB. Unggah sebelum petugas menyimpan pemeriksaan. Foto opsional.</p>
  <div class="photo-groups">${galleries.map(group => `<div><h4>${photoLabels[group]}</h4>
   <div class="photos">${photoGallery(detail.attachments, group)}</div></div>`).join('')}</div>
 </section>`;
}

function renderEvent(event) {
  const receipt = event.tx_hash ? `<div class="receipt">
  <span>Transaksi lokal${event.chain_method ? ` · ${esc(methodLabels[event.chain_method] || event.chain_method)}` : ''}</span><code>${esc(event.tx_hash)}</code>
  <span>Blok ${esc(event.block_number ?? '—')} · Gas ${esc(event.gas_used ?? '—')}${event.chain_from ? ` · dari ${esc(short(event.chain_from))}` : ''}</span>
  <button class="text-button" data-copy-tx="${esc(event.tx_hash)}">Salin tx hash</button>
 </div>` : '';
  const error = event.chain_error ? `<p class="small warn-text">${esc(event.chain_error)}</p>` : '';
  let chain = '';
  if (event.evidence_id)
    chain = `<div class="proof-row">${badge(event.chain_status)}
   <code title="${esc(event.digest)}">${short(event.digest)}</code>
   <button class="text-button" data-verify="${esc(event.evidence_id)}">Verifikasi ↗</button>
   <a class="text-button" href="/api/evidence/${esc(event.evidence_id)}/download">JSON ↓</a>
  </div>${receipt}${error}`;
  else if (event.chain_status)
    chain = `<div class="proof-row">${badge(event.chain_status)}<span class="small muted">Perubahan status di smart contract</span></div>${receipt}${error}`;
  return `<article class="event"><span class="event-dot"></span><div>
  <div class="event-head"><h4>${esc(eventLabels[event.type] || event.type)}</h4>
   <time>${new Date(event.created_at).toLocaleString('id-ID')}</time></div>
  <p>${esc(event.note)}</p><small>${esc(event.actor_name)}</small>
  ${chain}
 </div></article>`;
}

function renderChainState(detail) {
  const c = detail.chainState || {}, staff = state.user.role === 'staff', loan = detail.loan;
  if (!c.onchain)
    return `<section class="surface"><h3>Status di smart contract</h3><p class="muted">${esc(c.note || 'Peminjaman ini dibuat sebelum kontrak v2. Bukti tetap dicatat on-chain, tetapi statusnya hanya ada di database.')}</p></section>`;
  if (!c.available)
    return `<section class="surface"><h3>Status di smart contract</h3><p class="warn-text">Jaringan lokal belum dapat dibaca.${c.error ? ` ${esc(c.error)}` : ''}</p></section>`;
  const tests = staff ? `<div class="test-buttons">
   <button class="secondary" data-reject-test="staff-confirm" data-reject-loan="${esc(loan.id)}">Uji: petugas konfirmasi atas nama peminjam</button>
   <button class="secondary" data-reject-test="student-approve" data-reject-loan="${esc(loan.id)}">Uji: wallet peminjam menyetujui sendiri</button>
  </div><p class="small muted">Transaksi uji harus ditolak kontrak. Status peminjaman tidak berubah.</p>` : '';
  return `<section class="surface"><h3>Status di smart contract</h3><dl>
  <dt>Status kontrak</dt><dd>${c.exists ? esc(chainStatusLabels[c.status] || c.status) : 'Belum tercatat'} ${c.exists ? `<span class="badge ${c.matchesDatabase ? 'good' : 'warn'}">${c.matchesDatabase ? 'Sama dengan database' : 'Berbeda / menunggu chain'}</span>` : ''}</dd>
  <dt>Wallet peminjam</dt><dd class="mono wrap">${esc(c.borrower || c.borrowerWallet || '—')}</dd>
  <dt>Wallet petugas</dt><dd class="mono wrap">${esc(c.staff || 'Belum ada')}</dd>
  <dt>ID di kontrak</dt><dd class="mono">${esc(loan.id)} (bytes32)</dd>
 </dl>${tests}</section>`;
}

// ===== Uji penolakan kontrak dan riwayat on-chain alat =====

function showRejection(r) {
  openModal(`<div class="eyebrow">UJI PENOLAKAN KONTRAK</div>
  <h2>Ditolak: ${esc(r.error)}</h2>
  <p class="muted">${esc(r.description)}</p>
  <div class="verify-line"><span>Hasil transaksi</span><strong class="${r.status === 0 ? 'good-text' : 'warn-text'}">${r.status === 0 ? 'Gagal sesuai harapan (status 0)' : 'Tidak sesuai harapan'}</strong></div>
  ${r.statusBefore ? `<div class="verify-line"><span>Status peminjaman di kontrak</span><strong>${esc(chainStatusLabels[r.statusBefore] || r.statusBefore)} → ${esc(chainStatusLabels[r.statusAfter] || r.statusAfter)}</strong></div>` : ''}
  <dl><dt>Fungsi dipanggil</dt><dd class="mono">${esc(methodLabels[r.method] || r.method)}</dd>
   <dt>Pengirim</dt><dd class="mono wrap">${esc(r.caller)} (${esc(r.callerId)})</dd>
   <dt>Custom error</dt><dd class="mono">${esc(r.error)}</dd>
   <dt>Tx hash</dt><dd class="mono wrap">${esc(r.txHash)}</dd>
   <dt>Blok / gas</dt><dd>${esc(r.blockNumber)} / ${esc(r.gasUsed)}</dd></dl>
  <button class="text-button" data-copy-tx="${esc(r.txHash)}">Salin tx hash</button>
  <p class="notice">Transaksi dikirim langsung ke kontrak tanpa melewati pengecekan backend. Penolakan berasal dari aturan smart contract.</p>`);
}

async function showAssetHistory(id) {
  const h = await api(`/api/assets/${encodeURIComponent(id)}/chain-history`);
  const row = item => {
    const what = item.kind === 'status' ? `${esc(chainStatusLabels[item.from] || item.from)} → <strong>${esc(chainStatusLabels[item.to] || item.to)}</strong>`
      : item.kind === 'evidence' ? `Bukti <code title="${esc(item.digest)}">${short(item.digest)}</code><small>sebelumnya ${item.previousDigest && !/^0x0+$/.test(item.previousDigest) ? short(item.previousDigest) : '— (bukti pertama)'}</small>`
        : `Petugas menandai alat selesai diperiksa<small>${item.appEvent ? `Catatan aplikasi ${esc(new Date(item.appEvent.createdAt).toLocaleString('id-ID'))} · aktor ${item.appEvent.actorMatches ? 'cocok' : 'tidak cocok'}` : 'Tidak ada catatan aplikasi yang cocok'}</small>`;
    return `<tr><td>${esc(item.blockNumber)}</td><td>${esc(item.loanId || '—')}</td><td>${what}</td><td>${esc((item.actorName || item.actorId || '—').replace(' (akun dummy)', '').replace(' (dummy)', ''))}</td><td><button class="text-button" data-copy-tx="${esc(item.txHash)}">${esc(short(item.txHash))}</button></td></tr>`;
  };
  openModal(`<div class="eyebrow">PASPOR ALAT · ${esc(h.assetId)}</div><h2>Riwayat on-chain alat</h2>
  <p class="small muted">Dibaca langsung dari event kontrak (LoanStatusChanged, EvidenceRecorded, AssetReleased) yang difilter berdasarkan ID alat. Peminjaman sebelum kontrak v2 tidak muncul di sini.</p>
  <dl><dt>Peminjaman aktif</dt><dd>${esc(h.state.activeLoan || 'Tidak ada')}</dd><dt>Perlu pemeriksaan</dt><dd>${h.state.needsInspection ? 'Ya' : 'Tidak'}</dd><dt>Bukti terakhir</dt><dd class="mono wrap">${/^0x0+$/.test(h.state.lastDigest) ? 'Belum ada' : esc(h.state.lastDigest)}</dd></dl>
  ${h.items.length ? `<div class="table-scroll"><table class="wallet-table"><thead><tr><th>Blok</th><th>Peminjaman</th><th>Kejadian</th><th>Aktor</th><th>Tx</th></tr></thead><tbody>${h.items.map(row).join('')}</tbody></table></div>` : '<p class="muted">Belum ada event kontrak untuk alat ini.</p>'}
  ${(h.appEvents || []).some(event => event.chain_status !== 'RECORDED') ? `<p class="notice">Ada catatan pemeriksaan alat di aplikasi yang belum tercatat di kontrak. Coba ulang dari Bukti & jaringan.</p>` : ''}
  ${assetEventsSection(h.appEvents)}`);
}

// ===== Halaman detail peminjaman =====

function renderDetail(el) {
  const detail = state.detail, loan = detail.loan;
  const staff = state.user.role === 'staff', mine = loan.borrower_id === state.user.id;
  const initial = loan.checkout_json ? JSON.parse(loan.checkout_json) : null;
  const returned = loan.return_json ? JSON.parse(loan.return_json) : null;
  let actions = '';
  if (staff && loan.status === 'REQUESTED')
    actions = '<button class="primary" data-action="approve">Setujui pengajuan</button><button class="danger" data-prompt="reject">Tolak</button>';
  if (staff && loan.status === 'APPROVED') actions = '<button class="primary" data-check="handover">Catat serah terima</button>';
  if (mine && loan.status === 'HANDOVER_PENDING')
    actions = '<button class="primary" data-confirm="confirm-pickup">Konfirmasi penerimaan alat</button>';
  if (mine && loan.status === 'BORROWED') actions = '<button class="primary" data-action="request-return">Ajukan pengembalian</button>';
  if (staff && loan.status === 'RETURN_REQUESTED') actions = '<button class="primary" data-check="inspect-return">Periksa pengembalian</button>';
  if (mine && loan.status === 'RETURN_PENDING')
    actions = '<button class="primary" data-confirm="confirm-return">Konfirmasi hasil pengembalian</button>';
  if (mine && ['REQUESTED', 'APPROVED', 'HANDOVER_PENDING'].includes(loan.status))
    actions += '<button class="secondary" data-confirm-cancel>Batalkan peminjaman</button>';
  el.innerHTML = `<div class="detail-toolbar">
  <button class="back" data-nav="loans">← Kembali ke peminjaman</button>
  <button class="secondary" data-refresh>↻ Perbarui status</button>
 </div>
 <div class="detail-title"><div><div class="eyebrow">${esc(loan.id)}</div>
  <h1>${esc(loan.asset_name)}</h1><p class="muted">${esc(loan.asset_id)} · ${esc(loan.borrower_name)}</p>
 </div>${badge(loan.status)}</div>
 <div class="action-bar">${actions || '<p>Tahap ini sudah tercatat. Gunakan Perbarui status setelah tindakan dari akun lain.</p>'}</div>
 <div class="info-grid"><section class="surface"><h3>Detail pengajuan</h3><dl>
  <dt>Tujuan</dt><dd>${esc(loan.purpose)}</dd><dt>Dosen terkait</dt><dd>${esc(loan.lecturer)}</dd>
  <dt>Mulai</dt><dd>${date(loan.start_date)}</dd><dt>Rencana kembali</dt><dd>${date(loan.due_date)}</dd>
  <dt>Kelengkapan standar</dt><dd>${detail.asset.components.map(component => `${esc(component.name)} (${component.quantity})`).join(', ')}</dd>
 </dl>${loan.rejection_note ? `<div class="notice">Alasan penolakan: ${esc(loan.rejection_note)}</div>` : ''}</section>
 <section class="surface"><h3>Rekaman kondisi</h3>
  ${initial ? `<h4>Serah terima awal</h4>${checks(initial)}` : '<p class="muted">Belum ada pemeriksaan serah terima.</p>'}
  ${returned ? `<h4>Pengembalian</h4>${checks(returned)}` : ''}
 </section></div>
 ${renderChainState(detail)}
 ${renderPhotos(detail)}
 <section class="surface"><h3>Riwayat & bukti pencatatan</h3>
  <div class="timeline">${detail.events.map(renderEvent).join('')}</div>
 </section>`;
}

// ===== Modal: detail alat, checklist pemeriksaan, tindakan =====

function openModal(html) {
  modal.innerHTML = `<button class="modal-close" data-close aria-label="Tutup">×</button>${html}`;
  modal.showModal();
}

function showAsset(id) {
  const asset = state.assets.find(item => item.id === id);
  const today = new Date().toISOString().slice(0, 10);
  let action = '<p class="notice">Alat ini belum dapat diajukan dari akun/status saat ini.</p>';
  if (state.user.role === 'student' && asset.status === 'AVAILABLE') {
    action = `<form id="loan-form">
   <input type="hidden" name="asset_id" value="${esc(asset.id)}">
   <label>Tujuan peminjaman<textarea name="purpose" required maxlength="600" placeholder="Contoh: pengujian rangkaian untuk tugas mata kuliah"></textarea></label>
   <label>Dosen terkait<input name="lecturer" required maxlength="150" placeholder="Nama dosen terkait"></label>
   <div class="form-row">
    <label>Tanggal mulai<input type="date" name="start_date" required value="${today}"></label>
    <label>Rencana kembali<input type="date" name="due_date" required value="${today}"></label>
   </div>
   <div class="notice">Satu pengajuan untuk satu unit. Persetujuan akan memesan alat sampai pengambilan atau pembatalan.</div>
   <p class="loan-form-error" data-loan-error role="alert" hidden></p>
   <button class="primary full">Kirim pengajuan</button>
  </form>`;
  } else if (state.user.role === 'staff' && asset.status === 'INSPECTION') {
    action = `<p class="notice">Tandai tersedia hanya setelah pemeriksaan nyata. Tindakan ini tidak mencakup proses perbaikan atau pengadaan.</p>
   <button class="primary" data-release="${esc(asset.id)}">Tandai sudah diperiksa & tersedia</button>`;
  }
  openModal(`<div class="eyebrow">${esc(asset.id)}</div><h2>${esc(asset.name)}</h2>${badge(asset.status)}
  <p class="muted">${esc(asset.description)}</p>
  <p><strong>Kelengkapan:</strong> ${asset.components.map(component => `${esc(component.name)} (${component.quantity})`).join(', ')}</p>
  <p class="small muted">Nomor inventaris: ${esc(asset.inventory_number || 'Belum ada; menggunakan ID internal LabPass')}</p>
  ${assetEventsSection(asset.events)}
  <p><button class="text-button" data-asset-history="${esc(asset.id)}">Riwayat on-chain alat ↗</button></p>
  ${action}`);
}

// Catatan aplikasi untuk kejadian tingkat alat (saat ini: petugas menandai alat selesai diperiksa).
function assetEventsSection(events) {
  if (!events?.length) return '';
  const name = value => esc((value || '—').replace(' (akun dummy)', '').replace(' (dummy)', ''));
  const rows = events.map(event => `<tr><td>${esc(new Date(event.created_at).toLocaleString('id-ID'))}</td><td>${esc(event.note)}${event.previous_condition ? `<small>Kondisi sebelumnya: ${esc(event.previous_condition)}</small>` : ''}</td><td>${name(event.actor_name)}</td><td>${event.tx_hash ? `<button class="text-button" data-copy-tx="${esc(event.tx_hash)}">${esc(short(event.tx_hash))}</button>` : esc(labels[event.chain_status] || 'Belum ada')}</td></tr>`).join('');
  return `<h3 class="chain-link-title">Riwayat pemeriksaan alat</h3><div class="table-scroll"><table class="wallet-table"><thead><tr><th>Waktu</th><th>Kejadian</th><th>Petugas</th><th>Tx releaseAsset</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function showChecklist(action) {
  const asset = state.detail.asset;
  const stage = action === 'handover' ? 'CHECKOUT' : 'RETURN';
  openModal(`<div class="eyebrow">PEMERIKSAAN PETUGAS</div>
  <h2>${action === 'handover' ? 'Serah terima awal' : 'Pemeriksaan kembali'}</h2>
  <p class="muted">${esc(asset.name)} · ${esc(asset.id)}</p>
  <form id="check-form" data-type="${action}">
   <label>Kondisi<select name="condition"><option>Baik</option><option>Lecet</option><option>Rusak</option><option>Perlu pemeriksaan</option></select></label>
   <fieldset><legend>Kelengkapan yang diserahkan / diterima</legend>
    ${asset.components.map(component => `<label class="check-row"><span>${esc(component.name)}</span>
     <input type="number" name="component:${component.id}" min="0" max="${component.quantity}" value="${component.quantity}" required aria-label="Jumlah ${esc(component.name)}"></label>`).join('')}
   </fieldset>
   <label>Catatan<textarea name="notes" maxlength="1200" placeholder="Hasil pengamatan visual/fungsi singkat"></textarea></label>
   <h4>${photoLabels[stage]}</h4>
   <p class="small muted">Opsional. Tambahkan foto sebelum menyimpan agar masuk bukti pemeriksaan ini.</p>
   ${uploadControl(stage)}
   <div class="photos" data-check-photos>${photoGallery(state.detail.attachments, stage)}</div>
   <p class="loan-form-error" data-loan-error role="alert" hidden></p>
   <button type="submit" class="primary full">Simpan hasil pemeriksaan</button>
  </form>`);
}

function formError(form, message) {
  const feedback = form?.querySelector('[data-loan-error]');
  if (feedback && modal.open) {
    feedback.textContent = message;
    feedback.hidden = false;
    feedback.scrollIntoView({ block: 'nearest' });
  } else toast(message, true);
}

async function doAction(action, body = {}, button) {
  if (uploadingPhoto) {
    formError(button?.closest('form'), 'Tunggu sampai unggah foto selesai sebelum menyimpan.');
    return;
  }
  busy(button, true);
  try {
    await api(`/api/loans/${state.detail.loan.id}/actions/${action}`, { method: 'POST', body });
    state.detail = await api(`/api/loans/${state.detail.loan.id}`);
    await refresh();
    modal.close();
    shell();
    toast('Tindakan tersimpan. Periksa status bukti pada riwayat.');
  } catch (error) {
    formError(button?.closest('form'), error.message);
  } finally {
    busy(button, false);
  }
}

// ===== Verifikasi bukti =====

// Rantai hash: previousDigest di JSON bukti dibandingkan dengan database dan event EvidenceRecorded.
function chainLinkSection(link) {
  if (!link) return '';
  const head = '<h3 class="chain-link-title">Rantai hash alat</h3>';
  if (!link.applicable) return `${head}<p class="small muted">${esc(link.note)}</p>`;
  const status = (ok, label) => `<strong class="${ok === null ? '' : ok ? 'good-text' : 'warn-text'}">${ok === null ? label : ok ? 'Cocok' : 'Tidak cocok'}</strong>`;
  const prev = link.previousDigest ? `<code title="${esc(link.previousDigest)}">${short(link.previousDigest)}</code>` : '— (bukti pertama untuk alat ini)';
  return `${head}<div class="verify-line"><span>previousDigest di bukti</span><strong>${prev}</strong></div>
 <div class="verify-line"><span>Bukti sebelumnya di database</span>${status(link.previousMatchesDb)}</div>
 ${link.previousRecordIntact !== null ? `<div class="verify-line"><span>Isi bukti sebelumnya utuh</span>${status(link.previousRecordIntact)}</div>` : ''}
 <div class="verify-line"><span>previousDigest di event kontrak</span>${status(link.previousMatchesChain, 'Tidak diperiksa')}</div>
 ${link.note ? `<p class="small muted">${esc(link.note)}</p>` : ''}`;
}

async function showVerify(id, candidate = null) {
  const v = await api(`/api/evidence/${id}/verify`, { method: 'POST', body: candidate === null ? {} : { candidate } });
  state.proofId = id;
  const line = (name, ok, unavailable = false) => `<div class="verify-line"><span>${name}</span><strong class="${ok ? 'good-text' : 'warn-text'}">${unavailable ? 'Belum tersedia' : ok ? 'Cocok' : 'Tidak cocok'}</strong></div>`;
  openModal(`<div class="eyebrow">VERIFIKASI BUKTI</div><h2>${v.chainMatches && v.dbMatches && v.archiveMatches && v.chainLink?.previousMatchesDb !== false && v.chainLink?.previousMatchesChain !== false && v.chainLink?.previousRecordIntact !== false ? 'Bukti cocok dengan chain' : 'Periksa hasil verifikasi'}</h2><p class="small muted wrap">${esc(id)}</p>${line('Rekaman database', v.dbMatches)}${line('Arsip bukti asli', v.archiveMatches, !v.archiveAvailable)}${line('Komitmen blockchain', v.chainMatches, v.chainStatus !== 'RECORDED')}${line('Identitas database saat ini', v.liveIdentityMatches)}${v.files.map(f => line(`Foto: ${esc(f.filename)}`, f.matches, !f.available)).join('')}${v.candidateMatches !== null ? line('JSON kandidat yang diperiksa', v.candidateMatches) : ''}${chainLinkSection(v.chainLink)}<dl><dt>SHA-256 tersimpan</dt><dd class="mono wrap">${esc(v.expectedHash)}</dd><dt>Transaksi lokal</dt><dd class="mono wrap">${esc(v.txHash || 'Belum ada')}</dd><dt>Block / gas</dt><dd>${v.blockNumber ?? '—'} / ${v.gasUsed ?? '—'}</dd></dl><div class="verify-actions"><button class="secondary" data-tamper="${id}">Simulasikan NIM berubah</button><label class="upload-button">Uji JSON kandidat<input id="candidate-upload" type="file" accept="application/json,.json"></label></div><p class="small muted">Simulasi hanya mengubah salinan di browser. Tidak mengubah database, arsip, atau blockchain.</p><p class="notice">Kecocokan hash membuktikan kesamaan dengan bukti yang dicatat. Backend tetap dipercaya untuk identitas dan konfirmasi aplikasi.</p>`);
  if (v.candidateMatches === false || !v.liveIdentityMatches || v.files.some(f => !f.matches))
    modal.querySelector('h2').textContent = 'Ada data yang tidak cocok';
}

// ===== Event handler: input, klik, submit, unggah foto =====

app.addEventListener('input', e => {
  if (e.target.id === 'register-nim') document.getElementById('register-email').value = e.target.value ? `${e.target.value}@mahasiswa.itb.ac.id` : '';
  if (e.target.id === 'asset-search') {
    state.query = e.target.value;
    const start = e.target.selectionStart;
    renderAssets(document.getElementById('content'));
    const input = document.getElementById('asset-search');
    input.focus();
    input.setSelectionRange(start, start);
  }
});

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  try {
    if (b.hasAttribute('data-register')) return renderRegister();
    if (b.hasAttribute('data-back-login')) return renderLogin();
    if (b.hasAttribute('data-resend-otp')) {
      busy(b, true);
      try {
        await api('/api/auth/resend-otp', { method: 'POST', body: { registration_id: registrationId } });
        toast('Kode baru dikirim.');
      } finally {
        busy(b, false);
      }
      return;
    }
    if (b.hasAttribute('data-close')) return modal.close();
    if (b.hasAttribute('data-confirm-cancel')) {
      openModal('<h2>Batalkan peminjaman?</h2><p>Pilih ini bila alat belum kamu terima. Unit yang sudah dipesan akan kembali tersedia. Riwayat pemeriksaan awal tetap tersimpan.</p><button class="danger" data-action="cancel">Ya, batalkan peminjaman</button>');
      return;
    }
    if (b.dataset.copyTx) {
      try {
        await navigator.clipboard.writeText(b.dataset.copyTx);
        toast('Tx hash tersalin.');
      } catch {
        openModal(`<h2>Salin tx hash</h2><label>Transaksi lokal<textarea readonly>${esc(b.dataset.copyTx)}</textarea></label><p class="small muted">Pilih dan salin teks transaksi di atas.</p>`);
      }
      return;
    }
    if (b.dataset.login) {
      busy(b, true);
      const r = await api('/api/login', { method: 'POST', body: { id: b.dataset.login, password: 'demo123' } });
      state.user = r.user;
      await refresh();
      shell();
    } else if (b.hasAttribute('data-logout')) {
      await api('/api/logout', { method: 'POST', body: {} });
      state.user = null;
      modal.close();
      await renderLogin();
    } else if (b.dataset.nav) {
      state.view = b.dataset.nav;
      state.detail = null;
      state.query = '';
      state.filter = 'ALL';
      await refresh();
      shell();
    } else if (b.dataset.filter) {
      state.filter = b.dataset.filter;
      renderContent();
    } else if (b.dataset.asset) showAsset(b.dataset.asset);
    else if (b.dataset.loan) {
      state.detail = await api(`/api/loans/${b.dataset.loan}`);
      renderContent();
      window.scrollTo(0, 0);
    } else if (b.dataset.action) await doAction(b.dataset.action, {}, b);
    else if (b.dataset.check) showChecklist(b.dataset.check);
    else if (b.dataset.confirm) {
      const returning = b.dataset.confirm === 'confirm-return';
      openModal(`<h2>${returning ? 'Konfirmasi pengembalian' : 'Konfirmasi penerimaan'}</h2><p>Periksa rekaman kondisi dan kelengkapan berikut sebelum menyetujui.</p>${checks(JSON.parse(returning ? state.detail.loan.return_json : state.detail.loan.checkout_json))}<p class="notice">Persetujuan memakai akun aplikasi. Jika tidak sesuai, hubungi petugas sebelum mengonfirmasi.</p><button class="primary full" data-action="${b.dataset.confirm}">Saya menyetujui rekaman ini</button>`);
    } else if (b.dataset.prompt === 'reject')
      openModal('<h2>Tolak pengajuan</h2><form id="reject-form"><label>Alasan<textarea name="notes" required maxlength="600"></textarea></label><button class="danger">Simpan penolakan</button></form>');
    else if (b.dataset.verify) await showVerify(b.dataset.verify);
    else if (b.dataset.tamper) {
      const p = await api(`/api/evidence/${b.dataset.tamper}/download`);
      p.borrower.nim = 'DUMMY-DIUBAH';
      await showVerify(b.dataset.tamper, p);
    } else if (b.hasAttribute('data-refresh')) {
      busy(b, true);
      await refresh();
      if (state.detail) state.detail = await api(`/api/loans/${state.detail.loan.id}`);
      shell();
      toast('Status terbaru sudah dimuat.');
    } else if (b.hasAttribute('data-retry')) {
      busy(b, true);
      await api('/api/evidence/retry', { method: 'POST', body: {} });
      await refresh();
      shell();
      toast('Percobaan pencatatan selesai.');
    } else if (b.dataset.assetHistory) {
      busy(b, true);
      await showAssetHistory(b.dataset.assetHistory);
    } else if (b.dataset.rejectTest) {
      busy(b, true);
      const r = await api('/api/chain/rejection-test', { method: 'POST', body: { scenario: b.dataset.rejectTest, loanId: b.dataset.rejectLoan || null } });
      busy(b, false);
      showRejection(r);
    } else if (b.dataset.release) {
      await api(`/api/assets/${b.dataset.release}/release`, { method: 'POST', body: {} });
      modal.close();
      await refresh();
      shell();
      toast('Alat tersedia kembali.');
    }
  } catch (error) {
    toast(error.message, true);
    busy(b, false);
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button[type="submit"],button');
  const formId = f.getAttribute('id');
  const feedback = f.querySelector('[data-loan-error]');
  if (feedback) feedback.hidden = true;
  busy(b, true);
  try {
    const data = Object.fromEntries(new FormData(f));
    if (formId === 'login-form') {
      const r = await api('/api/login', { method: 'POST', body: { id: data.account_id, password: data.password } });
      state.user = r.user;
      await refresh();
      shell();
    } else if (formId === 'register-form') {
      if (data.password !== data.confirm_password) throw new Error('Konfirmasi password tidak cocok.');
      data.photo = await readProfile(data.photo);
      const r = await api('/api/auth/register', { method: 'POST', body: data });
      registrationId = r.registration_id;
      renderOtp(r.email);
    } else if (formId === 'otp-form') {
      await api('/api/auth/verify-email', { method: 'POST', body: { registration_id: registrationId, otp: data.otp } });
      registrationId = null;
      await renderLogin();
      toast('Akun aktif. Silakan masuk dengan NIM.');
    } else if (formId === 'loan-form') {
      const r = await api('/api/loans', { method: 'POST', body: { ...data, expected_borrower_id: state.user.id } });
      modal.close();
      await refresh();
      state.view = 'loans';
      state.detail = await api(`/api/loans/${r.loan.id}`);
      shell();
      toast('Pengajuan berhasil dibuat.');
    } else if (formId === 'check-form') {
      const components = state.detail.asset.components.map(c => ({ id: c.id, received: Number(data[`component:${c.id}`]) }));
      await doAction(f.dataset.type, { condition: data.condition, notes: data.notes, components }, b);
    } else if (formId === 'reject-form') await doAction('reject', data, b);
  } catch (error) {
    if (feedback && (modal.open || ['login-form', 'register-form', 'otp-form'].includes(formId))) {
      feedback.textContent = error.message;
      feedback.hidden = false;
      feedback.scrollIntoView({ block: 'nearest' });
    } else toast(error.message, true);
  } finally {
    busy(b, false);
  }
});

document.addEventListener('change', async (e) => {
  try {
    if (e.target.matches('[data-photo-upload]')) {
      const input = e.target, file = input.files[0];
      if (!file) return;
      if (uploadingPhoto) throw new Error('Tunggu unggahan sebelumnya selesai.');
      if (file.size > 3 * 1024 * 1024) throw new Error('Ukuran foto maksimal 3 MB.');
      const loanId = state.detail.loan.id;
      uploadingPhoto = true;
      input.disabled = true;
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = () => reject(new Error('Foto tidak dapat dibaca.'));
          reader.readAsDataURL(file);
        });
        await api(`/api/loans/${loanId}/attachments`, {
          method: 'POST', body: { filename: file.name, base64, stage: input.dataset.photoStage }
        });
        if (state.detail?.loan.id === loanId) {
          state.detail = await api(`/api/loans/${loanId}`);
          const gallery = modal.querySelector('[data-check-photos]');
          if (modal.open && gallery) {
            gallery.innerHTML = photoGallery(state.detail.attachments, input.dataset.photoStage);
          } else shell();
        }
        toast('Foto tersimpan. Simpan pemeriksaan untuk mencatat buktinya.');
      } finally {
        uploadingPhoto = false;
        input.disabled = false;
        input.value = '';
      }
    }
    if (e.target.id === 'candidate-upload') {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 1024 * 1024) throw new Error('JSON kandidat maksimal 1 MB.');
      await showVerify(state.proofId, JSON.parse(await file.text()));
    }
  } catch (error) {
    formError(e.target.closest('form'), error.message);
  }
});

// ===== Mulai aplikasi =====

async function boot() {
  try {
    try {
      const r = await api('/api/me');
      state.user = r.user;
    } catch (e) {
      if (!e.message.includes('Silakan masuk kembali')) throw e;
    }
    if (state.user) {
      await refresh();
      shell();
    } else await renderLogin();
  } catch (e) {
    app.innerHTML = `<main class="loading"><h2>LabPass belum dapat terhubung</h2><p>Pastikan server sudah dijalankan melalui <strong>Mulai-LabPass.cmd</strong> dan terminal tetap terbuka.</p><p>Buka <a href="http://127.0.0.1:8787">http://127.0.0.1:8787</a>, lalu muat ulang halaman.</p><p class="small muted">${esc(e.message)}</p></main>`;
  }
}

await boot();
