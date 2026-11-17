# SPEC: EcoSort (P6) — Edukasi Pemilahan Sampah, AI + Blockchain

Letakkan file ini di `docs/spec.md` pada workspace. Dokumen ini adalah **sumber kebenaran**. Jika ada ambigu atau konflik, tanyakan dulu, jangan berasumsi.

## 1. Kondisi Frontend Saat Ini (sudah ada, jangan dibuat ulang)

Frontend `EcoSort` adalah **HTML/CSS/JS statis (vanilla), tanpa framework dan tanpa build step**. Pertahankan gaya dan struktur ini.

| Halaman | JS | Fungsi sekarang | Yang harus diubah |
|---|---|---|---|
| `index.html` | `main.js` | Landing page | Tidak ada |
| `klasifikasi.html` | `klasifikasi.js` | Upload gambar (JPG/PNG, maks 5 MB), simpan ke `sessionStorage` | Tidak ada |
| `hasil.html` | `hasil.js` | Tampil gambar, prediksi masih "Menunggu Backend" | **Panggil API AI**, tampilkan label, confidence, bounding box, penjelasan |
| `review.html` | `review.js` | Form kurator: kategori final, deskripsi, panduan, catatan; status "Demo disetujui" | **Prefill dari AI**, ganti status demo menjadi status nyata, batasi akses kurator |
| `galeri.html` | `galeri.js`, `galeri-storage.js` | Galeri kartu dari IndexedDB `EcoSortDB` / store `cards` | Tampilkan status on-chain (tokenId, sisa kuota) |
| `kartu.html` | `kartu.js` | Kartu digital + unduh PNG (html2canvas) | Tampilkan tokenId dan edisi bila sudah ada |
| `metadata.html` | `metadata.js` | Susun JSON metadata, unduh, upload IPFS ke `/api/ipfs/upload` | **Perbaiki bug** (lihat 9), sambungkan ke backend |
| `mint.html` | `mint.js` | Connect MetaMask, **simulasi** mint (`DEMO-<timestamp>`) | **Ganti simulasi dengan transaksi ERC-1155 sungguhan** |
| `wallet.html` | `wallet.js` | Connect/disconnect MetaMask, tampil alamat dan jaringan | Tambah saldo koleksi dan riwayat event |

Kategori final (nilai radio di `review.html`): `Organik`, `Plastik`, `Kertas`. Seluruh sistem memakai **3 kelas ini**.

## 2. Keputusan Desain (final)

- Frontend tetap vanilla JS. Library blockchain: **ethers v6 via CDN** (UMD, versi dipatok), tanpa npm di frontend.
- Satu **kartu edukasi** = satu `tokenId` ERC-1155 unik dengan **kuota edisi** (`maxSupply`). Pengguna mencetak (mint) satu edisi per kartu.
- **Kurator** (wallet yang terdaftar di kontrak) membuat kartu setelah mereview hasil AI. Karena itu **tidak perlu signature EIP-712 dari backend**; kontrol ada pada peran kurator on-chain. Rancangan lama (poin, lencana, `signer.py`) **dibatalkan**.
- Backend **stateless** (tanpa database). Galeri tetap di IndexedDB browser; bukti kepemilikan ada on-chain.
- Jaringan: **Ethereum Sepolia** (chainId `0xaa36a7`, sudah ada di `getNetworkName`).
- Metadata dan gambar disimpan di **IPFS (Pinata)**, diunggah lewat backend agar API key tidak bocor ke browser.

## 3. Arsitektur dan Alur

```
[Frontend statis] --POST /api/classify--> [ai/api FastAPI: YOLO + CNN + LLM]
       |--POST /api/ipfs/upload--------> [ai/api -> Pinata IPFS]
       |--tx createCard / mintEdition--> [blockchain: ERC-1155 @ Sepolia]
       |<-- balanceOf / event / uri ------|
```

1. **Upload** (`klasifikasi.html`) -> gambar di `sessionStorage`.
2. **Hasil** (`hasil.html`) -> `POST /api/classify` -> tampil label, confidence, bbox, penjelasan LLM.
3. **Review** (`review.html`) -> kurator (wallet kurator) memeriksa. Kategori, deskripsi, dan panduan **terisi otomatis dari AI** dan bisa diedit. Setujui -> simpan ke IndexedDB (galeri).
4. **Metadata** (`metadata.html`) -> susun JSON -> `POST /api/ipfs/upload` -> dapat `imageCid` dan `metadataCid`.
5. **Mint** (`mint.html`):
   - Kurator memanggil `createCard(category, maxSupply, imageHash, uri)` -> `tokenId` baru, event `CardCreated`.
   - Pengguna memanggil `mintEdition(tokenId)` -> event `EditionMinted`.
6. **Wallet/Galeri** -> baca `balanceOfBatch` dan event untuk saldo koleksi dan riwayat.

## 4. Struktur Folder (workspace = folder `EcoSort`)

Frontend yang ada dipindahkan ke `frontend/` tanpa mengubah path relatifnya (aman, semua `css/`, `js/`, `assets/` ikut pindah).

```
EcoSort/
│
├── frontend/                        ══ PENGHUBUNG ══ (file yang sudah ada)
│   ├── index.html, klasifikasi.html, hasil.html, review.html,
│   │   galeri.html, kartu.html, metadata.html, mint.html, wallet.html
│   ├── css/ (style.css, hasil.css, ... )
│   ├── js/
│   │   ├── (file yang sudah ada)
│   │   ├── config.js                # BARU: API_BASE, CONTRACT_ADDRESS, CHAIN_ID, CURATOR_NOTE
│   │   ├── web3.js                  # BARU: modul bersama (provider, kontrak, switch Sepolia, helper)
│   │   ├── contract-abi.js          # BARU: ABI hasil kompilasi (disalin dari blockchain/)
│   │   └── api.js                   # BARU: helper fetch ke backend
│   └── assets/
│
├── ai/                              ══ DOMAIN AI ══
│   ├── training/
│   │   ├── notebooks/               # 01_dataset, 02_train_yolo, 03_train_cnn, 04_evaluate
│   │   ├── dataset.yaml
│   │   └── results/                 # mAP, confusion matrix, grafik
│   ├── models/                      # yolo_waste.pt, cnn_waste.pt
│   └── api/                         # FastAPI
│       ├── main.py, config.py, schemas.py
│       ├── routers/                 # classify.py, ipfs.py, health.py
│       ├── services/                # detector.py, classifier.py, explainer.py, pinata.py
│       ├── tests/
│       ├── requirements.txt
│       └── .env.example
│
├── blockchain/                      ══ DOMAIN BLOCKCHAIN ══
│   ├── contracts/EcoSortCards1155.sol
│   ├── scripts/deploy.js            # deploy + tulis ABI/alamat ke frontend/js
│   ├── test/EcoSortCards.test.js
│   ├── hardhat.config.js, package.json
│   └── .env.example
│
├── docs/ (spec.md, demo-script.md)
├── sample-images/                   # 5-10 foto sampah untuk demo
├── .gitignore, README.md
```

## 5. Spesifikasi AI

- **Kelas (3)**: `organik`, `plastik`, `kertas`. Di API dan UI ditulis `Organik`, `Plastik`, `Kertas` (sama dengan radio di `review.html`).
- **YOLO** (Ultralytics YOLOv8n/v11n): deteksi objek + bounding box + confidence.
- **CNN** (MobileNetV2 atau ResNet18, transfer learning): klasifikasi seluruh gambar. Ini model yang disebut "CNN" di `hasil.html`.
- **Keputusan akhir**: pakai kelas YOLO dengan confidence tertinggi. Jika YOLO tidak mendeteksi apa pun dan CNN >= 0.8, pakai CNN. Jika keduanya < 0.5, kategori `Tidak dikenali` (kurator wajib memilih manual). Sertakan flag `agreement` bila YOLO dan CNN sepakat.
- **Dataset**: TACO, TrashNet, atau Roboflow Universe, dipetakan ke 3 kelas (catat pemetaan di `dataset.yaml`).
- **Evaluasi** (untuk laporan): mAP@0.5, mAP@0.5:0.95, precision, recall, confusion matrix, perbandingan YOLO vs CNN.
- **LLM** (Gemini): hasilkan JSON `{description, sorting_guide, impact}` Bahasa Indonesia, maks 120 kata total, ramah pelajar. Timeout 8 detik. Jika gagal, pakai **template statis** per kategori.
- **Mode MOCK**: `USE_MOCK_AI=true` mengembalikan prediksi palsu yang deterministik (berdasarkan hash gambar) supaya frontend bisa dikerjakan sebelum model selesai dilatih.

## 6. Spesifikasi API (base URL `http://localhost:8000`, CORS izinkan origin frontend)

Error: `{ "error": { "code": "...", "message": "..." } }`. Kode: `INVALID_IMAGE`, `IMAGE_TOO_LARGE` (413), `IPFS_FAILED`, `INTERNAL`. Batas gambar 5 MB, JPEG/PNG (sama dengan `klasifikasi.js`).

### POST /api/classify
`multipart/form-data`: `image`.
```json
{
  "mock": false,
  "image_hash": "0x<sha256>",
  "detections": [
    { "label": "Plastik", "confidence": 0.91, "bbox": [x1, y1, x2, y2] }
  ],
  "classifier": { "label": "Plastik", "confidence": 0.88,
                  "scores": { "Organik": 0.03, "Plastik": 0.88, "Kertas": 0.09 } },
  "suggestion": { "category": "Plastik", "confidence": 0.91, "agreement": true },
  "explanation": { "source": "llm", "description": "...", "sorting_guide": "...", "impact": "..." },
  "models": { "detector": "yolov8n", "classifier": "mobilenetv2" }
}
```
`bbox` dalam piksel gambar asli. `explanation.source` bernilai `llm` atau `fallback`.

### POST /api/ipfs/upload
`multipart/form-data`: `image` (blob), `metadata` (string JSON). Backend mengunggah gambar ke Pinata, mengisi `image` pada metadata menjadi `ipfs://<imageCid>`, lalu mengunggah metadata.
Respons: `{ "imageCid": "...", "metadataCid": "..." }` (nama field **harus persis** karena `metadata.js` sudah memakainya).

### GET /health
`{ "status": "ok", "model_loaded": true, "mock_mode": false }`

## 7. Spesifikasi Smart Contract `EcoSortCards1155.sol`

Solidity ^0.8.20, OpenZeppelin (`ERC1155`, `Ownable`, `ReentrancyGuard`).

State:
- `uint256 public nextTokenId = 1`
- `struct Card { uint8 category; uint256 maxSupply; uint256 minted; bytes32 imageHash; string uri; bool active; }`
- `mapping(uint256 => Card) public cards`
- `mapping(address => bool) public curators`
- `mapping(bytes32 => bool) public usedImageHash` (satu gambar hanya boleh jadi satu kartu)
- `category`: 0 = Organik, 1 = Plastik, 2 = Kertas

Fungsi:
- `createCard(uint8 category, uint256 maxSupply, bytes32 imageHash, string uri) returns (uint256 tokenId)`: hanya kurator. `maxSupply` 1-1000, imageHash belum dipakai.
- `mintEdition(uint256 tokenId)`: siapa pun. Syarat: kartu aktif, `minted < maxSupply`, **satu edisi per wallet per kartu**.
- `distribute(uint256 tokenId, address[] recipients)`: hanya kurator (distribusi ke banyak wallet, tetap menghormati kuota dan satu-per-wallet).
- `setCuratorStatus(address, bool)`, `setCardActive(uint256, bool)`: hanya owner.
- `uri(uint256 tokenId)`: mengembalikan `cards[tokenId].uri` (bentuk `ipfs://<metadataCid>`).
- View: `remaining(tokenId)`, `isCurator(address)`.
- **Kartu non-transferable** (soulbound): transfer antar wallet di-revert, mint tetap boleh.

Event:
- `CardCreated(uint256 indexed tokenId, uint8 category, uint256 maxSupply, bytes32 imageHash, string uri, address indexed curator)`
- `EditionMinted(uint256 indexed tokenId, address indexed to, uint256 editionNumber)`
- `CuratorUpdated(address indexed account, bool status)`
- `CardActiveChanged(uint256 indexed tokenId, bool active)`

Test Hardhat wajib: createCard oleh kurator dan non-kurator, imageHash ganda, mint sukses, saldo `balanceOf`, kuota habis, mint ganda per wallet, distribusi, transfer ditolak, kartu nonaktif, semua event ter-emit dengan argumen benar.

Deploy: `scripts/deploy.js` ke Sepolia, daftarkan deployer sebagai kurator, lalu tulis alamat dan ABI ke `frontend/js/config.js` dan `frontend/js/contract-abi.js`.

## 8. Metadata Token (dibuat `metadata.js`, standar ERC-1155)

```json
{
  "name": "EcoSort - Plastik",
  "description": "<deskripsi> Panduan pemilahan: <panduan>",
  "image": "ipfs://<imageCid>",
  "external_url": "",
  "attributes": [
    { "trait_type": "Waste Category", "value": "Plastik" },
    { "trait_type": "Sorting Guide", "value": "..." },
    { "trait_type": "Curator Status", "value": "Disetujui" },
    { "trait_type": "Edition Size", "value": 50 }
  ]
}
```
`uri` pada kontrak diisi `ipfs://<metadataCid>`. Frontend menampilkan gambar lewat gateway publik (mis. `https://ipfs.io/ipfs/<cid>`).

## 9. Perubahan Frontend (checklist)

1. **Pindahkan** semua file ke `frontend/`. Tambah `js/config.js`, `js/web3.js`, `js/contract-abi.js`, `js/api.js`.
2. **Muat ethers v6** via `<script>` CDN dengan versi dipatok, hanya di halaman yang membutuhkan (`mint`, `wallet`, `galeri`, `kartu`, `review`).
3. **hasil.html/js**: ganti blok "Menunggu Backend" dengan hasil nyata; gambar bbox di atas `<canvas>` yang ditumpuk pada gambar; tampilkan penjelasan LLM; simpan hasil AI ke `sessionStorage` (`ecosortAI`); tombol "Lanjut ke Review". Tangani loading dan error (backend mati, gambar invalid).
4. **review.js**: prefill kategori (radio), `wasteDescription`, `sortingGuide` dari `ecosortAI`. Ganti status `"Demo disetujui"` menjadi `"Disetujui"` **di semua file yang membandingkannya** (`review.js`, `galeri-storage.js`, `metadata.js`, `mint.js`, `kartu.js`). Hanya wallet kurator yang boleh menyetujui (cek `isCurator`); non-kurator melihat pesan jelas.
5. **metadata.js — perbaiki bug**: bagian bawah file memakai `generateButton` dan `generatedMetadata` yang tidak pernah didefinisikan (di atas variabelnya `metadataObject`). Satukan ke `metadataObject`, hapus referensi `generateButton`. Setelah upload sukses simpan `imageCid`, `metadataCid` ke kartu di IndexedDB. Ganti URL upload menjadi `API_BASE + "/api/ipfs/upload"`.
6. **mint.js**: ganti `simulateMinting()` dengan alur: pastikan jaringan Sepolia (minta switch bila salah) -> kurator: `createCard` jika kartu belum punya `tokenId` -> pengguna: `mintEdition(tokenId)` -> tunggu receipt -> simpan `tokenId`, `txHash` ke IndexedDB (ganti field `demoMint`) -> tampilkan tautan Etherscan. Tampilkan status: menunggu wallet, pending, sukses, gagal (pesan terjemahan untuk revert umum: kuota habis, sudah punya, bukan kurator).
7. **wallet.js**: tambah bagian "Koleksi Saya" (`balanceOfBatch` untuk token 1..`nextTokenId-1`) dan "Riwayat" (`queryFilter` event `EditionMinted` untuk wallet). Tombol switch ke Sepolia.
8. **galeri/kartu**: tampilkan badge `tokenId`, sisa kuota (`remaining`), dan tautan Etherscan bila sudah on-chain.
9. Nilai konfigurasi hanya di `config.js`. Jangan hardcode alamat kontrak atau URL API di file lain.
10. UI tetap berbahasa Indonesia dan mengikuti gaya CSS yang ada.

Hal yang dipertahankan: `sessionStorage` untuk alur antar halaman (`ecosortImage`, `ecosortFileName`, `ecosortReview`, `ecosortSelectedCard`), IndexedDB `EcoSortDB` store `cards`.

## 10. Environment Variables

`ai/api/.env.example`
```
GEMINI_API_KEY=
LLM_MODEL=
PINATA_JWT=
USE_MOCK_AI=true
YOLO_MODEL_PATH=../models/yolo_waste.pt
CNN_MODEL_PATH=../models/cnn_waste.pt
FRONTEND_ORIGIN=http://127.0.0.1:5500,http://localhost:5500
```
`blockchain/.env.example`
```
SEPOLIA_RPC_URL=
DEPLOYER_PRIVATE_KEY=     # wallet testnet saja
ETHERSCAN_API_KEY=
```
`frontend/js/config.js` (bukan rahasia):
```js
window.ECOSORT_CONFIG = {
  API_BASE: "http://localhost:8000",
  CHAIN_ID_HEX: "0xaa36a7",
  CONTRACT_ADDRESS: "",
  IPFS_GATEWAY: "https://ipfs.io/ipfs/"
};
```
Jangan pernah commit `.env`. Jalankan frontend dengan server statis lokal (mis. `npx serve frontend` atau Live Server), bukan membuka file langsung, agar MetaMask dan kamera bekerja.

## 11. Skenario Demo

1. Siapkan 2 wallet Sepolia (kurator dan pengguna) dengan ETH faucet.
2. Upload foto dari `sample-images/` -> hasil AI (bbox + penjelasan).
3. Wallet kurator: review, setujui, upload IPFS, `createCard` (kuota misalnya 5).
4. Wallet pengguna: mint edisi -> saldo bertambah, event terlihat di Wallet.
5. Coba mint kedua kali -> ditolak. Habiskan kuota -> ditolak. Coba transfer -> ditolak.
6. Tunjukkan tokenId dan metadata di Etherscan dan IPFS, serta hasil evaluasi model.

## 12. Urutan Pembangunan

Tahap 5 (latih model) boleh paralel dengan tahap 2-4 karena backend memakai mode MOCK.

| Tahap | Pekerjaan | Pelaksana |
|---|---|---|
| 0 | Akun, wallet, API key, tools | Manusia |
| 1 | Pindah frontend ke `frontend/`, scaffold folder lain, `.gitignore`, README | Antigravity (Prompt 0) |
| 2 | `blockchain/`: kontrak, test, deploy Sepolia | Antigravity (Prompt 1) + manusia (deploy, isi `.env`) |
| 3 | `ai/api/` mode MOCK, endpoint classify dan ipfs, test | Antigravity (Prompt 2) |
| 4 | Sambungkan frontend (bagian 9) | Antigravity (Prompt 3) |
| 5 | `ai/training/`: dataset, latih YOLO + CNN, evaluasi | Manusia (Colab) |
| 6 | Pasang model asli, `USE_MOCK_AI=false` | Antigravity + manusia |
| 7 | Uji end-to-end, demo, laporan | Antigravity (Prompt 4) + manusia |

## 13. Definition of Done

- Alur Upload -> AI -> Review -> IPFS -> createCard -> mint berjalan di Sepolia.
- Semua test kontrak dan backend lulus.
- Tidak ada `DEMO-`/simulasi tersisa di kode, dan tidak ada secret di repo.
- README menjelaskan cara menjalankan frontend, backend, dan deploy kontrak.
- Laporan evaluasi model ada di `ai/training/results/`.

---

# LAMPIRAN: Prompt untuk Antigravity (kirim satu per satu)

**Prompt 0**
> Baca `docs/spec.md` sepenuhnya, itu sumber kebenaran. Workspace ini berisi frontend statis EcoSort (vanilla HTML/CSS/JS). Kerjakan HANYA Tahap 1: pindahkan semua file frontend yang ada ke `frontend/` tanpa mengubah isi dan path relatifnya, buat folder `ai/` dan `blockchain/` sesuai bagian 4, tambahkan `.env.example`, `.gitignore` (abaikan `.env`, `node_modules`, `*.pt`, `__pycache__`), dan README awal. Jangan mengubah logika frontend. Jika ada yang ambigu, tanyakan dulu.

**Prompt 1 (blockchain)**
> Kerjakan Tahap 2 di `blockchain/`: implementasikan `EcoSortCards1155.sol` sesuai bagian 7 spec, lengkap dengan test Hardhat seperti daftar di spec. Jalankan test dan perbaiki sampai lulus. Buat `deploy.js` untuk Sepolia yang menulis alamat dan ABI ke `frontend/js/config.js` dan `frontend/js/contract-abi.js`. Jangan mengubah folder lain selain dua file tersebut.

**Prompt 2 (AI API)**
> Kerjakan Tahap 3 di `ai/api/`: FastAPI sesuai bagian 5 dan 6 spec, dengan `USE_MOCK_AI=true` sebagai default. Implementasikan `/api/classify`, `/api/ipfs/upload` (Pinata), `/health`, fallback template LLM, validasi gambar, CORS, dan pytest. Respons harus sesuai skema di spec persis. Jangan mengubah folder lain.

**Prompt 3 (frontend)**
> Kerjakan Tahap 4 di `frontend/` mengikuti checklist bagian 9 spec satu per satu: config/web3/api helper, `hasil`, `review`, `metadata` (termasuk perbaikan bug), `mint`, `wallet`, `galeri`, `kartu`. Pertahankan gaya CSS dan struktur yang ada, tanpa framework dan build step. Setelah selesai, laporkan daftar file yang diubah dan hal yang belum bisa diuji.

**Prompt 4 (integrasi)**
> Jalankan frontend, backend, dan kontrak, lalu uji skenario demo bagian 11 spec. Laporkan bug, perbaiki, dan finalisasi README.

**Tahap AI (manusia, Colab)**
> Di `ai/training/`, buat notebook YOLO dan CNN sesuai bagian 5 spec dengan evaluasi lengkap. Setelah `yolo_waste.pt` dan `cnn_waste.pt` ada di `ai/models/`, implementasikan `detector.py` dan `classifier.py` sungguhan dan set `USE_MOCK_AI=false`.
