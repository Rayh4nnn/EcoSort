# EcoSort — Edukasi Pemilahan Sampah, AI + Blockchain

EcoSort adalah aplikasi edukasi pemilahan sampah yang menggabungkan:
- **Frontend statis** (vanilla HTML/CSS/JS) untuk antarmuka pengguna
- **AI Backend** (FastAPI + YOLOv8 + MobileNetV2 + Gemini LLM + Pinata IPFS) untuk klasifikasi gambar sampah
- **Smart Contract** (ERC-1155 Solidity, Sepolia) untuk kartu edukasi digital yang bisa di-mint

## Tangkapan Layar Aplikasi

Berikut tiga tangkapan layar aplikasi yang dijalankan secara lokal. Semua gambar memakai **data demo** (foto contoh `plastik.jpg`) dan tidak memuat NIM, data pribadi, atau kredensial.

### 1. Halaman Utama (`frontend/index.html`)

<img src="docs/screenshots/beranda.jpg" alt="Halaman utama EcoSort" width="820">

Halaman beranda EcoSort: navigasi ke Tentang, Kategori, Cara Kerja, Galeri dan Wallet, serta tombol **Mulai Klasifikasi** sebagai pintu masuk fitur utama.

### 2. Hasil Klasifikasi AI (`frontend/hasil.html`)

<img src="docs/screenshots/hasil-klasifikasi.jpg" alt="Halaman hasil klasifikasi AI" width="820">

Layar fitur inti: hasil deteksi YOLO (`yolo_waste.pt`, kotak pembatas "Plastik 80%") dan klasifikasi CNN (`mobilenetv2`, Plastik 93%), lengkap dengan tingkat keyakinan dan rincian probabilitas tiap kategori (Organik 1%, Plastik 93%, Kertas 5%).

### 3. Preview Kartu Digital (`frontend/kartu.html`)

<img src="docs/screenshots/kartu-digital.jpg" alt="Halaman preview kartu digital" width="820">

Layar hasil integrasi blockchain: kartu edukasi yang sudah terbit on-chain di Ethereum Sepolia (Token ID #7), menampilkan gambar, kategori, deskripsi dan panduan pemilahan dari hasil kurasi.

> Gambar di atas boleh dipakai untuk katalog publik AI dan Blockchain.

## Struktur Folder

```
EcoSort/
├── frontend/          # Antarmuka web (buka dengan server statis)
├── ai/
│   ├── api/           # Backend FastAPI (classify, IPFS, health)
│   ├── models/        # File model terlatih (.pt) — TIDAK di-commit
│   └── training/      # Notebook pelatihan YOLO & CNN + hasil evaluasi
├── blockchain/        # Smart contract Hardhat (Solidity, test, deploy)
├── docs/              # Spesifikasi, laporan, skrip demo, tangkapan layar
└── sample-images/     # Foto sampah contoh untuk demo
```

## Prasyarat

| Tool | Versi minimum | Kegunaan |
|---|---|---|
| Node.js | 18+ | Hardhat (blockchain) |
| Python | 3.10+ | AI API |
| MetaMask | Terbaru | Wallet browser (jaringan Sepolia) |

## 1. Menjalankan Frontend

Frontend adalah HTML statis — **jangan** dibuka langsung sebagai file (`file://`), karena MetaMask dan kamera memerlukan origin HTTP.

```bash
# Opsi A — npx serve (tidak perlu install global)
npx serve frontend

# Opsi B — Live Server di VS Code
# Klik kanan frontend/index.html → "Open with Live Server" (port 5500)
```

Buka `http://localhost:5500` (atau port yang ditampilkan server statis).

## 2. Menjalankan AI Backend

Lihat panduan lengkap di [ai/api/README.md](ai/api/README.md).

```powershell
cd ai\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
Copy-Item .env.example .env

# Dependensi dasar (cukup untuk mode mock)
pip install -r requirements.txt
```

### Mode Model Nyata (`USE_MOCK_AI=false`)

Untuk menjalankan deteksi YOLO (`ai/models/yolo_waste.pt`) dan klasifikasi CNN (`ai/models/cnn_waste.pt`) secara lokal di CPU Windows:

```powershell
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements-ai.txt
```

Atur di `ai/api/.env`:
- `USE_MOCK_AI=false`
- `GEMINI_API_KEY=<api_key>` dan `LLM_MODEL=gemini-flash-lite-latest` (opsional; otomatis fallback ke template statis bila kosong/timeout)
- `PINATA_JWT=<jwt_pinata>` dan `USE_MOCK_IPFS=false` (untuk upload IPFS nyata)

Jalankan server & test:

```powershell
pytest -v
uvicorn main:app --reload --port 8000
```

Health check: `GET http://localhost:8000/health` (`model_loaded: true`, `mock_mode: false` saat model nyata aktif).

> **Mode MOCK** (`USE_MOCK_AI=true`): mengembalikan prediksi deterministik berdasarkan hash gambar tanpa memerlukan berkas `.pt` maupun API key.

## 3. Smart Contract (Sepolia)

Kontrak `EcoSortCards1155` telah ter-deploy di **Ethereum Sepolia**:
- Alamat kontrak: `0x01394711F880738ecb509a4dAde9EA96435CD414`

Untuk menjalankan test atau deploy ulang:

```bash
cd blockchain
cp .env.example .env
# Isi SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY, ETHERSCAN_API_KEY

npm install
npx hardhat test          # pastikan semua test lulus
npx hardhat run scripts/deploy.js --network sepolia
```

Script deploy akan otomatis menulis alamat kontrak dan ABI ke `frontend/js/config.js` dan `frontend/js/contract-abi.js`. Bila kontrak di-deploy ulang, perbarui juga `DEPLOY_BLOCK` di `frontend/js/config.js` agar pemindaian riwayat transaksi di halaman Wallet akurat.

## 4. Variabel Lingkungan

| File | Keterangan |
|---|---|
| `ai/api/.env.example` | Salin ke `ai/api/.env`, isi API key & mode AI/IPFS |
| `blockchain/.env.example` | Salin ke `blockchain/.env`, isi RPC URL dan private key |
| `frontend/js/config.js` | Bukan rahasia — berisi `API_BASE`, `CONTRACT_ADDRESS`, `DEPLOY_BLOCK` |

> ⚠️ **JANGAN commit `.env`**. File ini sudah diabaikan oleh `.gitignore`.

## 5. Status Pembangunan

| Tahap | Pekerjaan | Status |
|---|---|---|
| 1 | Scaffold folder, pindah frontend, file konfigurasi | ✅ Selesai |
| 2 | Smart contract `EcoSortCards1155.sol`, test Hardhat, deploy Sepolia | ✅ Selesai |
| 3 | AI API mode MOCK, endpoint `/api/classify`, `/api/ipfs/upload`, `/health` | ✅ Selesai |
| 4 | Integrasi frontend lengkap (AI, Review, IPFS, Mint, Galeri, Kartu, Wallet) | ✅ Selesai |
| 5 | Latih model YOLO & CNN (`ai/models/yolo_waste.pt`, `cnn_waste.pt`) | ✅ Selesai |
| 6 | Pasang model nyata di backend (`USE_MOCK_AI=false`) & LLM Gemini | ✅ Selesai |
| 7 | Uji end-to-end dengan foto demo & finalisasi laporan evaluasi | 🔄 Tahap akhir |

## Kontribusi

Ikuti struktur folder dan gaya kode yang sudah ada. Lihat [`docs/spec.md`](docs/spec.md) sebagai sumber kebenaran.
