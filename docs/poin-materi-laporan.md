# Poin-Poin Materi Bahan Laporan Proyek EcoSort

Dokumen ini disusun terstruktur mengikuti kerangka umum laporan akademik (Bab I–VI) agar mudah disesuaikan dengan Daftar Isi laporan kelompok. Seluruh fakta teknis diambil langsung dari repositori proyek; bagian yang bergantung pada notebook pelatihan Colab ditandai **`[PERLU DILENGKAPI]`**.

---

## BAB I — PENDAHULUAN

### 1.1 Latar Belakang
- Pemilahan sampah rumah tangga sering terkendala kurangnya pemahaman masyarakat dalam membedakan jenis sampah (`Organik`, `Plastik`, `Kertas`).
- Diperlukan media edukasi interaktif yang tidak hanya memberi tahu kategori sampah dari foto, tetapi juga menyediakan panduan pemilahan dan bentuk apresiasi/koleksi digital yang terverifikasi.
- **EcoSort (Tema P6)** menggabungkan **Kecerdasan Buatan (AI)** untuk klasifikasi otomatis dan **Blockchain (ERC-1155)** untuk penerbitan kartu edukasi digital berbasis kuota terbatas dan anti-duplikasi.

### 1.2 Rumusan Masalah
- Bagaimana mendeteksi dan mengklasifikasikan foto sampah ke dalam 3 kelas (`Organik`, `Plastik`, `Kertas`) secara cepat di CPU serta menangani kondisi gambar yang tidak dikenali?
- Bagaimana menghasilkan penjelasan edukatif (pengertian, cara memilah, dampak lingkungan) secara dinamis dan tetap berjalan bila layanan LLM gagal/timeout?
- Bagaimana memastikan kartu edukasi digital memiliki bukti kepemilikan on-chain, kuota edisi terbatas, anti-duplikasi gambar, dan tidak dapat diperjualbelikan?

### 1.3 Tujuan Proyek
- Membangun aplikasi web edukasi pemilahan sampah (*end-to-end*) tanpa framework/build step di sisi frontend.
- Mengintegrasikan deteksi objek **YOLOv8**, klasifikasi **CNN MobileNetV2**, dan penjelasan **Gemini LLM** melalui backend **FastAPI**.
- Menerapkan smart contract **ERC-1155 (`EcoSortCards1155.sol`)** di jaringan **Ethereum Sepolia** lengkap dengan penyimpanan terdesentralisasi **IPFS (Pinata)**.

### 1.4 Batasan Masalah
- Kategori sampah dibatasi pada **3 kelas**: `Organik`, `Plastik`, dan `Kertas`.
- Unggahan gambar dibatasi format **JPEG/PNG** maksimal **5 MB**.
- Smart contract berjalan pada jaringan uji (**Ethereum Sepolia Testnet**), bukan mainnet produksi.
- Fungsi `distribute` (distribusi massal oleh kurator) baru tersedia dan teruji pada level smart contract, belum tersedia tombol antarmukanya di frontend.

---

## BAB II — LANDASAN TEORI / TINJAUAN TEKNOLOGI

- **Deteksi Objek (YOLOv8 / Ultralytics):** Model *single-stage object detector* untuk melokalisasi objek sampah dalam bentuk koordinat *bounding box* `[x1, y1, x2, y2]` beserta label dan *confidence score*.
- **Klasifikasi Citra (CNN MobileNetV2 & Transfer Learning):** Arsitektur jaringan saraf konvolusional ringan yang memanfaatkan bobot *transfer learning* dan *head classifier* `Dropout(0.3) -> Linear(1280, 3)` dengan aktivasi `softmax`.
- **Large Language Model (Gemini API):** Model bahasa untuk menghasilkan penjelasan edukatif berbahasa Indonesia dalam format JSON terstruktur (`description`, `sorting_guide`, `impact`).
- **Blockchain Ethereum & Standar ERC-1155:** Standar token semi-fungible yang memungkinkan satu smart contract mengelola banyak jenis kartu (`tokenId`) dengan banyak edisi terbatas (`maxSupply`), termasuk fitur *Soulbound* (non-transferable).
- **IPFS (InterPlanetary File System) & Pinata:** Sistem penyimpanan file terdistribusi menggunakan *Content Identifier* (`CID`) agar gambar dan metadata JSON tidak perlu disimpan on-chain yang mahal biaya gasnya.
- **FastAPI & Web3 (`ethers.js` v6):** FastAPI sebagai REST API Python asinkron dengan validasi Pydantic; `ethers.js` + MetaMask sebagai jembatan komunikasi browser ke smart contract.

---

## BAB III — ANALISIS DAN PERANCANGAN SISTEM

### 3.1 Arsitektur Umum Sistem
- **Frontend (`frontend/`):** 9 halaman statis (`index`, `klasifikasi`, `hasil`, `review`, `galeri`, `kartu`, `metadata`, `mint`, `wallet`) menggunakan `sessionStorage` untuk transfer data antar-halaman dan `IndexedDB` (`EcoSortDB`, store `cards`) untuk penyimpanan lokal persisten.
- **Backend AI (`ai/api/`):** Server FastAPI (`main.py`) pada port `8000` dengan 3 endpoint utama (`POST /api/classify`, `POST /api/ipfs/upload`, `GET /health`), CORS terkonfigurasi, serta mode simulasi (`USE_MOCK_AI=true`) untuk pengembangan.
- **Model AI (`ai/models/`):** Dua berkas model terlatih (`yolo_waste.pt` ~5,49 MB dan `cnn_waste.pt` ~9,14 MB).
- **Blockchain (`blockchain/`):** Kontrak `EcoSortCards1155.sol` di Sepolia (`0x01394711F880738ecb509a4dAde9EA96435CD414`, `DEPLOY_BLOCK: 12114322`).

### 3.2 Alur Kerja Sistem (*End-to-End Flow*)
1. **Upload Foto (`klasifikasi.html`):** Validasi tipe (JPEG/PNG) & ukuran (<= 5 MB), simpan ke `sessionStorage`.
2. **Inferensi AI & Penjelasan (`hasil.html` -> `POST /api/classify`):** Resize sisi terpanjang maks 1280 px → YOLO + MobileNetV2 → aturan keputusan → Gemini LLM (atau fallback statis) → tampilkan bounding box & skor.
3. **Kurasi (`review.html`):** Form otomatis terisi hasil AI; verifikasi wallet kurator via `isCurator()`; persetujuan menyimpan kartu ke `IndexedDB` (`status: "Disetujui"`).
4. **Metadata & IPFS (`metadata.html` -> `POST /api/ipfs/upload`):** Tentukan kuota edisi (`1–1000`, default `50`) → susun JSON standar ERC-1155 → unggah gambar & metadata ke Pinata → dapat `imageCid` dan `metadataCid`.
5. **Penerbitan & Pencetakan (`mint.html`):**
   - Kurator memanggil `createCard(category, maxSupply, imageHash, uri)` → dapat `tokenId`.
   - Pengguna memanggil `mintEdition(tokenId)` → cetak 1 edisi ke wallet (1 edisi per wallet per kartu).
6. **Galeri, Preview, & Wallet (`galeri.html`, `kartu.html`, `wallet.html`):** Pantau status on-chain, sisa kuota (`remaining / maxSupply`), unduh PNG kartu, lihat **Koleksi Saya** (`balanceOfBatch`), dan **Riwayat Transaksi** (`EditionMinted`).

### 3.3 Perancangan Aturan Keputusan AI (`services/decision.py`)
- Ambang batas bawaan: `YOLO_THRESHOLD = 0.5`, `CNN_THRESHOLD = 0.8`.
- Jika *confidence* YOLO teratas `>= 0.5` → gunakan kelas YOLO.
- Jika tidak, periksa *confidence* CNN `>= 0.8` → gunakan kelas CNN.
- Jika keduanya di bawah ambang batas → kategori `"Tidak dikenali"` (`confidence` = nilai tertinggi yang ada) dan kurator wajib menentukan kategori secara manual.
- Flag `agreement`: `true` bila kelas YOLO teratas sama dengan CNN, `false` bila berbeda, dan `null` bila YOLO tidak mendeteksi kotak apa pun.

### 3.4 Perancangan Smart Contract (`EcoSortCards1155.sol`)
- **Struktur Data (`struct Card`):** `category`, `maxSupply`, `minted`, `imageHash` (`bytes32` SHA-256), `uri` (`ipfs://<metadataCid>`), `active`.
- **Keamanan & Aturan Bisnis:**
  - `onlyOwner`: `setCuratorStatus`, `setCardActive`.
  - `onlyCurator`: `createCard`, `distribute`.
  - `usedImageHash`: mencegah satu gambar diterbitkan ulang (`ImageHashUsed`).
  - `nonReentrant` & `_hasMinted[to][tokenId]`: mencegah *reentrancy* dan pencetakan ganda per wallet (`AlreadyMinted`).
  - Override `_update()`: memblokir seluruh transfer antar-wallet (`SoulboundTransfer`), hanya mengizinkan mint (`from == 0`) dan burn (`to == 0`).

---

## BAB IV — IMPLEMENTASI SISTEM

### 4.1 Implementasi Modul AI & Pelatihan
- **`[PERLU DILENGKAPI]`** Sumber dataset (TACO / TrashNet / Roboflow Universe), jumlah total & distribusi gambar per kelas, serta teknik augmentasi/anotasi kotak YOLO semi-otomatis.
- **Layanan Deteksi (`ai/api/services/detector.py`):** Lazy singleton memuat `yolo_waste.pt`, memprediksi di CPU (`conf >= 0.05`), mengurutkan menurun, mengambil maks 10 deteksi.
- **Layanan Klasifikasi (`ai/api/services/classifier.py`):** Lazy singleton memuat `cnn_waste.pt` (`weights_only=True` dengan fallback `False`), praproses RGB → `Resize((224, 224))` tanpa crop → `ToTensor` → `Normalize(mean, std)`, inferensi `eval()` + `torch.no_grad()` di CPU.

### 4.2 Implementasi Backend FastAPI (`ai/api/`)
- **Validasi & Keamanan (`routers/classify.py`, `routers/ipfs.py`):** Verifikasi konten gambar via `PIL.Image.verify()`, penghitungan `image_hash` (`0x` + SHA-256), penyekalaan ulang koordinat `bbox` ke piksel gambar asli, serta penanganan error `503 MODEL_NOT_LOADED` bila file model hilang.
- **Penjelasan LLM (`services/explainer.py`):** Panggil Gemini (`generateContent`) dengan batas waktu **8 detik** (`httpx.AsyncClient`). Bila gagal/timeout/key kosong, otomatis fallback ke template statis; untuk kategori `"Tidak dikenali"`, panggilan LLM dilewati sepenuhnya.
- **Pinata IPFS (`services/pinata.py`):** Upload gambar ke `pinFileToIPFS`, sisipkan `ipfs://<imageCid>` ke JSON metadata, lalu upload JSON ke `pinJSONToIPFS` (timeout 30 detik, error `502 IPFS_FAILED`).

### 4.3 Implementasi Smart Contract & Otomasi Deploy (`blockchain/`)
- Kontrak `EcoSortCards1155.sol` (Solidity `^0.8.24`, OpenZeppelin `ERC1155`, `Ownable`, `ReentrancyGuard`).
- Skrip `scripts/deploy.js`: deploy ke Sepolia, mendaftarkan deployer sebagai kurator, serta otomatis menghasilkan `frontend/js/contract-abi.js` dan memperbarui `CONTRACT_ADDRESS` di `frontend/js/config.js`.

### 4.4 Implementasi Frontend (`frontend/`)
- **Visualisasi Bbox (`hasil.js`):** Fungsi `drawBoxes()` menghitung rasio `object-fit: contain` dan offset layar agar kotak deteksi akurat di berbagai resolusi.
- **Penyimpanan & Sinkronisasi (`galeri-storage.js`, `galeri.js`, `kartu.js`):** Event `ecosort:approved` → simpan ke `EcoSortDB` → feedback `ecosort:saved`. Unduh preview kartu PNG menggunakan `html2canvas` (`scale: 3`).
- **Integrasi Web3 (`web3.js`, `mint.js`, `wallet.js`):**
  - Read via `JsonRpcProvider` Sepolia (`staticNetwork: true`) sehingga status kuota & koleksi terbaca tanpa harus pindah jaringan wallet.
  - Write via `BrowserProvider` MetaMask dengan `ensureSepolia()`.
  - Pemulihan `ImageHashUsed` otomatis melalui `findTokenIdByImageHash()`.
  - Pemindaian riwayat `EditionMinted` memakai multi-RPC fallback (`LOG_RPCS`), penanganan rate-limit HTTP `429` (jeda 60 detik), jeda antar-potongan 150 ms, dan cache lokal `ecosortHistory` di `localStorage`.

---

## BAB V — PENGUJIAN DAN EVALUASI

### 5.1 Pengujian Smart Contract (Hardhat)
- Berkas uji: `blockchain/test/EcoSortCards.test.js` berisi **29 skenario uji (`it(...)`)** yang mencakup:
  - Hak akses `createCard` & `distribute` (kurator vs non-kurator), `setCuratorStatus` & `setCardActive` (owner vs non-owner).
  - Validasi kategori, `maxSupply` (0 dan > 1000 ditolak), `imageHash` ganda ditolak.
  - Alur `mintEdition`, `balanceOf`, `remaining`, penolakan mint ganda per wallet, penolakan saat kuota habis, penolakan saat kartu nonaktif.
  - Penolakan `safeTransferFrom` dan `safeBatchTransferFrom` (*soulbound*).
  - Verifikasi seluruh event (`CardCreated`, `EditionMinted`, `CuratorUpdated`, `CardActiveChanged`) dan `uri()`.
- **`[PERLU DILENGKAPI]`** Jalankan `npx hardhat test` di `blockchain/` dan sertakan tangkapan layar/log hasil terbaru.

### 5.2 Pengujian Backend API (`pytest`)
- Total **32 test lulus (`32 passed` dalam 15,39 detik)** di `ai/api/tests/`:
  - `test_classify.py` (11 test): validasi JPEG/PNG, penolakan non-gambar/korup/`> 5 MB` (`413`), skema JSON, determinisme mock, SHA-256, fallback penjelasan.
  - `test_cors.py` (3 test): verifikasi origin yang diizinkan dan ditolak.
  - `test_health.py` (2 test): respons `/health` dan `mock_mode`.
  - `test_ipfs.py` (6 test): upload mock, validasi gambar & JSON metadata, penolakan `IPFS_FAILED` tanpa `PINATA_JWT`.
  - `test_real_ai.py` (10 test): 6 unit test murni `decide_suggestion`, penanganan `503 MODEL_NOT_LOADED` & `health`, rescaling `bbox` dengan model di-mock, jaminan `"Tidak dikenali"` tidak memanggil LLM, dan `test_real_models_load_and_infer`.

### 5.3 Pengujian Model Nyata di CPU (`ai/models/`)
- **Kelas Terbaca:** YOLO `{0: 'Organik', 1: 'Plastik', 2: 'Kertas'}`; CNN `['Organik', 'Plastik', 'Kertas']` (`img_size: 224`).
- **Benchmark Kecepatan CPU (gambar `640×480` RGB):**
  - Waktu muat awal kedua model (sekali saat inisialisasi): `10.261,5 ms`.
  - Waktu inferensi per gambar: YOLO `193,7 ms` + CNN `43,8 ms` = **Total `237,5 ms`**.
- **Metrik Evaluasi Pelatihan (`[PERLU DILENGKAPI]`):** Akurasi, Precision, Recall, F1-score, mAP@0.5, mAP@0.5:0.95, dan *Confusion Matrix* dari notebook Google Colab (`ai/training/results/`).

### 5.4 Uji Skenario End-to-End (Sepolia + Pinata + Gemini)
- **`[PERLU DILENGKAPI]`** Dokumentasikan hasil pengujian langsung (tangkapan layar halaman aplikasi + tautan transaksi Sepolia Etherscan) untuk alur: Upload foto sampah nyata → Klasifikasi AI + Gemini → Review Kurator → Upload Pinata (`imageCid` & `metadataCid`) → `createCard` → `mintEdition` → Koleksi & Riwayat di `wallet.html`.

### 5.5 Evaluasi & Keterbatasan Sistem
1. **Anotasi Kotak YOLO Semi-Otomatis:** Ketepatan *bounding box* pada objek bertumpuk atau latar ramai masih terbatas.
2. **Data Uji Sejenis Data Latih:** Perlu evaluasi tambahan pada foto dunia nyata dengan variasi pencahayaan dan sudut kamera beragam.
3. **Ketergantungan RPC Publik Sepolia:** Pemindaian riwayat transaksi bergantung pada ketersediaan node RPC publik (diatasi sebagian lewat multi-RPC fallback dan cache `localStorage`).
4. **Variasi Generatif LLM:** Redaksi penjelasan Gemini dapat sedikit berbeda antar-panggilan.
5. **Lingkungan Uji & Fitur Belum Ber-UI:** Kontrak masih di testnet Sepolia dan fungsi `distribute` belum memiliki tombol di frontend.

---

## BAB VI — PENUTUP

### 6.1 Kesimpulan
- Sistem EcoSort berhasil mengintegrasikan AI (YOLOv8, MobileNetV2, Gemini LLM) dan Blockchain (ERC-1155 soulbound di Ethereum Sepolia + IPFS Pinata) ke dalam satu alur aplikasi web edukasi pemilahan sampah.
- Aturan keputusan bertingkat (`YOLO >= 0.5`, `CNN >= 0.8`, atau `"Tidak dikenali"`) serta peran kurator on-chain memastikan kualitas data sebelum kartu diterbitkan ke blockchain.
- Pengujian otomatis pada backend (`32` test `pytest`) dan kontrak (`29` skenario Hardhat) memastikan validasi, aturan bisnis, dan penanganan kegagalan berjalan tanpa crash.

### 6.2 Saran Pengembangan Lanjutan
1. Menambahkan antarmuka web (form input daftar alamat wallet) untuk memanggil fungsi `distribute` secara massal oleh kurator.
2. Memperluas kategori sampah (misalnya logam, kaca, B3) dan memperbanyak data latih dengan anotasi manual penuh.
3. Menggunakan layanan indexer event (seperti The Graph) atau RPC khusus agar pembacaan riwayat transaksi lebih cepat dan stabil di skala besar.
4. Melakukan audit keamanan dan deployment ke jaringan mainnet/Layer-2 apabila sistem akan digunakan secara publik.
