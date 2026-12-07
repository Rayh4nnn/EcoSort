# Bagian 3: Frontend (Antarmuka Web, Alur Pengguna, & Penyimpanan Browser)

**Target Pembicara:** Pembicara 3 | **Durasi:** 6 menit paparan + 2 menit demo langsung  
**Batas Topik:** Halaman dan alur pengguna (`index`, `klasifikasi`, `hasil`, `review`, `galeri`, `kartu`, `metadata`, `mint`, `wallet`), peran pengguna vs kurator, `sessionStorage` & `IndexedDB`, pemanggilan API (`api.js`), tampilan status MetaMask & error ramah, serta keadaan kosong/gagal. *(Logika kontrak & Web3 dijelaskan oleh pembicara Blockchain).*

---

## 0. Lembar Fakta Cepat

| Item | Nilai / Keterangan |
|---|---|
| **Teknologi** | Vanilla HTML5, CSS3, JavaScript ES6 (tanpa framework & tanpa build step) |
| **Jumlah Halaman** | 9 halaman (`index`, `klasifikasi`, `hasil`, `review`, `galeri`, `kartu`, `metadata`, `mint`, `wallet`) |
| **Library Eksternal (CDN)** | `ethers@6.13.4` UMD (halaman Web3), `html2canvas` (unduh PNG di `kartu.html`) |
| **Penyimpanan Sementara** | `sessionStorage` (`ecosortImage`, `ecosortFileName`, `ecosortAI`, `ecosortAIFor`, `ecosortReview`, `ecosortSelectedCard`) |
| **Penyimpanan Lokal Permanen** | `IndexedDB` (`EcoSortDB` versi 1, object store `"cards"`, `keyPath: "id"`) |
| **Helper API Backend** | `frontend/js/api.js` (`window.EcoSortAPI`, timeout `45000 ms`) |
| **Batasan Upload UI** | JPEG / PNG, maksimal `5 MB` (`klasifikasi.js`) |
| **Tema CSS** | Palet hijau EcoSort (`#269653`, `#247a3d`), responsif mobile, `[hidden] { display: none !important; }` di `style.css` |

---

## 1. Peran Bagian Ini dalam Sistem

Bagian Frontend adalah **wajah sekaligus pemandu alur kerja** EcoSort di browser. Tanpa memerlukan proses kompilasi atau framework berat, sembilan halaman HTML/CSS/JS menuntun pengguna dari mengunggah foto sampah, melihat kotak deteksi AI dan penjelasan edukatif, melalui gerbang kurasi oleh dompet kurator, menyimpan kartu ke database lokal browser, hingga mengunggah ke IPFS dan berinteraksi dengan blockchain Sepolia.

---

## 2. Poin Utama yang Wajib Disampaikan

1. **Arsitektur Tanpa Framework (Vanilla JS):** Memudahkan pemeliharaan, langsung dijalankan dengan server statis (`Live Server` / `npx serve`), dan memisahkan modul `config.js`, `api.js`, `web3.js`, serta skrip per halaman.
2. **Alur 9 Halaman yang Terstruktur:** Dari `klasifikasi.html` → `hasil.html` → `review.html` → `galeri.html` / `kartu.html` → `metadata.html` → `mint.html` → `wallet.html`.
3. **Penyimpanan Dua Lapis di Browser:** `sessionStorage` membawa data gambar dan hasil AI antar-halaman dalam satu sesi tab, sedangkan `IndexedDB` (`EcoSortDB`) menyimpan daftar kartu yang disetujui secara persisten di browser.
4. **Visualisasi Hasil AI (`hasil.js`):** Fungsi `drawBoxes()` menghitung skala `object-fit: contain` secara dinamis agar kotak deteksi YOLO tetap pas di atas gambar meski ukuran layar berubah.
5. **Gerbang Peran Kurator (`review.js`):** Form review otomatis terisi dari rekomendasi AI (`applyAiDataToForm`), tetapi tombol **Kurasi Disetujui** hanya aktif jika wallet MetaMask yang terhubung terdaftar sebagai kurator on-chain.
6. **Komunikasi Aman ke Backend (`api.js`):** Mengirim `FormData` gambar dengan batas waktu 45 detik, lalu menerjemahkan error jaringan, timeout, atau kode error API menjadi pesan Bahasa Indonesia yang jelas.
7. **Penanganan Keadaan Kosong & Gagal:** Setiap halaman memiliki tampilan *empty state* (misalnya di `kartu.html`: *"Belum ada kartu dipilih. Pilih kartu dari Galeri."*), tombol *Coba lagi*, serta peringatan jika status wallet/jaringan belum sesuai.

---

## 3. Penjelasan Teknis Bertahap

### 3.1 Alur Halaman & Pembagian Peran Pengguna vs Kurator
- **Pengguna Umum:**
  - Mengunggah foto di `klasifikasi.html` (`klasifikasi.js`: validasi tipe JPEG/PNG & ukuran maks 5 MB; menghapus sisa `sessionStorage` alur sebelumnya saat foto baru diunggah).
  - Melihat hasil AI di `hasil.html`, melihat koleksi umum di `galeri.html` & `kartu.html` (termasuk unduh PNG kartu), mencetak edisi di `mint.html`, dan memantau koleksi pribadi di `wallet.html`.
- **Kurator:**
  - Di `review.html` (`review.js`), kurator menghubungkan MetaMask. Sistem memeriksa hak kurator secara otomatis melalui `EcoSortWeb3.getAccount()` dan `isCurator()`. Non-kurator tetap dapat melihat halaman, tetapi tidak bisa menekan **Kurasi Disetujui**.
  - Setelah disetujui, kurator melanjutkan ke `metadata.html` (menentukan **Kuota Edisi** 1–1000 dan upload IPFS) lalu ke `mint.html` untuk menerbitkan kartu baru ke kontrak *(detail transaksi kontrak dijelaskan oleh pembicara Blockchain)*.

### 3.2 Penyimpanan Browser (`sessionStorage` & `IndexedDB`)
- **`sessionStorage` (Jembatan Antar-Halaman):**
  - `ecosortImage` (Data URL gambar) dan `ecosortFileName` disimpan oleh `klasifikasi.js`.
  - `hasil.js` menyimpan respons backend ke `ecosortAI` beserta tanda tangan gambar `ecosortAIFor` (`fileName:length`), sehingga `review.js` (`initAiRecommendation`) hanya mengisi form jika gambar cocok.
  - `galeri.js` menyimpan kartu yang diklik ke `ecosortSelectedCard` untuk dibuka di `kartu.html`, `metadata.html`, atau `mint.html`.
- **`IndexedDB` (`EcoSortDB`, Store `cards`):**
  - Saat kurator menekan **Kurasi Disetujui** di `review.js`, dikirim event kustom `ecosort:approved`.
  - `galeri-storage.js` (`handleApproved`) menangkap event tersebut, membuka `EcoSortDB` versi 1 dengan `onupgradeneeded` (membuat store `cards` dengan `keyPath: "id"`), menyimpan objek kartu (`status: "Disetujui"`), lalu membalas event `ecosort:saved` atau `ecosort:save-failed`.
  - Seluruh halaman yang mengakses `EcoSortDB` (`galeri.js`, `galeri-storage.js`, `metadata.js`, `mint.js`, `wallet.js`) memakai pola `onupgradeneeded` yang identik agar tidak terjadi `NotFoundError` terlepas dari halaman mana yang dibuka lebih dulu.

### 3.3 Pemanggilan API & Visualisasi Hasil (`api.js`, `hasil.js`)
- `frontend/js/api.js` membungkus `fetch` dengan `AbortController` (`TIMEOUT_MS = 45000`), menyediakan `EcoSortAPI.classify(blob, fileName)`, `EcoSortAPI.uploadToIPFS(blob, metadataObject, fileName)`, dan `EcoSortAPI.health()`.
- Di `hasil.js`:
  - Menampilkan status *loading*, lalu merender kotak deteksi YOLO di `#boxLayer` melalui `drawBoxes()` yang ikut menghitung rasio `Math.min(boxW / naturalW, boxH / naturalH)` karena gambar memakai `object-fit: contain`.
  - Menampilkan penanda jelas bila backend berjalan dalam mode simulasi (`data.mock === true`).

### 3.4 Status MetaMask, Error Ramah, & Keadaan Kosong
- Di `css/style.css`, aturan `[hidden] { display: none !important; }` memastikan blok status/error yang memakai atribut HTML `hidden` benar-benar tersembunyi meski elemen memakai `display: flex` atau `grid`.
- Setiap error kontrak atau jaringan diterjemahkan ke Bahasa Indonesia (misalnya `NotCurator`, `QuotaExceeded`, `AlreadyMinted`, `MODEL_NOT_LOADED`, `NETWORK`, `TIMEOUT`).
- Di `galeri.js`, kartu dikelompokkan berdasarkan status (`SUDAH TERBIT #<tokenId>` vs `MENUNGGU MINTING`) dengan filter kategori & status serta pembacaan kuota on-chain secara batch (5 kartu paralel).
- Di `kartu.js` dan `wallet.js`, kondisi belum ada kartu atau RPC bermasalah ditangani dengan pesan informatif dan tombol aksi (*Coba lagi* / *Pindah ke Sepolia*).

---

## 4. Alur Data di Browser (Frontend)

```mermaid
flowchart LR
    K["klasifikasi.html (Upload <=5MB)"] -->|"ecosortImage"| H["hasil.html (api.js -> /api/classify)"]
    H -->|"ecosortAI + ecosortAIFor"| R["review.html (Cek Kurator MetaMask)"]
    R -->|"Event ecosort:approved"| DB[("IndexedDB: EcoSortDB / cards")]
    DB --> G["galeri.html (Filter & Status On-Chain)"]
    G -->|"ecosortSelectedCard"| KA["kartu.html (Preview & Unduh PNG)"]
    DB --> M["metadata.html (Upload Pinata via api.js)"]
    M -->|"imageCid & metadataCid"| MI["mint.html (createCard / mintEdition)"]
    MI --> W["wallet.html (Koleksi & Riwayat)"]
```

---

## 5. Keputusan Desain dan Alasannya

| Keputusan | Alasan | Alternatif |
|---|---|---|
| **Vanilla HTML/CSS/JS tanpa bundler (React/Vite)** | Sesuai spesifikasi proyek agar ringan, mudah dibuka langsung lewat Live Server, dan tidak ada kompleksitas build step. | React/Vue + Vite (membutuhkan `node_modules` dan build pipeline terpisah untuk frontend). |
| **Menyimpan gambar kartu di `IndexedDB`, bukan `localStorage`** | `localStorage` memiliki batas ketat ~5 MB per origin dan cepat penuh oleh gambar Data URL; `IndexedDB` jauh lebih lega dan asinkron. | Mengunggah semua foto ke server database pusat (butuh backend database & autentikasi tambahan). |
| **Menggunakan `sessionStorage` dengan tanda tangan `ecosortAIFor`** | Mencegah hasil AI dari foto lama terbawa ke foto baru saat pengguna kembali ke `klasifikasi.html` dan mengunggah ulang gambar lain. | Menyimpan hasil AI di variabel memori JS (hilang saat pindah halaman HTML). |
| **Peringatan eksplisit jika IPFS memakai `mock: true`** | Mencegah kurator tidak sengaja menerbitkan CID palsu (`ipfsMock: true`) ke smart contract Sepolia. | Mengizinkan semua CID masuk ke transaksi kontrak. |

---

## 6. Bukti dan Hasil yang Dapat Diverifikasi

- **Seluruh Skrip JS Lolos Pemeriksaan Sintaks (`node --check`):** Tidak ada error sintaks pada `klasifikasi.js`, `hasil.js`, `review.js`, `galeri.js`, `galeri-storage.js`, `kartu.js`, `metadata.js`, `mint.js`, `wallet.js`, `web3.js`, `api.js`, dan `config.js`.
- **Konsistensi Skema & Keadaan Kosong:** Seluruh status kurasi lama (`"Demo disetujui"`) telah dibersihkan menjadi `"Disetujui"`, `galeri.js` menghitung kartu on-chain berdasarkan `card.tokenId`, dan seluruh pembukaan `EcoSortDB` memakai `onupgradeneeded` versi 1.
- **Tampilan Responsif:** Seluruh berkas CSS di `frontend/css/` memiliki *media query* untuk layar sempit (`<= 600px` / `<= 850px`).

---

## 7. Keterbatasan yang Diakui Secara Jujur

1. **Data Kurasi Lokal Terikat pada Browser:** Sebelum diterbitkan ke IPFS/blockchain, kartu di `IndexedDB` hanya tersimpan di browser perangkat tersebut (jika membuka dari browser/perangkat lain, kartu pra-minting tidak ikut terbawa).
2. **Belum Ada Tombol `distribute` di UI:** Halaman `mint.html` hanya menyediakan tombol penerbitan kartu (`createCard`) dan cetak edisi satuan (`mintEdition`), belum ada form distribusi massal ke banyak alamat.
3. **Memerlukan Server HTTP Lokal:** Halaman tidak boleh dibuka langsung dengan `file://` karena MetaMask (`window.ethereum`) dan modul penyimpanan memerlukan origin HTTP (`http://localhost` / `127.0.0.1`).

---

## 8. Kerangka Slide (7 Slide — ~6 Menit)

| Slide | Judul | Poin Ringkas (3–5 butir) | Saran Visual | Catatan Bicara (2–4 kalimat) |
|---|---|---|---|---|
| **1** | **Arsitektur Frontend Tanpa Framework** | • 9 halaman statis HTML/CSS/JS murni<br>• Tanpa build step, cukup Live Server / `npx serve`<br>• Modul bersama: `config.js`, `api.js`, `web3.js` | Peta 9 halaman & modul JS bersama | "Antarmuka EcoSort dibangun dengan HTML, CSS, dan JavaScript murni tanpa framework agar ringan dan mudah dijalankan langsung lewat server statis. Seluruh konfigurasi, pemanggilan API, dan koneksi Web3 dipisahkan ke modul bersama." |
| **2** | **Alur Upload & Visualisasi Hasil AI** | • `klasifikasi.html`: validasi JPEG/PNG maks 5 MB<br>• `api.js`: kirim gambar dengan timeout 45 detik<br>• `hasil.js`: `drawBoxes()` menyesuaikan `object-fit: contain` | Tangkapan layar `hasil.html` (`05-hasil-bbox-llm.png`) | "Pengguna memulai dari halaman Klasifikasi yang memvalidasi format dan ukuran file sebelum dikirim ke backend. Di halaman Hasil, fungsi drawBoxes menghitung skala gambar secara dinamis agar kotak deteksi YOLO tetap tepat di atas foto pada berbagai ukuran layar." |
| **3** | **Gerbang Kurasi & Peran Kurator** | • Form terisi otomatis dari `ecosortAI`<br>• Validasi tanda tangan gambar `ecosortAIFor`<br>• Hanya wallet kurator terdaftar yang boleh menyetujui | Tangkapan layar `review.html` (`06-review-curator.png`) | "Hasil AI tidak langsung masuk ke blockchain, melainkan melewati halaman Review. Di sini sistem mengecek dompet MetaMask pengguna; hanya kurator terdaftar yang tombol Kurasi Disetujuinya aktif." |
| **4** | **Penyimpanan Browser (`sessionStorage` & `IndexedDB`)** | • `sessionStorage`: bawa data aktif antar-halaman<br>• `IndexedDB` (`EcoSortDB`): simpan kartu persisten<br>• Event `ecosort:approved` → `galeri-storage.js` | Diagram aliran `sessionStorage` dan `IndexedDB` | "Untuk menghubungkan sembilan halaman HTML statis, kami memakai sessionStorage untuk data sementara dan IndexedDB untuk menyimpan daftar kartu yang disetujui secara persisten di browser." |
| **5** | **Galeri, Preview Kartu, & Persiapan IPFS** | • `galeri.html`: filter kategori & status (`SUDAH TERBIT` vs `MENUNGGU`)<br>• `kartu.html`: kuota real-time + unduh PNG (`html2canvas`)<br>• `metadata.html`: input kuota edisi & upload IPFS | Tangkapan layar `galeri.html` dan `kartu.html` | "Kartu yang disetujui masuk ke Galeri dan bisa dilihat detailnya di halaman Kartu lengkap dengan kuota on-chain dan fitur unduh PNG. Dari sana, kurator menyiapkan metadata ERC-1155 dan mengunggahnya ke IPFS di halaman Metadata." |
| **6** | **Penanganan Error & Keadaan Kosong** | • Pesan error ramah (API mati, bukan kurator, kuota habis)<br>• Keadaan kosong informatif di `kartu.html` & `galeri.html`<br>• Peringatan jaringan bila bukan Sepolia di `wallet.html` | Contoh tampilan error / *empty state* / *network warning* | "Setiap halaman dilengkapi penanganan kondisi kosong dan error yang ramah dalam Bahasa Indonesia. Jika jaringan MetaMask salah atau server AI mati, pengguna langsung mendapat arahan yang jelas bukan layar kosong." |
| **7** | **Keterbatasan Jujur & Demo Langsung** | • Data pra-minting tersimpan lokal per browser<br>• Belum ada UI untuk fungsi `distribute` massal<br>• Lanjut demo langsung: Hasil → Review → Galeri → Metadata | Transisi ke jendela browser Live Server | "Keterbatasan di sisi antarmuka adalah kartu yang belum diterbitkan masih tersimpan lokal di browser masing-masing dan belum ada tombol distribusi massal. Mari kita lihat alur antarmukanya secara langsung." |

---

## 9. Demo Bagian Ini (2 Menit)

1. **Langkah:**
   - Dari `hasil.html` (hasil klasifikasi Pembicara 2), klik **Lanjut ke Review**.
   - Di `review.html`, tunjukkan form yang sudah terisi otomatis oleh AI, lalu hubungkan MetaMask kurator dan klik **Kurasi Disetujui**.
   - Buka `galeri.html` untuk menunjukkan kartu baru tersimpan (`MENUNGGU MINTING`), klik kartu untuk membuka `kartu.html`, lalu buka `metadata.html`, atur kuota (misal `5`), dan klik **Upload ke IPFS**.
2. **Hasil yang Diharapkan:**
   - Notifikasi sukses kurasi muncul, kartu tampil di Galeri, dan di `metadata.html` muncul `imageCid` dan `metadataCid` asli dari Pinata (tanpa peringatan mock).
3. **Rencana Cadangan Jika Gagal:**
   - Jika upload Pinata lambat/gagal karena jaringan: tunjukkan tangkapan layar `06-review-curator.png` dan gunakan kartu yang sudah memiliki `metadataCid` di `IndexedDB` untuk lanjut ke demo Pembicara 1.

---

## 10. Pertanyaan yang Mungkin Diajukan Dosen & Jawabannya

1. **Mengapa tidak memakai React atau Next.js saja?**  
   Proyek dirancang tanpa build step agar siapa pun cukup menjalankan server statis sederhana tanpa instalasi bundler frontend, serta menjaga kode tetap fokus pada integrasi AI dan Web3.
2. **Apa perbedaan `sessionStorage` dan `IndexedDB` di aplikasi ini?**  
   `sessionStorage` dipakai sementara selama satu tab untuk mengoper foto dan hasil AI antar-halaman (`klasifikasi` → `hasil` → `review`), sedangkan `IndexedDB` menyimpan daftar kartu dan CID secara permanen di browser meski tab ditutup.
3. **Bagaimana `hasil.js` menggambar kotak YOLO agar tidak meleset?**  
   Gambar menggunakan CSS `object-fit: contain`. Fungsi `drawBoxes()` menghitung skala terkecil antara rasio lebar dan tinggi container terhadap ukuran asli gambar, lalu menghitung `offsetX` dan `offsetY` sebelum menempatkan kotak.
4. **Bagaimana jika pengguna membuka `review.html` langsung tanpa mengunggah gambar?**  
   Halaman menampilkan keadaan kosong pada preview gambar dan bagian Rekomendasi AI (`aiEmptyPlaceholder`), serta menonaktifkan tombol persetujuan bila data tidak lengkap.
5. **Bagaimana `review.js` memastikan non-kurator tidak bisa menyetujui kartu?**  
   `review.js` memanggil `EcoSortWeb3.isCurator(account)` ke kontrak Sepolia. Jika `false`, tombol **Kurasi Disetujui** tetap `disabled` dan kotak status menampilkan pesan penolakan yang jelas.
6. **Mengapa `metadata.html` memblokir minting bila `ipfsMock: true`?**  
   Karena CID simulasi tidak benar-benar ada di jaringan IPFS; jika dipaksa diterbitkan ke Sepolia, metadata kartu tidak akan bisa diakses publik.
7. **Bagaimana jika browser pengguna sudah pernah membuka `EcoSortDB` sebelum store `cards` dibuat?**  
   Seluruh file (`galeri.js`, `galeri-storage.js`, `metadata.js`, `mint.js`, `wallet.js`) membuka `EcoSortDB` versi 1 dengan `onupgradeneeded` yang memeriksa `!db.objectStoreNames.contains("cards")` sehingga store selalu dibuat otomatis.
8. **Apa yang terjadi bila pengguna mengunggah gambar baru di `klasifikasi.html`?**  
   `handleImage()` langsung menghapus kunci `ecosortSelectedCard`, `ecosortReview`, `ecosortAI`, dan `ecosortAIFor` dari `sessionStorage` agar data alur lama tidak tercampur.
9. **Bagaimana `kartu.html` menghasilkan file PNG untuk diunduh?**  
   Dengan bantuan library `html2canvas` yang merender elemen DOM `#digitalCard` dengan `scale: 3` menjadi data URL PNG lalu memicu unduhan otomatis.
10. **Mengapa ada aturan `[hidden] { display: none !important; }` di `style.css`?**  
    Agar elemen yang memiliki aturan CSS `display: flex` atau `display: grid` tetap benar-benar tersembunyi ketika atribut HTML `hidden` diaktifkan oleh JavaScript.

---

## 11. Glosarium Istilah

1. **DOM (Document Object Model):** Struktur elemen HTML di browser yang dimanipulasi oleh JavaScript.
2. **sessionStorage:** Penyimpanan browser sementara per tab yang terhapus saat tab ditutup.
3. **IndexedDB:** Database NoSQL bawaan browser yang mampu menyimpan data berukuran besar (termasuk gambar Data URL) secara persisten.
4. **localStorage:** Penyimpanan browser persisten berbasis key-value teks (dipakai menyimpan cadangan riwayat `ecosortHistory`).
5. **FormData:** Objek JavaScript untuk mengirim file (gambar) dan teks dalam format `multipart/form-data` ke backend.
6. **AbortController:** API browser untuk membatalkan permintaan `fetch` otomatis bila melewati batas waktu (*timeout* 45 detik).
7. **CustomEvent:** Mekanisme komunikasi antar-skrip di halaman yang sama (misalnya `ecosort:approved` dan `ecosort:saved`).
8. **CORS (Cross-Origin Resource Sharing):** Aturan keamanan browser saat frontend (port `5500`) memanggil backend (port `8000`).
9. **Empty State:** Tampilan khusus yang ramah ketika belum ada data yang dipilih atau tersimpan.
10. **html2canvas:** Library JavaScript untuk menangkap elemen HTML menjadi gambar canvas/PNG di browser.
