# LabPass v2 — Registrasi mahasiswa

Fitur registrasi ditambahkan di atas kontrak v2 dan sudah digabung dengan revisi final (rantai hash bukti dan catatan pemeriksaan alat) di branch `final`. Migrasi database berjalan otomatis; backup seluruh folder data sebelum memakai versi baru dan jangan reset data hanya untuk upgrade.

## 1. Uji lokal tanpa email

1. Ekstrak ZIP ke folder baru. Buka folder di VS Code. Gunakan Node.js 22.18 atau lebih baru.
2. Jalankan `Mulai-Demo-Registrasi.cmd` (otomatis memasang dependency jika diperlukan). Atau di PowerShell:
   ```powershell
   npm ci
   $env:LABPASS_OTP_MODE = 'demo'
   $env:LABPASS_DATA_DIR = "$PWD/data/registration-demo"
   npm start
   ```
3. Buka http://127.0.0.1:8787, klik **Daftar akun mahasiswa**. Gunakan nama dummy, NIM 18123456, password unik 8–10 karakter, dan foto dummy jika diinginkan. Password yang diawali `password`, `qwerty`, atau `1234567890`, atau berisi satu karakter berulang, ditolak.
4. OTP demo dicetak di terminal server. Masukkan kode tersebut, kemudian login dengan NIM dan password baru.
5. Pilih alat dan buat pengajuan. Periksa status kontrak. Akun `staff-zaenal` / `demo123` tetap dapat dipakai pada mode pengujian untuk persetujuan. Setelah mahasiswa mengonfirmasi penerimaan, buka **Verifikasi** pada bukti terbaru: bagian **Rantai hash alat** harus **Cocok**.
6. Restart server menggunakan konfigurasi yang sama dan pastikan wallet mahasiswa tidak berubah.

Mode demo **bukan verifikasi email nyata** dan hanya untuk data dummy. Gunakan folder data yang terpisah (script demo sudah melakukannya). Jangan gunakan database demo untuk deployment nyata.

## 2. Aktifkan pengiriman email sungguhan

Implementasi menyediakan adapter Brevo transactional email API (HTTPS), tidak memerlukan password email ITB mahasiswa. Buat akun layanan pengirim, verifikasi sender/domain milik pengelola, dan buat API key. Dari PowerShell baru di folder project:

```powershell
npm ci
Remove-Item Env:LABPASS_OTP_MODE -ErrorAction SilentlyContinue
Remove-Item Env:LABPASS_DATA_DIR -ErrorAction SilentlyContinue
$env:BREVO_API_KEY = 'ISI_API_KEY_DARI_BREVO'
$env:LABPASS_EMAIL_FROM = 'EMAIL_SENDER_YANG_SUDAH_DIVERIFIKASI'
npm start
```

Jangan masukkan key asli ke source code, Git, screenshot, atau chat. Jalankan dengan konfigurasi sender yang valid. Tanpa konfigurasi, pengiriman OTP gagal (HTTP 503), bukan sukses dummy. Email mahasiswa selalu dibentuk backend dari NIM dan dikirim ke `NIM@mahasiswa.itb.ac.id`. Uji pengiriman nyata dengan email milik sendiri dan izin yang diperlukan; periksa spam jika belum diterima. API email eksternal belum diuji di lingkungan ini.

## 3. Ketentuan sistem

- Nama lengkap diisi sendiri; OTP membuktikan akses ke mailbox yang sesuai NIM, bukan kebenaran nama atau status mahasiswa aktif.
- Password mahasiswa 8–10 karakter; staf 6–8 karakter (awalan `staff`), hash scrypt dengan salt; pemeriksaan pola umum sederhana (belum memakai database password bocor).
- OTP acak 6 digit, HMAC di database, berlaku 5 menit, maksimal 5 kesalahan per kode, resend 60 detik, rate limit per IP dan NIM. Registrasi sementara kadaluarsa setelah 24 jam dan dibersihkan saat register berikutnya.
- NIM dan email unik pada akun aktif. Foto profil JPG/PNG maksimal 2 MB, opsional, disimpan di SQLite dan ditampilkan pada header akun sendiri. Foto tidak digunakan sebagai verifikasi dan tidak ditulis on-chain.
- Role mahasiswa atau staf; staf memerlukan email yang diizinkan admin dan OTP login tambahan. Tidak ada verifikasi fisik KTM. Setelah OTP valid, backend menyiapkan wallet custodial, memberi saldo uji Ganache dan role Student pada kontrak v2, lalu menyimpan akun. Jika blockchain gagal, akun belum aktif; ulangi verifikasi atau minta OTP baru.
- Akun baru memiliki wallet deterministik berdasarkan seed privat backend dan ID akun, mapping lama dipertahankan. Jangan bagikan seed atau folder data. Ganache tetap jaringan uji lokal.
- Login memakai NIM atau ID akun dummy. Password akun dummy lama tetap kompatibel.

## 4. Pengujian

`npm run check` dan `npm test` (33 tes; modul registrasi ada di `test/registration.test.js`: domain email dari NIM, cooldown resend, OTP salah, kedaluwarsa, aktivasi, role student, hash password, replay, NIM ganda).

Uji API lokal dengan OTP demo dan folder data sementara (4 Desember 2026, branch `final`):

- registrasi NIM 18123456 → email `18123456@mahasiswa.itb.ac.id`, OTP tercetak di log;
- OTP salah ditolak, OTP benar mengaktifkan akun, registrasi ulang NIM yang sama ditolak (409);
- login dengan NIM sebagai student, akun memiliki wallet;
- pengajuan → `staff-zaenal` approve dan handover → mahasiswa konfirmasi; semua kejadian tercatat on-chain dan konfirmasi dikirim dari wallet mahasiswa baru;
- verifikasi bukti: database, arsip, chain, dan rantai hash `previousDigest` cocok;
- uji penolakan `NotBorrower` menghasilkan transaksi status 0;
- setelah restart, akun yang sama login dengan wallet yang sama dan transaksi berikutnya tercatat dari wallet itu.

Di browser, form registrasi tampil dan email terisi otomatis dari NIM. Alur registrasi lengkap lewat browser, foto profil, kirim ulang OTP lewat UI, dan pengiriman Brevo nyata belum diuji.

## 5. Batasan sebelum produksi

Secara default server bind ke 127.0.0.1 dan memakai HTTP lokal; akun dummy bawaan masih aktif. Jangan membuka mode demo ke publik lebih lama dari waktu demo. Untuk demo lewat HTTPS lihat bagian "Demo lewat HTTPS" di [README](README.md#demo-lewat-https); untuk layanan terbuka gunakan mode publik di [PANDUAN-HOSTING.md](PANDUAN-HOSTING.md). Sebelum penggunaan nyata perlu HTTPS, konfigurasi cookie Secure/origin, menonaktifkan akun dummy dan membuat akun staf aman, backup serta kontrol akses data dan secret, retensi foto/data, audit, reset password, pengujian browser/mobile, dan review keamanan. Tidak ada integrasi SSO atau verifikasi status akademik resmi. Jangan memakai data demo untuk produksi. Migrasi dari database lama belum diuji terhadap data asli pengguna.

Untuk registrasi staf dan pengujian notifikasi baru, ikuti [PANDUAN-REVISI.md](PANDUAN-REVISI.md).
