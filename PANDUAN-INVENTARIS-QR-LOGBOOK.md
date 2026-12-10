# LabPass — Revisi inventaris, QR, dan logbook

Revisi ini melanjutkan `LabPass-Revisi-Notifikasi.zip`. Fitur notifikasi email sekali per kejadian, pengingat push 12 jam, registrasi mahasiswa/staf, OTP staf, dan PWA tetap dipertahankan. Tidak ada perubahan smart contract atau kebutuhan deploy ulang kontrak.

## Instalasi lokal (macOS)

Ekstrak ZIP ke folder baru untuk pengujian; jangan menimpa `.env` atau `data/` lama. Gunakan Node.js 22 (minimum 22.13). Salin konfigurasi `.env` pribadi dari versi lama secara lokal jika dibutuhkan; jangan mengunggahnya. ZIP tidak menyertakan kunci rahasia atau data produksi.

```bash
nvm use 22
npm install
npm run check
node --test test/inventory-log-qr.test.js test/notifications.test.js test/registration.test.js test/staff-login.test.js
```

`package-lock.json` sudah diperbarui dan memuat `web-push`, `jsqr`, `qrcode`, dan `xlsx`, sehingga `npm ci` dan build Docker memakai versi yang sama. Jangan commit `.env`, `data/`, atau `node_modules/`.

```bash
LABPASS_OTP_MODE=demo LABPASS_DEMO_SHORTCUTS=1 bash Mulai-LabPass.sh
```

Buka http://127.0.0.1:8787. Gunakan database demo terpisah untuk pengujian. Jangan menggunakan mode demo pada database produksi. Akun simulasi disediakan untuk pengujian lokal (password demo sesuai README). Gunakan dua profil browser terpisah untuk mahasiswa dan staf. Pengaturan VAPID/Brevo/allowlist staf sama dengan PANDUAN-REVISI.md. Jika VAPID sudah tersedia, pertahankan pasangan kunci untuk origin yang sama.

## Inventaris dari akun staf

1. Login staf; buka Inventaris alat → Tambah alat. Isi kode stiker unik, nama, kategori, deskripsi, nomor inventaris jika ada, kondisi awal, dan daftar kelengkapan opsional (`Adaptor | 1`, satu baris per item).
2. Pada detail alat, pilih **Edit data / kode**. Pengeditan metadata diperbolehkan hanya saat alat tersedia atau dalam pemeriksaan dan tidak ada pengajuan/peminjaman yang belum selesai. Kelengkapan dibuat saat penambahan; revisi ini tidak menyediakan pengeditan kelengkapan alat lama, penghapusan, atau peminjaman oleh staf atas nama mahasiswa.
3. Pilih **Buat stiker QR → Unduh QR PNG**. Cetak QR, tulis kode yang tampil di bawah QR pada label fisik, dan pasang pada unit yang benar. Payload `LABPASS:DSP01` (contoh). Stiker yang telah ada dapat dipakai jika isinya kode polos persis `DSP01`. QR dari URL/nomor lain tidak dianggap cocok.
4. Ubah kode hanya setelah transaksi alat selesai; ganti stiker lama. Kode sebelumnya tetap dicadangkan untuk alat itu dan tidak dapat diberikan kepada unit lain (cek duplikat tanpa membedakan kapitalisasi; pencocokan hasil scan persis). ID internal tidak berubah, sehingga semua referensi SQLite dan blockchain lama tetap utuh. Penambahan/perubahan metadata dicatat di `asset_events` sebagai audit aplikasi, bukan transaksi blockchain baru.

## Impor alat massal dari Excel/CSV

1. Login staf, buka Inventaris alat, lalu klik **Impor dari Excel**. Klik **Unduh template Excel** untuk contoh format.
2. Satu baris berisi satu unit. Kolom: Kode alat, Nama alat, Kategori, Deskripsi, No. Inventaris, Kondisi, Kelengkapan. Baris judul boleh berada di bawah judul tabel; baris kosong dilewati. File `.xlsx`, `.xls`, atau `.csv`, maksimal 500 baris dan 3 MB.
3. **Kode alat** boleh dikosongkan; LabPass lalu memakai No. Inventaris sebagai kode stiker. Kode boleh berisi huruf, angka, titik, garis miring, garis bawah, dan tanda hubung (mis. `INV/STEI/2024/0012`). Deskripsi kosong diisi nama alat. Kondisi kosong berarti Baik.
4. Kelengkapan ditulis `Adaptor | 1; Kabel USB | 2` (jumlah kosong berarti 1).
5. Semua baris disimpan dalam satu transaksi SQLite. Jika ada satu baris salah (kode duplikat, kondisi tidak dikenal, kolom wajib kosong), tidak ada alat yang disimpan dan pesan menyebut nomor baris Excel yang perlu diperbaiki. Setiap unit yang berhasil dicatat di `asset_events` sebagai `create`, sama seperti tambah alat satu per satu.
6. Setelah impor, buat stiker QR dari detail tiap alat.

Kolom **Kode Alat** pada ekspor logbook Excel memakai kode stiker saat peminjaman (snapshot), bukan ID internal.

## Uji salah serah terima dan pengembalian

1. Tambahkan dua alat DSP dengan kode berbeda, misalnya DSP01 dan DSP02. Buat QR masing-masing. Mahasiswa mengajukan DSP01 dan staf menyetujui.
2. Staf membuka Catat serah terima. Pilih Buka kamera (izinkan akses) atau foto QR. Arahkan kamera ke DSP02: hasil merah, tombol Simpan tidak aktif. Backend juga menolak payload yang salah atau kosong, tanpa perubahan status/riwayat.
3. Scan DSP01: hasil hijau. Isi kondisi, kelengkapan, dan simpan. Mahasiswa memeriksa alat/rekaman dan konfirmasi pengambilan. Pada tahap pengembalian, staf wajib scan unit yang benar sebelum menyimpan pemeriksaan; mahasiswa mengonfirmasi pengembalian.
4. Pemindaian kamera bekerja pada HTTPS atau localhost; foto QR merupakan alternatif jika izin kamera ditolak. HP pada HTTP alamat IP lokal laptop biasanya tidak bisa menggunakan kamera web. Untuk uji lokal Mac, tampilkan QR di HP atau cetak; alternatif unggah PNG QR ke input foto. Untuk uji HP gunakan HTTPS Azure setelah deployment. Library jsQR disajikan dari node_modules lokal, tidak memakai CDN.

QR statis mencegah kesalahan pencocokan kode, bukan autentikasi perangkat keras. Foto, salinan, atau stiker tertukar dapat menghasilkan kode cocok. Backend memvalidasi teks hasil decode, tidak mengesahkan bahwa kamera fisik benar-benar digunakan. Gunakan stiker yang melekat kuat dan cocokkan label/nomor seri secara fisik. Tidak ada penyimpanan foto scan otomatis. Bukti lama yang sudah melewati pemeriksaan tanpa QR tetap dapat dilanjutkan dan ditandai tidak memiliki rekaman QR.

## Logbook digital (staf)

Buka **Logbook harian** dan pilih tanggal WIB. Baris mencakup peminjaman yang telah dikonfirmasi pengambilannya dan masih aktif pada bagian mana pun dari tanggal terpilih (termasuk bawaan hari sebelumnya). Pengajuan/pemeriksaan awal yang belum dikonfirmasi mahasiswa belum dihitung sebagai peminjaman. Laporan berisi nama peminjam, alat, kode snapshot, waktu konfirmasi pengambilan dan pengembalian, durasi aktual sampai akhir hari yang dipilih/waktu sekarang/pengembalian, durasi rencana (hari kalender inklusif), status terkini, dan bukti. Durasi menggunakan waktu konfirmasi aplikasi, bukan pengukuran waktu fisik yang independen. Klik ID peminjaman untuk detail. Klik nilai wallet/tx/hash untuk menyalin; pilih Verifikasi bukti untuk membandingkan SHA-256 arsip/database dan blockchain.

- Wallet: alamat penandatangan transaksi EVM (wallet kustodial yang dikelola LabPass). Bukan tanda tangan basah atau tanda tangan elektronik tersertifikasi yang dibuat langsung pengguna.
- Tx hash: ID transaksi blockchain; `RECORDED` berarti transaksi tercatat menurut mekanisme sebelumnya, sementara `PENDING`/`FAILED` tidak boleh dianggap sukses.
- Digest SHA-256: komitmen terhadap payload JSON bukti termasuk scan QR, ID internal, kode snapshot, nama alat, identitas, waktu dan checklist untuk bukti baru. Tidak menyimpan nama peminjam dalam bentuk plaintext di smart contract; logbook adalah tampilan database yang terhubung ke bukti individual, bukan satu transaksi/hash baru untuk seluruh laporan harian. Pengeditan kode inventaris tidak mengubah arsip bukti lama.
- Snapshot lama dimigrasikan dari data yang tersedia (kode awal adalah ID lama). Log lama yang tidak memiliki event konfirmasi atau QR tidak dibuat-buat. Riwayat waktu/status/log lama yang tidak tersedia tidak direkonstruksi. Wallet bukti legacy mungkin merupakan wallet admin atau tidak tersedia.

## Deploy Azure

1. Uji pada Mac; jalankan `npm install` dan commit lockfile baru bersama revisi. Jalankan `npm test` jika seluruh dependency dapat diinstal. Uji kamera HP, email, push, serta verifikasi EVM sebelum digunakan nyata.
2. Teman pemilik VM harus membuat backup **seluruh volume penyimpanan** (SQLite, blockchain/Ganache, wallet, arsip, upload) serta `.env`, dalam keadaan aplikasi dihentikan agar backup konsisten. Pertahankan volume dan project name Compose yang sama. Jangan menyalin database demo ke server.
3. Update source di folder deployment yang sama, pertahankan `.env` dan pasangan VAPID yang sudah digunakan server. Tidak ada environment variable baru khusus QR/logbook.
4. Jalankan `docker compose up -d --build` dan `docker compose logs --tail=100 labpass`. Migrasi SQLite otomatis saat startup. Jangan gunakan `docker compose down -v`, reset demo, atau membuat volume baru. Jika ada benturan kode lama berbeda hanya kapitalisasi, migrasi indeks unik dapat menolak startup; periksa dan selesaikan dengan backup sebelum mengubah data.
5. Pengguna HP membuka origin HTTPS Azure yang sama. Aktifkan notifikasi jika belum pernah berlangganan di origin production. Pada iPhone, gunakan PWA Home Screen yang didukung untuk Web Push. Uji scan kamera, QR salah, laporan tanggal WIB, serta kiriman notifikasi setelah tab ditutup.

## Hasil pengujian saat revisi dibuat

- 4 tes baru lulus: hak akses dan kode unik, QR wajib serta snapshot/bukti, logbook WIB, migrasi SQLite dan pengulangan startup.
- 4 tes notifikasi dan registrasi lama lulus. Tes menggunakan SQLite dan pengiriman simulasi; tidak menyatakan blockchain atau pengiriman aktual telah diuji.
- Pemeriksaan sintaks JavaScript lulus. Tes EVM lengkap, paket qrcode/jsQR yang sebenarnya, UI browser, kamera HP, Docker build, dan Azure belum diuji karena registry tidak dapat diakses dan server tidak tersedia. Lockfile perlu diperbarui di MacBook.
