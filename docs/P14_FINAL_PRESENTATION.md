# P14 — Final Presentation

**Meno — Aplikasi Membaca Kitab Suci yang Tenang (Offline-First + Supabase Cloud Sync)**

Dokumen ini disiapkan sebagai panduan presentasi akhir. Bahasa dibuat sederhana agar mudah disampaikan saat demo. Semua klaim teknis mengacu pada repository dan bukti yang tersedia.

> Catatan kejujuran: aplikasi sudah diuji secara otomatis, diuji manual oleh pengembang, dan **diuji UAT bersama 2 partisipan keluarga (adik pengembang)**—keduanya memahami aplikasi dengan baik dengan masukan fitur pencarian (*search*) kitab/pasal, sedangkan UAT eksternal skala lebih luas belum terdokumentasi. Jangan mengklaim jumlah penguji di luar bukti tersebut.

---

## 1. Masalah dan Pengguna Sasaran

### Masalah nyata

Banyak orang ingin membaca Kitab Suci secara rutin, tetapi sering berhenti karena:

- tidak tahu harus melanjutkan dari mana;
- aplikasi terasa ramai dan menekan;
- koneksi internet tidak selalu tersedia;
- progres bacaan mudah hilang atau tidak terlihat;
- lupa waktu untuk membaca.

### Pengguna sasaran

1. **Pembaca yang ingin kembali membaca** setelah lama berhenti.
2. **Pembaca baru** yang membutuhkan struktur kitab dan pasal yang jelas.

### Cara Meno menjawab masalah

Meno menyediakan:

- reader Kitab Suci yang tersimpan lokal;
- lanjut membaca dari posisi terakhir;
- penanda pasal selesai dan progres yang terlihat;
- Ayat Harian offline;
- Pasal Acak untuk memulai tanpa banyak memilih;
- pengingat harian;
- kunci aplikasi untuk privasi;
- lencana dan pohon kebiasaan sebagai motivasi ringan.

Prinsipnya: **satu pasal saja sudah cukup**, dan semua data penting tetap di perangkat.

---

## 2. Fitur yang Selesai

### Target awal

Target MVP awal adalah:

- Bible Reader dengan navigasi kitab dan pasal;
- progres bacaan yang tersimpan di perangkat.

### Realisasi

| Fitur | Status implementasi | Catatan |
|---|---|---|
| Bible Reader berbasis SQLite | Selesai | 66 kitab dan 1.189 pasal divalidasi dari database ILT3 lokal |
| Progres bacaan | Selesai | Pasal selesai, hari membaca, dan posisi terakhir |
| Ayat Harian offline | Selesai | Dipilih dari database lokal berdasarkan tanggal |
| Pasal Acak | Selesai | Tombol dan deteksi kocokan perangkat |
| Pengingat harian | Selesai | Notifikasi lokal berulang dengan waktu pilihan |
| Kunci aplikasi | Selesai | Biometrik/PIN perangkat dan grace period 10 menit |
| Haptik/getaran | Selesai | Getaran singkat saat pasal baru ditandai selesai |
| Lencana dan progres | Selesai | 9 lencana dan 6 tahap pohon kebiasaan |
| Akun pengguna (Online + Lokal) | Selesai | Daftar & masuk sinkron ke tabel `users` Supabase (dengan fallback cache lokal) |
| Catatan Refleksi (Online CRUD) | Selesai | `GET`, `POST`, `PATCH`, `DELETE` ke tabel `reading_notes` Supabase + picker Kitab/Pasal/Ayat dari ILT3 & cache offline |
| Highlight dan favorit ayat | Fitur tambahan | Tersimpan di SQLite lokal |
| Target bacaan harian | Fitur tambahan | Target dan catatan komitmen |
| Spotlight onboarding | Fitur tambahan | Tur singkat di Home dan Progress |

### Yang perlu disampaikan dengan jujur

- Implementasi tidak otomatis berarti semua fitur sudah diuji di perangkat fisik terbaru.
- Bukti perangkat fisik yang tersimpan sebagian besar adalah startup dan beberapa tangkapan layar historis.
- UAT awal dilakukan bersama 2 partisipan keluarga (adik pengembang); UAT eksternal skala lebih luas belum terdokumentasi.

---

## 3. Arsitektur Aplikasi

### Diagram arsitektur

```mermaid
flowchart TD
    A[Layar dan navigasi<br/>src/app] --> B[Komponen UI<br/>src/components]
    A --> C[Context React<br/>src/data]
    A --> D[Layanan perangkat<br/>src/services]

    C --> E[Aturan domain<br/>src/domain]
    C --> F[Repository<br/>src/data]
    F --> E
    F --> G[SQL Driver<br/>src/data/sqlDriver.ts]
    G --> H[(meno.db<br/>data aplikasi)]

    F --> I[Repository Bible]
    I --> J[(ilt3<br/>database Bible read-only)]

    D --> K[Biometrik, notifikasi,<br/>sensor, getaran]
```

### Navigasi

Meno memakai **Expo Router** dengan navigasi berbasis file:

- tab **Baca** untuk Home;
- tab **Kemajuan** untuk progres dan lencana;
- halaman reader untuk membaca pasal;
- halaman pengaturan untuk target, pengingat, kunci aplikasi, dan akun.

### Logika aplikasi

- **Screen** menampilkan UI dan menerima interaksi pengguna.
- **Context** menyimpan state aplikasi, misalnya progres dan status kunci.
- **Repository** menjalankan operasi data.
- **Domain** berisi aturan murni, seperti validasi target dan perhitungan lencana.
- **Services** menangani kemampuan perangkat seperti notifikasi dan sensor.

### Database lokal dan cloud (Supabase)

Meno memakai kombinasi **SQLite lokal** dan **Supabase PostgreSQL Cloud**:

1. **`ilt3` (SQLite Lokal)** — database Bible read-only (66 kitab, 1.189 pasal).
2. **`meno.db` (SQLite Lokal)** — database aplikasi untuk progres, target, pengaturan, highlight, favorit, sesi akun, dan `reading_notes_cache`.
3. **`Supabase` (PostgreSQL Cloud via REST API)** — backend online untuk tabel `reading_notes` (CRUD `GET`, `POST`, `PATCH`, `DELETE`) dan tabel `users` (Sign Up & Login online).

### Alur data sederhana

```text
Offline-first: Layar → Context → Repository → SQLite (ilt3 / meno.db)
Online API:    Layar → Repository & Validasi → apiClient (fetch) → Supabase REST API (/rest/v1/*)
```

Contoh: saat pengguna menambah, mengubah, atau menghapus Catatan Refleksi, aplikasi mengirim request `POST`/`PATCH`/`DELETE` ke Supabase lalu menyinkronkan ke cache lokal `reading_notes_cache` di `meno.db`. Jika koneksi internet terputus, aplikasi otomatis *fallback* membaca cache lokal.

---

## 4. Demo Langsung

### Persiapan sebelum presentasi

- Gunakan perangkat Android ARM64 yang sudah terpasang build demo.
- Pastikan database ILT3 ada di dalam build.
- Periksa izin notifikasi.
- Periksa kunci aplikasi dan biometrik/PIN perangkat.
- Siapkan akun demo. **Jangan membuat akun baru saat demo**, karena pendaftaran akun baru menghapus data progres pengguna sebelumnya.
- Jangan menggunakan emulator x86_64 karena Issue #13 masih terbuka.

### Skenario utama — dari awal sampai hasil terlihat

**Langkah 1 — Buka aplikasi**

- Jika diminta, masuk dengan akun demo lokal.
- Jika App Lock aktif, buka dengan biometrik atau PIN perangkat.
- **Hasil yang diharapkan:** Home Meno tampil.

**Langkah 2 — Tunjukkan Home**

- Tunjukkan kartu “Lanjutkan membaca”, Ayat Harian, target harian, dan Pasal Acak.
- **Hasil yang diharapkan:** semua informasi utama terlihat dalam satu layar.

**Langkah 3 — Pilih kitab dan pasal**

- Tekan “Pilih kitab”.
- Pilih satu kitab, lalu pilih pasal.
- **Hasil yang diharapkan:** reader menampilkan ayat dari database ILT3 lokal.

**Langkah 4 — Tandai ayat dan favorit**

- Ketuk satu ayat untuk highlight.
- Ketuk ikon bintang untuk favorit.
- **Hasil yang diharapkan:** ayat berubah status dan jumlah ayat terbaca tampil.

**Langkah 5 — Tandai pasal selesai**

- Tekan “Tandai selesai”.
- **Hasil yang diharapkan:** muncul konfirmasi, getaran singkat, dan status pasal berubah.

**Langkah 6 — Lihat progres**

- Buka tab “Kemajuan”.
- **Hasil yang diharapkan:** jumlah pasal selesai, hari membaca, pohon kebiasaan, dan lencana diperbarui.

**Langkah 7 — Tunjukkan fitur pendukung**

- Buka “Pasal Acak”, lalu tekan “Acak Pasal”.
- Atau kocok perangkat untuk memilih pasal.
- Buka Pengaturan untuk menunjukkan target, pengingat, dan kunci aplikasi.

### Skenario input tidak valid — target bacaan

Ini adalah skenario kegagalan yang didukung UI dan mudah ditunjukkan:

1. Buka **Pengaturan**.
2. Pada form target bacaan, isi target dengan `3.5` atau isi catatan kurang dari 5 karakter.
3. Tekan simpan.
4. **Hasil yang diharapkan:** form menampilkan pesan validasi, misalnya target harus angka 1–50 atau catatan minimal 5 karakter. Data tidak tersimpan.
5. Perbaiki input menjadi angka bulat yang valid dan catatan yang cukup.
6. **Hasil yang diharapkan:** target berhasil disimpan.

### Fallback saat demo

| Jika gagal | Tindakan |
|---|---|
| Prompt biometrik tidak muncul | Gunakan PIN/pola perangkat, atau lewati segmen App Lock dan jelaskan bahwa fitur membutuhkan kredensial perangkat |
| Notifikasi tidak muncul saat diuji | Tunjukkan bahwa jadwal berhasil disimpan, lalu jelaskan bahwa izin notifikasi perlu aktif di pengaturan Android |
| Kocokan tidak terdeteksi | Gunakan tombol “Acak Pasal” sebagai jalur utama |
| Ayat Harian gagal dimuat | Lanjut ke reader; jelaskan bahwa Ayat Harian membaca database lokal yang sama |
| Aplikasi lambat atau perlu restart | Gunakan build yang sudah terpasang; jangan membangun ulang APK saat demo |

---

## 5. Pengujian dan UAT

### Metode pengujian

1. **Unit dan component test otomatis** dengan Jest dan `jest-expo`.
2. **Pemeriksaan statis** dengan TypeScript dan ESLint.
3. **CI GitHub Actions** untuk test, type check, dan lint.
4. **Uji manual pengembang** di Expo Go dan perangkat Android.
5. **UAT awal (2 partisipan keluarga — adik pengembang)** — sudah dilakukan; UAT eksternal di luar keluarga belum terdokumentasi.

### Bukti otomatis

- Repository memiliki **36 file test** pada HEAD terbaru.
- Hasil lengkap terbaru: **36 suite / 350 test lulus / 0 gagal / 0 dilewati** (termasuk 6+ unit test API wajib: model valid, model invalid, API `GET/POST/PATCH/DELETE` sukses, data kosong, HTTP gagal, JSON rusak, dan *offline fallback*).
- CI terbaru: **GitHub Actions** pada commit `581abf4` (`tsc --noEmit`, `npm run lint`, `npm test`), status **success**.
- Build Android di CI **dilewati** karena database ILT3 tidak tersedia di checkout publik.

### Hasil UAT (2 Partisipan — Adik Pengembang)

- **Partisipan:** 2 orang (adik-adik pengembang).
- **Pemahaman aplikasi:** Keduanya berhasil memahami konsep, tujuan, dan alur penggunaan aplikasi Meno dengan baik.
- **Masukan (input) perbaikan:** Penambahan/penyempurnaan fitur pencarian (*search*) pada pencarian kitab atau pasal agar lebih cepat ditemukan.
- **Hasil lainnya:** Seluruh alur dan fitur lain yang dicoba dinilai aman dan berjalan lancar.

### Bukti manual pengembang

- Smoke test Expo Go di emulator Android: Home, membuka pasal, menandai selesai, membatalkan tanda, membuka Progress, dan progres tetap ada setelah aplikasi dihentikan lalu dibuka lagi.
- Startup APK ARM64 versi sebelumnya pada perangkat fisik RMX2103: aplikasi terpasang, terbuka, inisialisasi SQLite berhasil, dan tidak ada crash aplikasi pada log startup.
- Screenshot historis tersedia untuk Home, reader, random chapter, library, progress, settings, dan kegagalan SQLite x86_64.
- Bukti perangkat fisik tersebut bersifat startup dan tidak membuktikan seluruh fitur pada build terbaru.

### Bukti visual layar aplikasi (build terbaru)

| Layar | Bukti Screenshot | Keterangan |
|---|---|---|
| Beranda (Home) | ![Beranda Meno](evidence/latest-app/01-home.png) | Salam personal, kartu Lanjutkan membaca, Ayat Harian ILT3 offline |
| Beranda (Target & Fitur) | ![Beranda Bawah](evidence/latest-app/02-home-lower.png) | Kartu Target Harian di Beranda, Pasal Acak, Perjalananmu |
| Pilih Kitab | ![Pilih Kitab](evidence/latest-app/06-library.png) | Pencarian kitab dan daftar 66 kitab (PL & PB) |
| Reader (ILT3 + Dibaca & ★) | ![Reader Titus 3](evidence/latest-app/03-reader.png) | Teks ILT3 lokal, header pindah kitab (`Titus 3 ⌄`), status Dibaca & tombol ★ Favorit |
| Pasal Acak | ![Pasal Acak](evidence/latest-app/07-random-chapter.png) | Halaman Pasal Acak dengan pemilihan pasal lokal |
| Kemajuan & Pohon | ![Kemajuan](evidence/latest-app/04-progress.png) | Pohon Kebiasaan (Tunas Mula), progres pertumbuhan, dan ring pasal selesai |
| Pengaturan & Target | ![Pengaturan](evidence/latest-app/05-settings.png) | Form Target Bacaan & Komitmen serta Pengingat Harian |
| Temuan Issue #13 (x86_64) | ![Error x86_64](evidence/android/02-x86_64-storage-error.png) | Layar error terkelola saat SQLite gagal di emulator x86_64 |

### Temuan dan perbaikan penting

| Temuan | Perbaikan | Status |
|---|---|---|
| Izin notifikasi menyimpan `canAskAgain` lama | Ambil status setelah prompt | Selesai, Issue #3 |
| Form target memicu error lint | Hapus update state yang berlebihan | Selesai, Issue #4 |
| Navigasi Ayat Harian memakai ID kitab eksternal | Normalisasi ID dan validasi tujuan | Selesai, Issue #16 |
| Validasi target menerima `3.5` dan catatan terlalu panjang | Validasi bilangan bulat 1–50 dan catatan 5–200 karakter | Selesai, Issue #17 |
| APK x86_64 kehilangan library SQLite | Build dibatasi ARM64 | Mitigasi; Issue #13 masih terbuka |

### Temuan yang masih terbuka dan dampaknya

- **Issue #13:** emulator x86_64 dapat gagal membuka database. Dampak: gunakan perangkat ARM64 untuk demo.
- **Issue #5:** hak distribusi database ILT3 belum dipastikan. Dampak: database tidak boleh dibagikan sembarangan.
- **Issue #6–#10:** verifikasi perangkat untuk SQLite restart, notifikasi, shake, biometrik, dan aksesibilitas masih perlu dilengkapi.
- **Web:** driver localStorage hanya mendukung progres, bukan seluruh fitur. Dampak: demo dilakukan di Android.
- **UAT:** UAT awal sudah dilakukan dengan 2 adik pengembang (memahami aplikasi dengan baik; masukan fitur *search* kitab/pasal; sisanya aman), namun UAT eksternal di luar lingkup keluarga belum terdokumentasi. Dampak: presentasi harus tetap membedakan uji otomatis, uji pengembang, UAT keluarga, dan UAT eksternal.

---

## 6. Rencana Slide Presentasi (9 slide)

### Slide 1 — Judul

**Meno: Membaca Kitab Suci dengan Tenang, Offline, dan Terarah**

**Catatan pembicara:**
“Selamat pagi. Saya akan memperkenalkan Meno, aplikasi Android untuk membantu kebiasaan membaca Kitab Suci secara sederhana dan offline.”

### Slide 2 — Masalah dan Pengguna

Isi: kesulitan melanjutkan bacaan, aplikasi terlalu ramai, koneksi tidak stabil, progres tidak terlihat.

**Catatan pembicara:**
“Meno ditujukan untuk pembaca yang ingin kembali membaca dan pembaca baru yang membutuhkan struktur yang jelas.”

### Slide 3 — Solusi dan Fitur Utama

Isi: reader Bible, progres, Ayat Harian offline, Pasal Acak.

**Catatan pembicara:**
“Fitur utamanya adalah membaca dari database lokal, lalu menandai pasal selesai agar progres terlihat.”

### Slide 4 — Fitur Tambahan & Integrasi Online

Isi: akun online (`users`), catatan refleksi online (`reading_notes` CRUD), highlight, favorit, target harian, onboarding, pengingat, kunci aplikasi, lencana.

**Catatan pembicara:**
“Selain fitur membaca offline, Meno terhubung ke Supabase REST API untuk Sign Up/Login dan Catatan Refleksi (`GET`, `POST`, `PATCH`, `DELETE`) lengkap dengan cache lokal saat offline.”

### Slide 5 — Arsitektur & Database (Lokal + Supabase)

Isi: diagram alur, penjelasan dua database lokal (`ilt3`, `meno.db`) dan database cloud **Supabase** (`reading_notes`, `users`).

**Catatan pembicara:**
“Aplikasi memakai Expo Router dengan arsitektur hybrid. Data Alkitab dan progres tersimpan di SQLite lokal (`ilt3` & `meno.db`), sedangkan Catatan Refleksi dan akun terhubung ke PostgreSQL Supabase melalui REST API.”

### Slide 6 — Demo Langsung

Isi: alur Home → pilih kitab → baca → highlight/favorit → tandai selesai → Progress.

**Catatan pembicara:**
“Saya akan menunjukkan satu perjalanan pengguna dari membuka aplikasi sampai progres terlihat.”

### Slide 7 — Demo Input Tidak Valid

Isi: target `3.5` atau catatan terlalu pendek ditolak.

**Catatan pembicara:**
“Aplikasi tidak hanya menampilkan happy path. Validasi mencegah data target yang tidak masuk akal.”

### Slide 8 — Pengujian

Isi: Jest, TypeScript, lint, CI, uji manual, status UAT.

**Catatan pembicara:**
“Pengujian otomatis dan uji manual pengembang sudah lengkap. Untuk UAT, saya sudah mengujinya bersama 2 adik saya: keduanya berhasil memahami aplikasi Meno dengan baik, dengan masukan adanya fitur search untuk pencarian kitab atau pasal, dan bagian lainnya aman.”

### Slide 9 — Temuan, Keterbatasan, dan Penutup

Isi: perbaikan #3, #4, #16, #17; Issue #13; pembelajaran.

**Catatan pembicara:**
“Proyek ini mengajarkan bahwa fitur selesai belum cukup; validasi, pengujian, dan kejujuran tentang keterbatasan sama pentingnya.”

---

## 7. Penutup

Meno menunjukkan bahwa aplikasi mobile yang sederhana dapat menyelesaikan masalah nyata jika fitur, penyimpanan lokal, dan alur pengguna dirancang dengan jelas. Target utama—membaca Kitab Suci dan menyimpan progres—sudah diimplementasikan. Fitur tambahan memperkuat pengalaman tanpa mengubah prinsip utama: **offline, lokal, dan tidak menekan pengguna.**

Terima kasih.
