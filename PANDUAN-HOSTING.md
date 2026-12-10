# Hosting LabPass v2 (pilot)

Mode publik memakai satu VPS Linux dengan Docker Engine dan Docker Compose plugin, Caddy HTTPS, SQLite dan Ganache privat di dalam backend, serta Brevo API. Tidak perlu komputer pengguna menyala. Ini belum deployment aktif dan belum audit produksi. Jangan buka port 8787 ke internet. Jangan gunakan data nyata sebelum izin pengelola lab, pengujian, kebijakan privasi, dan backup siap.

## 1. Persiapan
- Sediakan VPS dengan ruang disk persisten, RAM awal 4 GB (perkiraan, bukan hasil benchmark), domain/subdomain yang Anda kuasai, dan akses SSH. Arahkan DNS A ke IP VPS; AAAA hanya jika IPv6 berfungsi. Buka TCP 80/443 dan SSH terbatas.
- Di Brevo, aktifkan transactional email, verifikasi sender dan autentikasi domain pengirim, buat API key. Jangan gunakan password email mahasiswa atau mengaku memiliki domain ITB.
- Upload dan ekstrak paket ini pada VPS. Buka terminal pada direktori dengan compose.yaml.

## 2. Konfigurasi
```
cp .env.example .env
chmod 600 .env
nano .env
```
Isi LABPASS_DOMAIN tanpa https://, BREVO_API_KEY dan LABPASS_EMAIL_FROM. Jangan commit .env.

## 3. Inisialisasi (sebelum server dijalankan)
```
docker compose build
read -rsp 'Password petugas (15–128 karakter): ' STAFF_PASSWORD; echo
printf '%s' "$STAFF_PASSWORD" | docker compose run --rm -T --no-deps labpass node scripts/create-staff.js staff-radar 'Petugas Radar'
unset STAFF_PASSWORD
```
Gunakan password unik, simpan dengan password manager. Mode publik tidak membuat akun maupun alat dummy. Isi inventaris.json menggunakan format inventaris.example.json dan data aktual yang disetujui lab; jangan impor contoh mentah. Lalu:
```
docker compose run --rm -T --no-deps labpass node scripts/import-assets.js < inventaris.json
docker compose up -d
docker compose logs --tail=100 labpass caddy
```
Akses https://DOMAIN_ANDA. Caddy memperoleh sertifikat otomatis bila DNS dan port benar. Jika menambah inventaris/staff kemudian, hentikan backend dahulu dengan `docker compose stop labpass`, jalankan perintah inisialisasi terkait, lalu `docker compose up -d`.

## 4. Uji penerimaan
- Akses dari HP menggunakan data seluler, bukan WiFi VPS. Pastikan HTTPS valid.
- Daftar dengan NIM sendiri. Email otomatis NIM@mahasiswa.itb.ac.id. Masukkan OTP dari inbox; periksa Spam dan log Brevo bila tidak masuk. Status accepted dari API tidak menjamin inbox.
- Ulangi registrasi NIM sama (409), login, ajukan pinjaman, setujui dengan akun petugas, kembalikan alat, cek chain.
- Restart docker compose; pastikan akun dan riwayat tetap ada.
- Jangan publikasikan kredensial atau informasi mahasiswa. Mode publik menolak OTP demo dan database akun demo, menggunakan cookie Secure, hanya menerima POST dengan `Origin` yang sama persis dengan `LABPASS_PUBLIC_ORIGIN` (teruji di `test/origin.test.js`), dan menyimpan data pada named volume.

## 5. Pemeliharaan dan batasan
Simpan backup terenkripsi dari seluruh volume labpass_data (SQLite, chain, wallet seed, foto, OTP secret), bukan SQLite saja. Hentikan backend saat backup konsisten. Jangan jalankan `docker compose down -v` karena menghapus volume. Batasi akses VPS. Ganache masih chain privat pengujian dan custodial; hosting web tidak mengubahnya menjadi jaringan blockchain terdesentralisasi. Belum ada reset password, audit keamanan independen, atau verifikasi status mahasiswa aktif. Rate limiting berbasis memori dan sesi hilang saat restart. Gunakan satu instance backend. Untuk produksi sesungguhnya, migrasi dari Ganache dan lakukan review keamanan/privasi. Akun demo hanya untuk localhost dengan data terpisah.

## 6. Mode demo lewat HTTPS (non-publik)

Untuk presentasi, kelompok dapat memakai data dummy dan OTP demo lewat URL HTTPS tanpa Brevo. Mode ini **bukan** mode publik: akun dummy (`staff-zaenal`, `demo123`, dan lainnya) ikut aktif sehingga siapa pun yang tahu URL dapat masuk sebagai petugas. Nyalakan hanya selama demo, lalu matikan.

Perbedaan konfigurasi dengan mode publik:

| Variabel | Mode publik | Mode demo HTTPS |
| --- | --- | --- |
| `LABPASS_PUBLIC` | `1` | kosong atau `0` |
| `LABPASS_PUBLIC_ORIGIN` | `https://DOMAIN` | tidak dipakai |
| `LABPASS_ALLOWED_ORIGIN` | diabaikan | `https://DOMAIN` (satu origin persis) |
| `LABPASS_OTP_MODE` | kosong (Brevo) | `demo` (OTP di log server) |
| Akun dummy | tidak dibuat | aktif |
| Cookie `Secure` | ya | tidak |

Tanpa `LABPASS_ALLOWED_ORIGIN`, login lewat HTTPS gagal dengan **Origin tidak diizinkan** karena browser mengirim `Origin: https://DOMAIN`. Pemeriksaan ini sudah diuji dengan tes otomatis dan curl yang meniru header proxy, belum lewat Caddy atau Cloudflare Tunnel sungguhan.

`compose.yaml` saat ini disiapkan untuk mode publik. Untuk mode demo, salah satu cara adalah file `compose.override.yaml` (dibaca otomatis oleh Docker Compose) di VM, tidak di-commit:

```yaml
services:
  labpass:
    environment:
      LABPASS_PUBLIC: '0'
      LABPASS_ALLOWED_ORIGIN: https://${LABPASS_DOMAIN}
      LABPASS_OTP_MODE: demo
```

`.env` tetap harus berisi `BREVO_API_KEY` dan `LABPASS_EMAIL_FROM` karena `compose.yaml` mewajibkannya; nilai pengganti boleh dipakai karena mode demo tidak mengirim email. OTP dibaca dengan `docker compose logs labpass`. **Konfigurasi override ini belum diuji.** Hapus `compose.override.yaml` sebelum beralih ke mode publik, dan gunakan volume data baru karena mode publik menolak database yang berisi akun dummy.

## 7. Contoh deploy ke Azure VM B1s

Langkah berikut adalah rencana deploy, **belum dijalankan dan belum diukur** pada VM sungguhan. Catat hasil nyata (tanggal, URL, kendala) setelah mencobanya.

1. **Budget alert lebih dulu.** Di Azure Portal → *Cost Management* → *Budgets*, buat budget bulanan kecil dengan notifikasi email agar biaya VM, disk, dan IP publik terpantau.
2. **Buat VM.** Ubuntu Server 24.04 LTS, ukuran **B1s** (1 vCPU, 1 GiB RAM), autentikasi SSH key. Di network security group, buka TCP 80 dan 443; batasi SSH (22) ke IP sendiri. Jangan buka 8787.
3. **DNS name label.** Pada resource Public IP VM → *Configuration*, isi *DNS name label*, misalnya `labpass-demo`. Hasilnya berbentuk `labpass-demo.<region>.cloudapp.azure.com`. Nilai ini menjadi `LABPASS_DOMAIN` (tanpa `https://`). Caddy akan meminta sertifikat untuk nama tersebut; ini belum diuji.
4. **Swap 2 GB.** RAM 1 GiB kemungkinan tidak cukup untuk `docker compose build` (npm ci, solc) dan Ganache sekaligus. Kebutuhan RAM aplikasi belum diukur. Tambahkan swap:
   ```
   sudo fallocate -l 2G /swapfile
   sudo chmod 600 /swapfile
   sudo mkswap /swapfile
   sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   free -h
   ```
5. **Docker Engine dan Compose plugin.** Pasang mengikuti dokumentasi resmi Docker untuk Ubuntu, lalu cek `docker compose version`.
6. **Kode dan konfigurasi.** Clone repo (branch yang akan didemokan), lalu ikuti bagian 2 dan 3 di atas untuk mode publik, atau bagian 6 untuk mode demo HTTPS.
7. **Jalankan dan periksa.** `docker compose up -d`, lalu `docker compose logs --tail=100 labpass caddy`. Buka `https://labpass-demo.<region>.cloudapp.azure.com` dari HP dengan data seluler dan ulangi uji penerimaan di bagian 4.
8. **Setelah demo.** `docker compose stop` atau hentikan (deallocate) VM dari Portal agar tidak terus ditagih. Jangan `docker compose down -v`. Backup volume sesuai bagian 5 bila datanya masih dibutuhkan.


## Revisi Web Push dan registrasi staf

Ikuti [PANDUAN-REVISI.md](PANDUAN-REVISI.md), termasuk regenerasi package-lock.json di MacBook dan penambahan VAPID serta daftar email staf di .env Azure sebelum rebuild. Jangan mereset volume existing. Script create-staff.js tetap tersedia dengan kebijakan password panjang lama untuk akun admin manual.
