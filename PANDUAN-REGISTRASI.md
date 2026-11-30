# LabPass v2 — Registrasi mahasiswa

Paket ini berasal dari branch `origin/contract-v2` (commit 2499c4b) di ZIP yang diberikan, bukan working tree main v1. Tidak menyertakan database lama, node_modules, .git, file OCR, atau kredensial. Backup folder data dan source project lama sebelum memindahkan perubahan. Jangan reset data untuk melakukan upgrade.

## 1. Uji lokal tanpa email

1. Ekstrak ZIP ke folder baru. Buka folder di VS Code. Gunakan Node.js 22.18 atau lebih baru.
2. Jalankan `Mulai-Demo-Registrasi.cmd` (otomatis memasang dependency jika diperlukan). Atau di PowerShell:
   ```powershell
   npm ci
   $env:LABPASS_OTP_MODE = 'demo'
   $env:LABPASS_DATA_DIR = "$PWD/data/registration-demo"
   npm start
   ```
3. Buka http://127.0.0.1:8787, klik Daftar akun mahasiswa. Gunakan nama dummy, NIM 18123456, password unik minimal 15 karakter, dan foto dummy jika diinginkan.
4. OTP demo dicetak di terminal server. Masukkan kode tersebut, kemudian login dengan NIM dan password baru.
5. Pilih alat dan buat pengajuan. Periksa status kontrak. Akun `staff-zaenal` / `demo123` tetap dapat dipakai pada mode pengujian untuk persetujuan.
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

Jangan masukkan key asli ke source code, Git, screenshot, atau chat. Jalankan dengan konfigurasi sender yang valid. Tanpa konfigurasi, pengiriman OTP gagal (HTTP 503), bukan sukses dummy. Email selalu dibentuk backend dari NIM dan hanya dikirim ke `NIM@mahasiswa.itb.ac.id`. Uji pengiriman nyata dengan email milik sendiri dan izin yang diperlukan; periksa spam jika belum diterima. API email eksternal belum diuji di lingkungan ini.

## 3. Ketentuan sistem

- Nama lengkap diisi sendiri; OTP membuktikan akses ke mailbox yang sesuai NIM, bukan kebenaran nama atau status mahasiswa aktif.
- Password 15–128 karakter, hash scrypt dengan salt; pemeriksaan pola umum sederhana (belum memakai database password bocor).
- OTP acak 6 digit, HMAC di database, berlaku 5 menit, maksimal 5 kesalahan per kode, resend 60 detik, rate limit per IP dan NIM. Registrasi sementara kadaluarsa setelah 24 jam dan dibersihkan saat register berikutnya.
- NIM dan email unik pada akun aktif. Foto profil JPG/PNG maksimal 2 MB, opsional, disimpan di SQLite dan ditampilkan pada header akun sendiri. Foto tidak digunakan sebagai verifikasi dan tidak ditulis on-chain.
- Role selalu student; tidak ada verifikasi fisik KTM. Setelah OTP valid, backend menyiapkan wallet custodial, memberi saldo uji Ganache dan role Student pada kontrak v2, lalu menyimpan akun. Jika blockchain gagal, akun belum aktif; ulangi verifikasi atau minta OTP baru.
- Akun baru memiliki wallet deterministik berdasarkan seed privat backend dan ID akun, mapping lama dipertahankan. Jangan bagikan seed atau folder data. Ganache tetap jaringan uji lokal.
- Login memakai NIM atau ID akun dummy. Password akun dummy lama tetap kompatibel.

## 4. Pengujian

`npm run check` dan `npm test` (23 tes termasuk modul registrasi). Uji API lokal tambahan dilakukan dengan OTP demo: registrasi, verifikasi, login NIM, role student, pengajuan tercatat on-chain, serta alamat wallet mahasiswa dan staf tetap setelah restart. Pengujian browser manual dan pengiriman Brevo nyata belum dilakukan.

## 5. Batasan sebelum produksi

Server masih bind ke 127.0.0.1 dan memakai HTTP lokal; akun dummy bawaan masih aktif. Jangan membuka layanan ini ke publik. Sebelum penggunaan nyata perlu HTTPS, konfigurasi cookie Secure/origin, menonaktifkan akun dummy dan membuat akun staf aman, backup serta kontrol akses data dan secret, retensi foto/data, audit, reset password, pengujian browser/mobile, dan review keamanan. Tidak ada integrasi SSO atau verifikasi status akademik resmi. Jangan memakai data demo untuk produksi. Migrasi dari database lama belum diuji terhadap data asli pengguna.
