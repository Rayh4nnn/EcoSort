# EcoSort — Edukasi Pemilahan Sampah, AI + Blockchain

EcoSort adalah aplikasi edukasi pemilahan sampah yang menggabungkan:
- **Frontend statis** (vanilla HTML/CSS/JS) untuk antarmuka pengguna
- **AI Backend** (FastAPI + YOLOv8 + CNN + Gemini LLM) untuk klasifikasi gambar sampah
- **Smart Contract** (ERC-1155 Solidity, Sepolia) untuk kartu edukasi digital yang bisa di-mint

## Struktur Folder

```
EcoSort/
├── frontend/          # Antarmuka web (buka dengan server statis)
├── ai/
│   ├── api/           # Backend FastAPI (classify, IPFS, health)
│   ├── models/        # File model terlatih (.pt) — TIDAK di-commit
│   └── training/      # Notebook pelatihan YOLO & CNN
├── blockchain/        # Smart contract Hardhat (Solidity, test, deploy)
├── docs/              # Spesifikasi dan skrip demo
└── sample-images/     # Foto sampah contoh untuk demo
```

## Prasyarat

| Tool | Versi minimum | Kegunaan |
|---|---|---|
| Node.js | 18+ | Hardhat (blockchain) |
| Python | 3.10+ | AI API |
| MetaMask | Terbaru | Wallet browser |

## 1. Menjalankan Frontend

Frontend adalah HTML statis — **jangan** dibuka langsung sebagai file (`file://`), karena MetaMask dan kamera memerlukan origin HTTP.

```bash
# Opsi A — npx serve (tidak perlu install global)
npx serve frontend

# Opsi B — Live Server di VS Code
# Klik kanan frontend/index.html → "Open with Live Server"
```

Buka `http://localhost:3000` (atau port yang ditampilkan).

## 2. Menjalankan AI Backend

```bash
cd ai/api
cp .env.example .env
# Isi GEMINI_API_KEY, PINATA_JWT di .env
# Untuk pengembangan awal, USE_MOCK_AI=true sudah cukup

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Health check: `GET http://localhost:8000/health`

> **Mode MOCK** (`USE_MOCK_AI=true`): mengembalikan prediksi deterministik berdasarkan hash gambar, tanpa memerlukan model yang sudah dilatih. Aktifkan untuk pengembangan frontend.

## 3. Deploy Smart Contract (Sepolia)

```bash
cd blockchain
cp .env.example .env
# Isi SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY, ETHERSCAN_API_KEY

npm install
npx hardhat test          # pastikan semua test lulus
npx hardhat run scripts/deploy.js --network sepolia
```

Script deploy akan otomatis menulis alamat kontrak dan ABI ke `frontend/js/config.js` dan `frontend/js/contract-abi.js`.

## 4. Variabel Lingkungan

| File | Keterangan |
|---|---|
| `ai/api/.env.example` | Salin ke `ai/api/.env`, isi API key |
| `blockchain/.env.example` | Salin ke `blockchain/.env`, isi RPC URL dan private key |
| `frontend/js/config.js` | Bukan rahasia — berisi `API_BASE`, `CONTRACT_ADDRESS` (diisi otomatis saat deploy) |

> ⚠️ **JANGAN commit `.env`**. File ini sudah ada di `.gitignore`.

## 5. Urutan Pembangunan

| Tahap | Pekerjaan |
|---|---|
| 1 | ✅ Scaffold folder, pindah frontend, file konfigurasi (selesai) |
| 2 | Smart contract `EcoSortCards1155.sol`, test Hardhat, deploy Sepolia |
| 3 | AI API mode MOCK, endpoint `/api/classify` dan `/api/ipfs/upload` |
| 4 | Sambungkan frontend ke backend dan blockchain |
| 5 | Latih YOLO & CNN (Google Colab), evaluasi model |
| 6 | Pasang model asli, `USE_MOCK_AI=false` |
| 7 | Uji end-to-end, demo, laporan |

## Kontribusi

Ikuti struktur folder dan gaya kode yang sudah ada. Lihat [`docs/spec.md`](docs/spec.md) sebagai sumber kebenaran.

