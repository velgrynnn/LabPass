# LabPass — notifikasi Web Push, email, dan registrasi staf

Basis: LabPass-main (1).zip (SQLite + Ganache + Docker Compose + Caddy). Tidak mengandung kredensial, database, atau konfigurasi produksi. Jangan menimpa `.env`, `data/`, `storage/`, atau volume Docker yang sudah digunakan. Revisi ini bukan salinan database Azure. Akun yang sudah ada tetap menggunakan password sebelumnya; batas panjang baru diterapkan pada registrasi baru saja.

## 1. Persiapan MacBook

Simpan cadangan proyek lokal. Terapkan file revisi ke branch baru, atau ekstrak ke direktori lain untuk demo yang terisolasi. Gunakan Node.js 22 (>=22.13). File package.json sekarang mencantumkan web-push. `package-lock.json` sudah diperbarui; cukup jalankan:

```bash
nvm use 22
npm ci
npm run check
node --test test/registration.test.js test/notifications.test.js test/staff-login.test.js
npm test
```

Jangan commit `.env` atau data.

## 2. Konfigurasi lokal

Gunakan `.env` yang sudah berisi VAPID dari pengujian sebelumnya, atau bila belum ada `cp .env.example .env`. Jangan menyalin template di atas `.env` aktif. Tambahkan atau sesuaikan:

```env
VAPID_PUBLIC_KEY=isi_public_key
VAPID_PRIVATE_KEY=isi_private_key
VAPID_SUBJECT=mailto:email-pengelola@example.org
LABPASS_STAFF_EMAILS=petugas@example.org
```

VAPID subject harus email yang valid. Untuk key baru: `npx web-push generate-vapid-keys`. Jangan mengganti key produksi setiap restart. Gunakan key berbeda untuk development dan production. Daftar staf menerima alamat email persis, dipisah koma; bila kosong, registrasi staf dinonaktifkan. Jangan gunakan email mahasiswa yang tidak berwenang di daftar. Untuk akun staf lama yang dibuat melalui script dan belum punya email terverifikasi, gunakan mekanisme migrasi identitas terverifikasi yang disetujui admin; tidak otomatis mengubah identitas atau mengirim email kepada mereka.

Demo lokal tanpa mengirim email asli (OTP dan email notifikasi muncul di terminal):

```bash
LABPASS_OTP_MODE=demo LABPASS_DEMO_SHORTCUTS=1 node --env-file=.env server.js
```

Untuk pengiriman email sungguhan, isi `BREVO_API_KEY` dan `LABPASS_EMAIL_FROM` dengan konfigurasi yang benar; jangan aktifkan mode demo. `node --env-file=.env server.js`. Localhost harus `http://127.0.0.1:8787` (atau localhost konsisten); subscription port 4000 lama tidak berlaku di port 8787.

## 3. Uji end-to-end lokal

1. Buka Chrome pada http://127.0.0.1:8787. Login mahasiswa yang telah terdaftar, atau gunakan akun demo `mhs-1` / `demo123` untuk menguji push saja.
2. Klik ikon lonceng di dashboard, lalu Aktifkan notifikasi. Beri izin browser dan macOS. Tutup tab, jangan Quit Chrome.
3. Gunakan browser/profil terpisah untuk login staf (misalnya Safari yang kompatibel atau Chrome profile kedua; mode Incognito biasanya tidak mendukung Web Push). Ajukan peminjaman dari mahasiswa, approve oleh staf. Scheduler memeriksa antrean setiap 60 detik. Push hanya ke penerima yang sudah mengaktifkan notifikasi. Email hanya ke akun dengan email terverifikasi.
4. Untuk menguji registrasi staf, pilih Staf, ID `staff-radar`, email yang persis ada di allowlist, password 6–8 karakter termasuk awalan `staff` (misalnya `staffA9!` **hanya contoh, jangan digunakan sebagai password nyata**). Masukkan OTP registrasi. Saat login akun staf terverifikasi, masukkan lagi OTP login. Mahasiswa: NIM 8 digit, email otomatis dari NIM, password 8–10 karakter. Registrasi tetap memprovision wallet dan role kontrak.
5. Registrasi email sungguhan memerlukan Brevo aktif dan inbox yang Anda kuasai. Demo hanya mencetak OTP/email; tidak mengirim email asli. Gunakan browser terpisah agar akun mahasiswa/staf tidak menimpa cookie sesi.
6. Untuk 12 jam, tes otomatis menggunakan jam simulasi. Tidak perlu mengubah jam komputer atau menunggu 12 jam untuk uji unit. Pengingat H-1 memakai Asia/Jakarta. Logout eksplisit melepas subscription perangkat; menutup tab tidak.

## 4. Aturan pengiriman

- Email satu percobaan per kejadian/pengguna, hanya ke email terverifikasi. Status percobaan tersimpan (sent, failed, unknown, skipped). Tidak otomatis mengulangi kegagalan/timeout, untuk mencegah duplikasi; pengiriman tidak dapat dijamin. OTP registrasi/login adalah email terpisah, bukan pengingat.
- Push segera pada siklus scheduler berikutnya; setiap 12 jam berikutnya selama status memerlukan tindakan (pengajuan menunggu persetujuan, alat disetujui menunggu serah terima, konfirmasi pengambilan, pengajuan/konfirmasi pengembalian). Berhenti ketika status berubah. Penolakan, pembatalan, konfirmasi selesai dikirim sekali. Semua staf dapat menerima pengajuan baru; hanya mahasiswa pemilik pinjaman menerima status untuk mahasiswa.
- Pengingat pengembalian dari H-1 sampai status BORROWED berakhir, email sekali dan push 12 jam. Scheduler disimpan di DB dan berjalan selama server hidup. Tidak menjamin waktu penerimaan tepat; OS/browser, jaringan, kuota dan downtime memengaruhi pengiriman. Push yang sudah lewat saat server mati tidak dibanjiri saat start kembali.
- Pengajuan baru, perubahan status dan pengingat dicatat di SQLite. Tidak ada pengiriman massal ulang dari riwayat event lama; pinjaman aktif yang mendekati jatuh tempo dapat menghasilkan pengingat baru. Payload lock screen minim detail. Notifikasi dapat diklik untuk membuka aplikasi.
- Apple iOS 16.4+: Add to Home Screen dan aktifkan lewat PWA; Android Chrome: aktifkan izin. Browser/OS harus mendukung Web Push dan koneksi internet.

## 5. Azure (oleh pemegang akses)

Backup volume yang ada dengan prosedur konsisten SQLite/Ganache (hentikan aplikasi selama backup bila menyalin data mentah). Pastikan branch telah diuji dan package-lock.json sinkron. Perbarui source pada folder deployment yang sudah ada, dengan nama project Docker Compose yang sama. Jangan mengganti data volume.

Edit `.env` Azure yang sudah ada; pertahankan konfigurasi lama:

```env
LABPASS_DOMAIN=labpass-blockchain-3.malaysiawest.cloudapp.azure.com
BREVO_API_KEY=isi_key_brevo_produksi
LABPASS_EMAIL_FROM=sender_terverifikasi@example.org
VAPID_PUBLIC_KEY=isi_public_key_produksi
VAPID_PRIVATE_KEY=isi_private_key_produksi
VAPID_SUBJECT=mailto:email-pengelola@example.org
LABPASS_STAFF_EMAILS=petugas@example.org
```

Simpan dengan izin `chmod 600 .env`. Jangan memakai OTP demo di Azure. Jalankan dari folder deployment yang sama:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 labpass
```

Jangan menjalankan `docker compose down -v`, `npm run reset-demo`, atau menghapus storage. Startup menjalankan migrasi aditif. Setelah deploy, login ulang dan aktifkan notifikasi di origin HTTPS Azure (subscription lokal tidak ikut pindah). Pastikan VM selalu menyala dan dapat mengakses Brevo serta layanan push keluar TCP 443. Tidak perlu Azure Notification Hubs atau layanan berbayar tambahan khusus push.

## 6. Keamanan dan keterbatasan

- Awalan `staff` **bukan rahasia dan bukan bukti kewenangan**. Allowlist + OTP registrasi menentukan siapa yang berhak mendaftar. Karena password staf pendek, OTP login wajib untuk staf yang memiliki email terverifikasi. Akun manual lama tetap memakai alur sebelumnya dan password panjang. Mahasiswa 8–10 karakter juga di bawah rekomendasi modern; pertimbangkan kebijakan password lebih panjang/MFA sebelum produksi. Jangan gunakan contoh password.
- Unit test registrasi, scheduler, dan OTP login menggunakan SQLite in-memory dan sender simulasi, bukan pengiriman aktual. Pemeriksaan sintaks berhasil. Seluruh suite lama, provisioning blockchain, Docker build, Web Push browser nyata dan Brevo/Azure belum diuji di lingkungan pembuatan revisi karena dependency tidak dapat diunduh dan tidak ada akses VM. Jalankan tes dan uji staging sebelum deploy produksi.
