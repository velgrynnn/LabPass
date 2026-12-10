> **Revisi terbaru:** lihat [PANDUAN-INVENTARIS-QR-LOGBOOK.md](PANDUAN-INVENTARIS-QR-LOGBOOK.md) untuk inventaris, impor alat massal dari Excel/CSV, kode stiker, QR wajib, logbook WIB, instalasi dependency, dan deployment.

# LabPass — prototipe peminjaman Lab Radar

MVP lokal untuk proyek kelompok mata kuliah Blockchain. Database, backend, frontend, dan smart contract sudah terhubung. Semua akun, unit alat, dan nomor inventaris merupakan **data dummy**, bukan sistem atau data resmi ITB.

## Menjalankan

Memerlukan Node.js **22.18 atau lebih baru** dengan `node:sqlite` dan npm. Versi yang diuji adalah 22.18.0. Koneksi internet diperlukan saat pertama memasang dependensi.

1. Instal Node.js dari [situs resmi](https://nodejs.org/en/download) jika belum tersedia. Di Windows, gunakan **Windows Installer (.msi)** dan biarkan opsi **Add to PATH** aktif. Tutup terminal lama setelah instalasi, lalu cek `node -v` dan `npm -v` di terminal baru.
2. Clone repo atau ekstrak ZIP kode ke folder biasa.
3. Di Windows, klik dua kali `Mulai-LabPass.cmd`. Launcher akan menjalankan `npm ci` jika dependensi belum tersedia. Untuk menjalankan lewat terminal, buka folder LabPass, jalankan `npm ci` sekali, lalu `npm start`.
4. Setelah muncul tulisan **LabPass siap**, buka alamat yang tercetak di terminal. Alamat defaultnya **http://127.0.0.1:8787**. Biarkan terminal tetap terbuka.
5. Hentikan dengan `Ctrl+C`. Data akan dipakai kembali saat aplikasi dijalankan lagi.

Jika muncul pesan `node is not recognized`, buka Command Prompt baru setelah instalasi. Jika `node -v` masih gagal, jalankan ulang installer Node.js dan periksa opsi **Add to PATH**.

Jika port sedang digunakan, atur `$env:PORT=8790` pada PowerShell sebelum `npm start`, lalu buka port tersebut. Secara default server hanya menerima koneksi dari komputer lokal (`127.0.0.1`). `LABPASS_HOST` mengubah alamat ini dan hanya dipakai di dalam container hosting.

Untuk mencoba registrasi mahasiswa dengan OTP yang dicetak di terminal (tanpa email), klik dua kali `Mulai-Demo-Registrasi.cmd`. Lihat [Registrasi mahasiswa](#registrasi-mahasiswa).

### Mengambil perbaikan terbaru

Hentikan server dengan `Ctrl+C`, lalu di GitHub Desktop pilih repo LabPass, klik **Fetch origin** dan **Pull origin** bila tersedia. Jalankan `Mulai-LabPass.cmd` kembali dan muat ulang browser. Data demo yang sudah ada tetap dipakai; reset merupakan langkah terpisah. Untuk pengguna ZIP, ekstrak kode baru ke folder terpisah dan ikuti langkah instalasi. Simpan folder demo lama jika buktinya masih dibutuhkan.

## Akun demo

### Mulai cepat untuk penguji

1. Jalankan LabPass dengan langkah instalasi di atas, lalu buka alamat lokal yang tercetak.
2. Login manual sebagai **Alya** dengan ID `mhs-1` dan kata sandi `demo123` pada browser biasa. Gunakan ID `staff-zaenal` dengan kata sandi yang sama pada jendela Incognito. Kedua jendela memisahkan sesi akun.
3. Alya mengajukan alat yang tersedia. Pak Zaenal membuka pengajuan, menyetujui, lalu mengisi checklist serah terima. Foto serah terima awal dapat ditambahkan langsung di formulir pemeriksaan sebelum menyimpan.
4. Di halaman detail Alya, klik **Perbarui status**, lalu konfirmasi penerimaan. Alya mengajukan pengembalian. Pak Zaenal memperbarui status, mengisi pemeriksaan kembali, dan dapat menambahkan foto pengembalian. Alya memperbarui status dan mengonfirmasi hasilnya.
5. Pada riwayat, gunakan **Salin tx hash** atau **Verifikasi** untuk memeriksa bukti. Untuk kasus penolakan kontrak, ikuti [uji pencatatan ID ganda di Remix VM](PANDUAN-TESTING.md#uji-smart-contract-di-remix-vm).

Foto opsional. Sistem mengelompokkan foto berdasarkan tahap peminjaman. Setelah petugas menyimpan pemeriksaan, foto tahap itu dikunci selama menunggu konfirmasi. Foto pada database versi lama ditampilkan sebagai **Foto lama, tahap belum tercatat**. Bukti dan arsip lama tetap dapat diverifikasi.

Masukkan ID akun atau NIM pada form login. Semua kata sandi akun dummy adalah `demo123`. Akun mahasiswa baru juga dapat dibuat lewat [registrasi](#registrasi-mahasiswa) dan login dengan NIM.

| ID | Peran | Nama simulasi |
|---|---|---|
| `staff-zaenal` | Petugas | Pak Zaenal — akun dummy |
| `staff-pkl` | Petugas | Petugas PKL — akun dummy |
| `mhs-1` | Mahasiswa | Alya |
| `mhs-2` | Mahasiswa | Bima |
| `mhs-3` | Mahasiswa | Citra |
| `mhs-4` | Mahasiswa | Dimas |
| `mhs-5` | Mahasiswa | Elin |

Untuk mencoba dua peran bersamaan, gunakan browser biasa untuk mahasiswa dan jendela incognito/browser lain untuk petugas. Dua tab biasa berbagi sesi login. Alternatifnya, keluar dan masuk kembali menggunakan akun peran berikutnya.

Tampilan default meminta ID dan kata sandi. Pintasan akun demo hanya tersedia jika server dijalankan dengan `LABPASS_DEMO_SHORTCUTS=1`. Akun dan kata sandi ini merupakan data simulasi yang terdokumentasi. Untuk versi yang diakses melalui internet, pengelolaan akun dan kata sandi perlu disiapkan kembali.

Setiap komputer yang menjalankan server lokal memiliki database dan chain sendiri. Untuk melihat pengajuan yang sama, mahasiswa dan petugas harus memakai server yang sama. Saat demo lokal, gunakan dua jendela di komputer yang sama. Tombol **Perbarui** memuat transaksi yang tersimpan pada server itu.

## Membatalkan sebelum alat diterima

Mahasiswa bisa memilih **Batalkan peminjaman** saat pengajuan masih diajukan, disetujui, atau menunggu konfirmasi penerimaan. Jika petugas sudah mencatat kondisi awal, mahasiswa tetap dapat membatalkan selama belum menekan konfirmasi penerimaan. Unit kembali tersedia, riwayat kondisi awal tetap tersimpan, dan pembatalan setelah pemeriksaan mendapat bukti blockchain baru. Setelah penerimaan dikonfirmasi, gunakan alur pengembalian.

## Reset demo dengan cadangan

1. Hentikan server LabPass dengan `Ctrl+C` pada terminal yang menjalankannya.
2. Klik dua kali `Reset-Demo-LabPass.cmd`, atau jalankan `npm run reset-demo`.
3. Ketik `RESET` pada pertanyaan konfirmasi.
4. Seluruh folder `data` dipindahkan ke `backups/data-<waktu>`, termasuk database, foto, arsip, chain dan kunci operator.
5. Jalankan `Mulai-LabPass.cmd`. Data dummy dan kontrak lokal baru akan dibuat. Muat ulang browser, lalu login lagi.

Reset menolak berjalan jika server masih aktif. Ia berlaku untuk folder `data` bawaan project. Folder `backups` diabaikan Git karena berisi data dan kunci dari demo lama. Untuk memulihkan suatu cadangan, hentikan server dan pindahkan keseluruhan folder cadangan kembali sebagai `data` setelah menyimpan folder data yang sedang dipakai.

## Alur demo

1. **Mahasiswa:** pilih unit yang tersedia, isi tujuan, nama dosen terkait, tanggal mulai dan rencana kembali. Klik kirim pengajuan.
2. **Petugas:** buka Kelola peminjaman, pilih pengajuan, setujui. Alat menjadi dipesan sehingga pengajuan lain tidak dapat disetujui untuk unit tersebut.
3. **Petugas:** catat serah terima dengan kondisi dan jumlah kelengkapan. Foto opsional PNG/JPEG maksimal 3 MB dapat ditambahkan sebelum konfirmasi. Hasil pemeriksaan membuat komitmen bukti pertama di blockchain.
4. **Mahasiswa:** buka ulang detail melalui Peminjaman saya agar status terbaru dimuat. Periksa kondisi lalu konfirmasi penerimaan. Alat menjadi dipinjam. Konfirmasi menghasilkan bukti baru.
5. **Mahasiswa:** ajukan pengembalian. Alat belum langsung tersedia.
6. **Petugas:** periksa pengembalian, isi jumlah kelengkapan dan kondisi alat.
7. **Mahasiswa:** buka ulang detail dan konfirmasi hasil pemeriksaan. Transaksi selesai. Alat lengkap/baik tersedia kembali; alat rusak atau kurang lengkap masuk pemeriksaan.
8. **Keduanya:** pada riwayat, pilih Verifikasi. Periksa kecocokan database, arsip asli, komitmen chain, identitas saat ini, dan foto yang masuk bukti. Bagian **Rantai hash alat** menunjukkan bukti ini tersambung ke bukti sebelumnya untuk alat yang sama. Coba Simulasikan NIM berubah: hanya salinan JSON kandidat yang berubah, sehingga hasil kandidat tidak cocok.

Petugas dapat menolak pengajuan dengan alasan. Mahasiswa dapat membatalkan sebelum mengonfirmasi penerimaan alat, termasuk setelah pemeriksaan awal petugas. Alat yang selesai diperiksa dapat ditandai tersedia oleh petugas; aktor, waktu, dan tx hash-nya tercatat di riwayat alat. Proses perbaikan dan pengadaan belum dimodelkan.

## Scope dan keputusan sementara

- Satu lab, delapan unit alat, satu unit per pengajuan. Dua board RL mempunyai ID internal berbeda. ID tersebut bukan nomor inventaris resmi.
- Lima mahasiswa dummy dan dua akun petugas; akun tidak dihapus setiap pergantian semester. Mahasiswa tambahan dapat mendaftar sendiri dengan NIM dan OTP.
- Pak Zaenal dan petugas PKL memakai peran aplikasi `staff`. Ini penyederhanaan operasional MVP, bukan klaim struktur jabatan resmi.
- Nama dosen hanya informasi pengajuan. Persetujuan dosen, Bu Irma, kaprodi, dan hierarki aset belum menjadi tahapan sistem; perlu dikonfirmasi sebelum penggunaan nyata.
- Beberapa mahasiswa boleh mengajukan unit yang sama saat tersedia. Persetujuan pertama memesan unit secara eksklusif; ini bukan penjadwalan kalender atau reservasi per jam.
- Tidak mencakup sengketa, ganti rugi, pengadaan, penghapusan aset, pembayaran, WhatsApp, atau SSO kampus. Konfigurasi hosting (Docker, Caddy) tersedia di [PANDUAN-HOSTING.md](PANDUAN-HOSTING.md), tetapi belum pernah dijalankan sebagai layanan publik.

## Arsitektur

```mermaid
flowchart LR
  M[Browser mahasiswa] --> API[Backend Node.js]
  P[Browser petugas] --> API
  API --> DB[(SQLite: akun, alat, peminjaman, antrian transaksi)]
  API --> A[Arsip JSON asli dan foto privat]
  API --> H[SHA-256 JSON kanonik + nonce acak]
  API --> W[Wallet lokal per akun - kunci dipegang backend]
  W --> C[Kontrak LabPass v2 / Ganache lokal]
  H --> C
  C --> V[Status peminjaman, peran, event, rantai hash bukti per alat]
```

Frontend: HTML/CSS/JavaScript tanpa dependensi CDN. Backend: Node.js HTTP dengan sesi cookie HttpOnly, pemeriksaan peran dan kepemilikan. Database: SQLite dengan foreign key, transaksi, dan indeks unik untuk mencegah dua peminjaman aktif atas satu unit. Blockchain: Ganache EVM lokal, ethers, dan solc. Kontrak dikompilasi dan dipasang otomatis saat aplikasi pertama dijalankan, lalu digunakan kembali setelah restart.

Tabel dibuat dan diisi otomatis dalam `lib/database.js`: `users` (termasuk kolom `email`, `email_verified_at`, `profile_photo` untuk akun hasil registrasi), `assets`, `asset_components`, `loans`, `loan_events`, `evidence_records`, `attachments`, `chain_ops`, dan `asset_events` (kejadian tingkat alat, misalnya petugas menandai alat selesai diperiksa). `lib/registration.js` menambah `registration_pending` dan `registration_rate`. Migrasi berjalan otomatis saat server start dan tidak menghapus data lama.

Status peminjaman:

```text
REQUESTED → APPROVED → HANDOVER_PENDING → BORROWED
          → RETURN_REQUESTED → RETURN_PENDING → CLOSED

REQUESTED → REJECTED
REQUESTED / APPROVED / HANDOVER_PENDING → CANCELLED
```

Baris kedua pada jalur utama melanjutkan `BORROWED`. Status alat terpisah: AVAILABLE, RESERVED, BORROWED, INSPECTION.

## Smart contract v2

[`contracts/LabPass.sol`](contracts/LabPass.sol) menyimpan status peminjaman yang sama dengan database dan menegakkan siapa boleh memanggil setiap fungsi. Versi pertama disimpan di [`contracts/legacy/LabPassV1.sol`](contracts/legacy/LabPassV1.sol) untuk membaca bukti lama.

| Fungsi | Pemanggil yang diizinkan | Status sebelum → sesudah | Bukti hash |
|---|---|---|---|
| `setRole` | admin (akun deploy) | — | — |
| `requestLoan` | wallet berperan Student | None → Requested | — |
| `approve` | Staff | Requested → Approved, unit dikunci | — |
| `reject` | Staff | Requested → Rejected | — |
| `cancel` | peminjam | Requested/Approved/HandoverPending → Cancelled | jika sudah ada pemeriksaan awal |
| `handover` | Staff | Approved → HandoverPending | wajib |
| `confirmPickup` | peminjam | HandoverPending → Borrowed | wajib |
| `requestReturn` | peminjam | Borrowed → ReturnRequested | — |
| `inspectReturn` | Staff | ReturnRequested → ReturnPending | wajib |
| `confirmReturn` | peminjam | ReturnPending → Closed, unit dilepas | wajib |
| `releaseAsset` | Staff | unit perlu pemeriksaan → boleh dipinjam | — (dicatat juga di tabel `asset_events`) |
| `recordEvidence` | admin | — (hanya untuk peminjaman sebelum v2) | wajib |

Custom error: `Unauthorized`, `NotStudent`, `NotStaff`, `NotBorrower`, `LoanExists`, `LoanNotFound`, `InvalidStatus(status)`, `AssetUnavailable`, `AssetInUse`, `AlreadyRecorded`, `EmptyDigest`, `ZeroAddress`.

Event: `LoanStatusChanged(loanId, assetId, actor, from, to)`, `EvidenceRecorded(recordId, assetId, loanId, digest, previousDigest, recordedAt)`, `AssetReleased(assetId, actor)`, `RoleSet(account, role)`. `assetId` di-*index*, sehingga riwayat satu alat dapat dibaca langsung dari log kontrak. `previousDigest` menyambungkan setiap bukti dengan bukti sebelumnya pada alat yang sama.

Kontrak tidak berubah sejak v2. Rantai hash dan catatan pemeriksaan alat pada revisi final ditambahkan di aplikasi, memakai event yang sudah ada.

ID peminjaman dan ID alat disimpan sebagai teks `bytes32` (misalnya `LOAN-3470BDDF`, `LP-OSC-001`) agar terbaca di Remix. ID bukti memakai `keccak256(ID bukti)`.

Alur di aplikasi: setiap tindakan disimpan dulu di database, lalu dimasukkan ke tabel `chain_ops` dan dikirim sebagai transaksi dari wallet akun yang bertindak. Jika jaringan gagal, transaksi berstatus FAILED dan transaksi berikutnya untuk alat yang sama ditahan sampai petugas mencoba ulang di **Bukti & jaringan**. Retry memeriksa kontrak dulu agar transaksi yang sudah masuk blok tidak dikirim dua kali.

### Uji penolakan dari aplikasi

Akun petugas dapat menjalankan tiga skenario yang sengaja ditolak kontrak. Transaksinya dikirim langsung ke kontrak, tanpa pengecekan backend, dan tetap masuk blok dengan status 0 sehingga tx hash bisa ditunjukkan:

- **Bukti & jaringan → Wallet tanpa peran mencoba mencatat bukti** → `Unauthorized`.
- **Bukti & jaringan → Wallet mahasiswa mencoba menyetujui pengajuan** → `NotStaff`.
- **Detail peminjaman → Uji: petugas konfirmasi atas nama peminjam** → `NotBorrower`. Status peminjaman di kontrak tidak berubah.

### Upgrade dari data lama

Saat server dijalankan dengan folder `data` lama, kontrak v1 tetap ada di chain dan dicatat sebagai `legacy` pada `data/contract.json`. Kontrak v2 dipasang di chain yang sama. Bukti lama tetap diverifikasi dari kontrak v1. Peminjaman yang dibuat sebelum upgrade tetap bisa diselesaikan, tetapi statusnya hanya ada di database dan buktinya dicatat admin melalui `recordEvidence`. Untuk demo yang seluruhnya memakai v2, lakukan [reset demo](#reset-demo-dengan-cadangan).

## Yang dibuktikan blockchain

Kontrak menerima digest SHA-256 dari JSON bukti lengkap. JSON mencakup identitas peminjam saat pencatatan, unit alat, detail pengajuan, aktor, checklist, hash foto, waktu aplikasi, dan nonce acak. NIM, nama, foto, dan JSON lengkap tetap off-chain. Nonce membantu mencegah tebakan hash sederhana atas identitas yang mudah ditebak.

Kontrak juga membuktikan **wallet mana** yang menjalankan setiap perubahan status dan menolak urutan yang tidak sah, bahkan jika pengecekan backend dilewati. Bukti tidak bisa ditimpa; koreksi seharusnya berupa kejadian/bukti baru. Tampilan menunjukkan tx hash, block, gas, dan alamat pengirim dari transaksi nyata pada EVM lokal.

**Model kepercayaan MVP: wallet per akun, tetapi custodial.** Setiap akun punya alamat sendiri, namun kunci semua wallet dibuat dari satu seed yang dipegang backend. Artinya kontrak membuktikan aturan dan urutan dijalankan oleh wallet yang tepat, tetapi belum membuktikan bahwa orangnya sendiri yang menekan tombol, karena backend tetap bisa menandatangani atas nama siapa pun. Administrator backend tetap dipercaya mengautentikasi pengguna dan memasukkan data. Ini belum membuktikan bahwa peminjam benar-benar menerima alat secara fisik, dan belum tahan terhadap pengelola komputer yang mengganti seluruh database serta chain lokal. Langkah lanjut untuk menghilangkan ketergantungan ini adalah wallet milik pengguna (misalnya MetaMask) dan jaringan yang tidak dikendalikan satu pihak.

### Rantai hash bukti per alat

Bukti baru memakai schema `labpass-evidence-v2` dengan field `previousDigest`: hash bukti sebelumnya untuk alat yang sama, atau `null` untuk bukti pertama. Bukti lama (`labpass-evidence-v1`) tidak diubah dan tetap terverifikasi. Dialog **Verifikasi** menampilkan bagian **Rantai hash alat**:

- `previousDigest` di bukti dibandingkan dengan bukti sebelumnya untuk alat itu di database;
- isi bukti sebelumnya diperiksa masih cocok dengan hash tersimpannya;
- `previousDigest` dibandingkan dengan `previousDigest` pada event `EvidenceRecorded` di kontrak.

Teruji (`test/evidence-chain.test.js`): jika isi satu bukti di tengah rantai diubah, bukti sesudahnya melaporkan isi bukti sebelumnya tidak utuh. Jika isi **dan** hash tersimpan sama-sama diganti agar database terlihat konsisten, bukti itu tidak cocok lagi dengan chain dan bukti sesudahnya melaporkan `previousDigest` tidak cocok dengan database, sementara event kontrak masih menyimpan hash asli. Peminjaman yang dibuat sebelum v2 dicatat lewat `recordEvidence`, sehingga rantainya hanya diperiksa di database.

### Catatan pemeriksaan alat

Tombol **Tandai sudah diperiksa & tersedia** mencatat aktor, waktu, kondisi sebelumnya, dan tx hash `releaseAsset` di tabel `asset_events`. Catatan ini tampil di modal detail alat dan di **Riwayat on-chain alat**, yang mencocokkan event `AssetReleased` dengan catatan aplikasi lewat tx hash. Pada database lama, `releaseAsset` yang dulu hanya ada di antrian transaksi dipulihkan otomatis tanpa duplikat.

Jika NIM pada tabel akun diubah, pemeriksaan identitas saat ini akan berbeda dari snapshot bukti lama. Arsip asli menyimpan identitas pada saat pencatatan; komitmen on-chain membantu memeriksa keutuhannya. **Hash tidak dapat mengembalikan NIM atau foto yang hilang.** Arsip asli dan backup tetap diperlukan. Untuk demo perubahan kandidat, sistem tidak menyentuh database atau arsip asli.

## Penyimpanan dan backup

Folder `data/` diabaikan Git dan berisi:

- `labpass.sqlite` beserta file WAL/SHM saat aktif: database aplikasi.
- `archives/`: JSON kanonik bukti asli, tidak ditimpa ketika retry.
- `uploads/`: foto dengan nama file internal acak.
- `chain/`: riwayat EVM lokal.
- `contract.json`: alamat kontrak v2, alamat kontrak lama (legacy), daftar wallet akun, dan informasi deployment.
- `wallet-seed.json`: rahasia pembentuk akun admin dan semua wallet akun lokal, termasuk wallet akun hasil registrasi. Jangan dibagikan atau diunggah.
- `otp-secret`: kunci HMAC untuk kode OTP registrasi. Jangan dibagikan.

Hentikan aplikasi, lalu salin **seluruh folder data** untuk backup yang konsisten. Jangan hanya menyalin SQLite atau hanya chain. Jangan menghapus `wallet-seed.json` ketika memakai chain lama. Saat memindahkan kode untuk kerja kelompok, bagikan kode serta `package-lock.json`; setiap anggota dapat menghasilkan data dan chain lokal sendiri.

Menghapus folder data berarti menghilangkan seluruh transaksi demo dan bukti lokal. Aplikasi tidak melakukan penghapusan otomatis. Sesi login tidak disimpan setelah restart; masuk ulang menggunakan akun demo yang sama.

## Pengujian

Untuk demo smart contract di browser, ikuti [Panduan uji Remix VM](PANDUAN-TESTING.md#uji-smart-contract-di-remix-vm). Kontrak yang dipakai adalah [LabPass.sol](contracts/LabPass.sol). Untuk menguji alur aplikasi lengkap dengan Ganache lokal, ikuti [uji utama](PANDUAN-TESTING.md#uji-utama).

`npm test` menjalankan 43 pengujian dengan database dan chain terpisah di direktori sementara. `npm run check` memeriksa sintaks JavaScript.

Teruji: hak akses pemilik/petugas, pemesanan unit eksklusif, kelengkapan wajib, konfirmasi peminjam, lifecycle pengembalian, deteksi perubahan identitas/arsip/JSON kandidat, hash foto, kegagalan chain serta retry, dan persistensi kontrak/admin/wallet/bukti setelah restart. Khusus kontrak v2 (`test/contract-v2.test.js`): status kontrak sama dengan database di setiap tahap dan dikirim dari wallet aktor, penolakan `NotStaff`, `NotStudent`, `NotBorrower`, `InvalidStatus`, `LoanNotFound`, `LoanExists`, `AssetUnavailable`, `AssetInUse`, `Unauthorized`, `EmptyDigest`, rantai `previousDigest` per alat, uji penolakan dari aplikasi menghasilkan tx gagal (status 0) di blok, peminjaman lama tetap berjalan, dan retry tidak mengirim transaksi ganda. `test/chain.test.js` juga menguji upgrade dari folder data v1. Revisi final menambah: rantai hash `previousDigest` dan deteksi perubahan bukti di tengah rantai (`test/evidence-chain.test.js`), catatan `releaseAsset` di `asset_events` beserta pemulihan data lama (`test/asset-events.test.js`), registrasi dengan OTP, cooldown, kedaluwarsa, replay, dan NIM ganda (`test/registration.test.js`), serta pemeriksaan `LABPASS_ALLOWED_ORIGIN` termasuk dengan server sungguhan (`test/origin.test.js`). Browser juga diuji untuk alur pengajuan sampai selesai, verifikasi kandidat yang diubah, dan tampilan 390 px.

Ganache dapat menampilkan peringatan µWS lalu memakai implementasi JavaScript pada Node 22 Windows. SQLite juga dapat menampilkan ExperimentalWarning. Pada lingkungan yang diuji, keduanya tidak menghalangi aplikasi atau pengujian.

## Langkah bersama kelompok berikutnya

Review alur dengan anggota kelompok, pilih data alat dummy yang paling familiar, dan konfirmasi batas persetujuan petugas/dosen. Sebelum dipakai lab sungguhan, perlu keputusan identitas resmi, pengelolaan akun, persetujuan institusi, backup terpisah, dan siapa yang menjalankan node/kunci. Integrasi SSO atau wallet serta deployment testnet merupakan pengembangan lanjutan, belum termasuk MVP ini.

## Registrasi mahasiswa

Mahasiswa dapat mendaftar dengan nama, NIM 8 digit, dan password 8–10 karakter. Email selalu dibentuk dari NIM (`NIM@mahasiswa.itb.ac.id`), lalu kode OTP 6 digit dikirim ke email itu. Setelah OTP benar, backend menyiapkan wallet custodial untuk akun baru, memberi role Student di kontrak, lalu mahasiswa login dengan NIM. Foto profil opsional dan tidak ditulis on-chain.

Untuk uji lokal tanpa email, jalankan `Mulai-Demo-Registrasi.cmd` atau set `LABPASS_OTP_MODE=demo`. OTP lalu dicetak di terminal server. Detail, ketentuan keamanan, dan konfigurasi email nyata ada di [PANDUAN-REGISTRASI.md](PANDUAN-REGISTRASI.md).

Uji manual via API (OTP demo, folder data sementara, 4 Desember 2026): registrasi NIM dummy `18123456`, OTP dari log, OTP salah ditolak, NIM ganda ditolak (409), login dengan NIM, pengajuan disetujui `staff-zaenal` dan diserahkan, konfirmasi penerimaan dikirim dari wallet mahasiswa baru, rantai hash bukti cocok, uji `NotBorrower` menghasilkan tx status 0. Setelah server di-restart, akun yang sama tetap login dengan wallet yang sama. Pengiriman email Brevo nyata belum diuji.

## Demo lewat HTTPS

Server menolak POST jika header `Origin` tidak dikenal, untuk mencegah situs lain mengirim permintaan atas nama sesi login (CSRF). Lewat Cloudflare Tunnel atau Caddy, browser mengirim `Origin: https://domain`, sehingga tanpa pengaturan tambahan login gagal dengan pesan **Origin tidak diizinkan**.

Isi `LABPASS_ALLOWED_ORIGIN` dengan **satu** origin HTTPS persis, misalnya `https://labpass-demo.southeastasia.cloudapp.azure.com`. Aturannya:

- Hanya origin itu yang ditambahkan. Aturan lama mode lokal tetap: permintaan tanpa `Origin` dan `http://<host>` tetap diterima.
- Server menolak start jika nilainya tidak aman: wildcard `*`, `http://`, path, query, user/password, atau beberapa origin dipisah koma.
- Pada mode publik (`LABPASS_PUBLIC=1`) variabel ini diabaikan dengan peringatan; mode publik tetap hanya memakai `LABPASS_PUBLIC_ORIGIN`.

Teruji di `test/origin.test.js` dan dengan curl yang meniru permintaan lewat proxy (`Host` dan `Origin` domain HTTPS): tanpa variabel ini login ditolak 403, dengan variabel ini login berhasil, origin lain tetap 403. Belum diuji lewat Cloudflare Tunnel atau Caddy sungguhan.

Perhatian untuk mode demo yang bisa diakses dari internet: akun dummy dengan kata sandi `demo123` ikut aktif, cookie belum diberi flag `Secure`, dan semua permintaan terlihat berasal dari IP proxy sehingga batas percobaan login per IP berlaku bersama. Nyalakan hanya selama demo. Untuk layanan yang dibuka lebih lama, gunakan mode publik pada [PANDUAN-HOSTING.md](PANDUAN-HOSTING.md).

## Keterbatasan dan rencana lanjutan

- **Kunci custodial.** Setiap akun punya wallet sendiri, tetapi semua kunci dibentuk dari seed yang dipegang backend. Kontrak membuktikan wallet mana yang bertindak, bukan bahwa orangnya sendiri yang menekan tombol. Rencana: wallet milik pengguna (misalnya MetaMask) untuk tanda tangan konfirmasi.
- **Ganache.** Chain berjalan di dalam proses backend (Ganache 7.9.2). Consensys mengumumkan penghentian pengembangan Truffle dan Ganache pada 2023. Rencana: pindah ke Hardhat atau Foundry untuk node lokal dan pengujian kontrak, lalu ke testnet publik. JSON-RPC Ganache sengaja tidak dibuka, sehingga Remix tidak bisa membaca chain aplikasi; uji Remix memakai Remix VM terpisah.
- **Belum ada uji beban.** Semua pengujian memakai satu server dan beberapa akun. Kapasitas pengguna bersamaan dan kebutuhan RAM belum diukur.
- **Belum ada wallet milik pengguna**, SSO kampus, reset password, maupun verifikasi status mahasiswa aktif.
- **Data dummy.** Akun dummy, unit alat, dan nomor inventaris adalah data simulasi, bukan data resmi ITB. Hasil wawancara atau observasi lab tidak berasal dari kode ini.
- Satu instance backend; sesi dan rate limit disimpan di memori dan hilang saat restart.


## Revisi notifikasi dan registrasi staf

Baca [PANDUAN-REVISI.md](PANDUAN-REVISI.md) sebelum instalasi atau deployment.
