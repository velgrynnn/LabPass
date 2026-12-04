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
- Jangan publikasikan kredensial atau informasi mahasiswa. Mode publik menolak OTP demo dan database akun demo, menggunakan cookie Secure, pengecekan origin HTTPS, dan menyimpan data pada named volume.

## 5. Pemeliharaan dan batasan
Simpan backup terenkripsi dari seluruh volume labpass_data (SQLite, chain, wallet seed, foto, OTP secret), bukan SQLite saja. Hentikan backend saat backup konsisten. Jangan jalankan `docker compose down -v` karena menghapus volume. Batasi akses VPS. Ganache masih chain privat pengujian dan custodial; hosting web tidak mengubahnya menjadi jaringan blockchain terdesentralisasi. Belum ada reset password, audit keamanan independen, atau verifikasi status mahasiswa aktif. Rate limiting berbasis memori dan sesi hilang saat restart. Gunakan satu instance backend. Untuk produksi sesungguhnya, migrasi dari Ganache dan lakukan review keamanan/privasi. Akun demo hanya untuk localhost dengan data terpisah.
