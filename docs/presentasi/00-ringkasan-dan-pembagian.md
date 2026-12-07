# Ringkasan Sistem & Pembagian Presentasi EcoSort (Tema P6)

Materi ini disusun untuk **4 pembicara** (1 kelompok) dengan target audiens dosen penguji. Total waktu standar: **6 menit paparan + 2 menit demo langsung per pembicara** (total sekitar 32 menit, ditambah sesi tanya jawab).

---

## 1. Ringkasan Sistem Satu Halaman

**EcoSort** adalah aplikasi web edukasi pemilahan sampah (3 kelas: **Organik**, **Plastik**, **Kertas**) yang menggabungkan **AI** dan **Blockchain**:

1. **Pengguna / Kurator mengunggah foto sampah** di browser (`frontend/klasifikasi.html`), maksimal 5 MB (JPEG/PNG).
2. **Backend FastAPI (`ai/api/`)** menerima foto, memperkecil sisi terpanjang ke maksimal 1280 piksel untuk inferensi, lalu menjalankan dua model AI di CPU:
   - **YOLOv8 (`ai/models/yolo_waste.pt`)**: mendeteksi lokasi objek sampah dalam kotak pembatas (*bounding box*).
   - **MobileNetV2 (`ai/models/cnn_waste.pt`)**: mengklasifikasikan keseluruhan gambar ke 3 kelas.
   - **Aturan Keputusan (`services/decision.py`)**: memilih kelas akhir atau menandai `"Tidak dikenali"` jika keyakinan model belum mencukupi.
   - **Gemini LLM (`services/explainer.py`)**: menghasilkan penjelasan edukatif (apa itu, cara memilah, dampak), dengan *fallback* template statis bila API gagal/timeout atau kategori `"Tidak dikenali"`.
3. **Kurator meninjau hasil AI** di `frontend/review.html` (hanya wallet yang terdaftar sebagai kurator di smart contract yang boleh menyetujui), lalu menyimpannya ke **IndexedDB** (`EcoSortDB`, store `cards`).
4. **Metadata & Gambar diunggah ke IPFS** melalui Pinata (`POST /api/ipfs/upload`) dari `frontend/metadata.html`, menghasilkan `imageCid` dan `metadataCid`.
5. **Penerbitan & Pencetakan Kartu ERC-1155** di `frontend/mint.html` ke smart contract `EcoSortCards1155` di **Ethereum Sepolia**:
   - **Kurator** memanggil `createCard(...)` untuk menerbitkan jenis kartu baru dengan kuota edisi (`maxSupply` 1–1000) dan anti-duplikat `imageHash`.
   - **Pengguna** memanggil `mintEdition(tokenId)` untuk mencetak 1 edisi kartu *soulbound* (tidak dapat dipindahtangankan antar-wallet).
6. **Galeri, Preview Kartu, & Wallet** (`galeri.html`, `kartu.html`, `wallet.html`) menampilkan status on-chain, sisa kuota, koleksi milik wallet, dan riwayat transaksi.

---

## 2. Diagram Alur End-to-End & Peran Bagian

```mermaid
flowchart LR
    U["Pengguna / Kurator (Browser)"] -->|"1. Upload JPEG/PNG"| FE["3. FRONTEND (HTML/CSS/JS)"]
    FE -->|"2. POST /api/classify"| BE["4. BACKEND (FastAPI)"]
    BE -->|"3. Inferensi"| AI["2. AI (YOLO + MobileNetV2 + Aturan)"]
    BE -->|"4. Penjelasan edukatif"| LLM["Gemini API / Template Fallback"]
    AI --> BE
    LLM --> BE
    BE -->|"5. JSON (bbox, suggestion, explanation)"| FE
    FE -->|"6. Kurasi & Simpan Lokal (IndexedDB)"| FE
    FE -->|"7. POST /api/ipfs/upload"| BE
    BE -->|"8. Pinata IPFS (imageCid, metadataCid)"| IPFS["IPFS / Pinata"]
    FE -->|"9. MetaMask: createCard / mintEdition"| BC["1. BLOCKCHAIN (EcoSortCards1155 @ Sepolia)"]
    BC -->|"10. Saldo, Kuota, Event EditionMinted"| FE
```

---

## 3. Urutan Presentasi & Kalimat Transisi

| Urutan | Pembicara | Fokus Bagian | Durasi |
|---|---|---|---|
| 1 | Pembicara 1 | **Blockchain & IPFS** (`01-blockchain.md`) | 6 menit + 2 menit demo |
| 2 | Pembicara 2 | **AI: Pelatihan, Evaluasi, & Inferensi** (`02-ai.md`) | 6 menit + 2 menit demo |
| 3 | Pembicara 3 | **Frontend & Pengalaman Pengguna** (`03-frontend.md`) | 6 menit + 2 menit demo |
| 4 | Pembicara 4 | **Backend API, LLM, & Pengujian** (`04-backend.md`) | 6 menit + 2 menit demo |

> *Catatan urutan alternatif:* Jika kelompok ingin memulai dari alur pengguna terlebih dahulu, urutan bisa dibalik menjadi `Frontend -> AI -> Backend -> Blockchain` tanpa mengubah isi masing-masing berkas.

### Kalimat Transisi Antarpembicara
- **Pembicara 1 → Pembicara 2:**
  *"Dari sisi blockchain, kita sudah melihat bagaimana kartu edukasi diterbitkan dengan kuota dan sifat soulbound di Sepolia. Namun sebelum gambar bisa menjadi kartu, sistem harus mengenali jenis sampahnya terlebih dahulu. Bagian AI inilah yang akan dijelaskan oleh [Nama Pembicara 2]."*
- **Pembicara 2 → Pembicara 3:**
  *"Setelah model YOLO dan MobileNetV2 menghasilkan prediksi beserta aturan keputusannya, hasil tersebut harus ditampilkan agar mudah dipahami pengguna dan kurator. Bagaimana alur antarmuka dan penyimpanannya di browser akan dijelaskan oleh [Nama Pembicara 3]."*
- **Pembicara 3 → Pembicara 4:**
  *"Seluruh halaman frontend tadi berkomunikasi dengan satu pintu server untuk memanggil model AI, Gemini LLM, dan Pinata IPFS. Arsitektur server FastAPI, validasi, dan pengujiannya akan ditutup oleh [Nama Pembicara 4]."*

---

## 4. Skenario Demo Langsung Terkoordinasi (Total ~8 Menit)

### Data & Akun yang Harus Disiapkan Sebelum Demo
1. **2 Akun MetaMask di jaringan Sepolia** dengan saldo Sepolia ETH cukup untuk gas:
   - **Akun Kurator** (terdaftar di kontrak `curators[addr] == true`, misalnya akun deployer).
   - **Akun Pengguna Biasa** (untuk menguji pencetakan edisi / `mintEdition`).
2. **Foto Sampah Siap Pakai** di folder `sample-images/` atau lokal:
   - 1 foto plastik/botol yang jelas (untuk demo sukses).
   - 1 foto cadangan/benda acak (untuk demo kasus `"Tidak dikenali"` atau fallback).
3. **1 Kartu yang Sudah Terbit On-Chain** sebelumnya (berjaga-jaga bila transaksi Sepolia lambat saat demo langsung).

### Langkah Klik & Pembagian Tugas Demo
| Bagian | Aktor | Yang Diklik / Ditunjukkan | Hasil yang Diharapkan |
|---|---|---|---|
| **Demo AI & Backend** (Pembicara 2 & 4) | Pembicara 4 / 2 | Buka `http://localhost:8000/health` dan `http://localhost:8000/docs`; lalu di `klasifikasi.html` unggah foto sampah → klik **Analisis Gambar** | `/health` tampil `model_loaded: true, mock_mode: false`. Di `hasil.html` muncul bounding box, skor CNN, saran kategori, dan penjelasan Gemini. |
| **Demo Frontend** (Pembicara 3) | Pembicara 3 | Klik **Lanjut ke Review** → hubungkan MetaMask kurator → klik **Kurasi Disetujui** → cek `galeri.html` dan `kartu.html` → klik **Persiapkan Metadata IPFS** → **Upload ke IPFS** | Form review terisi otomatis dari AI; kartu tersimpan di IndexedDB; `imageCid` dan `metadataCid` tampil di `metadata.html`. |
| **Demo Blockchain** (Pembicara 1) | Pembicara 1 | Di `mint.html` (akun kurator) klik **Terbitkan Kartu (Kurator)** → ganti ke **Akun Pengguna** → klik **Cetak Edisi (Mint)** → buka `wallet.html` & tautan Etherscan | `Token ID` baru terbit, edisi tercetak (`remaining` berkurang), kartu muncul di **Koleksi Saya** dan **Riwayat Transaksi** di `wallet.html`, serta transaksi terlihat di Sepolia Etherscan. |

---

## 5. Daftar Bahan Visual (Screenshot / Tangkapan Layar Cadangan)

Simpan di folder lokal (misalnya `docs/presentasi/assets/`) sebagai cadangan bila internet atau RPC publik bermasalah saat presentasi:

| Nama Berkas Disarankan | Isi Tangkapan Layar | Digunakan Oleh |
|---|---|---|
| `01-etherscan-contract.png` | Halaman kontrak `0x01394711F880738ecb509a4dAde9EA96435CD414` di Sepolia Etherscan | Pembicara 1 (Blockchain) |
| `02-hardhat-test-pass.png` | Output terminal `npx hardhat test` yang seluruhnya lulus | Pembicara 1 (Blockchain) |
| `03-wallet-collection-history.png` | Halaman `wallet.html` menampilkan **Koleksi Saya** & **Riwayat Transaksi** | Pembicara 1 & 3 |
| `04-ai-eval-metrics.png` | Grafik pelatihan / confusion matrix / metrik mAP & akurasi dari Colab | Pembicara 2 (AI) |
| `05-hasil-bbox-llm.png` | Halaman `hasil.html` dengan kotak YOLO, skor CNN, dan teks penjelasan LLM | Pembicara 2 & 3 |
| `06-review-curator.png` | Halaman `review.html` dengan status kurator aktif dan form terisi otomatis | Pembicara 3 (Frontend) |
| `07-swagger-docs-health.png` | Halaman `http://localhost:8000/docs` dan respons `/health` | Pembicara 4 (Backend) |
| `08-pytest-pass.png` | Output terminal `pytest -v` (`32 passed`) | Pembicara 4 (Backend) |

---

## 6. Checklist Persiapan Sebelum Presentasi

- [ ] **Backend aktif:** `cd ai\api`, aktifkan `.venv`, pastikan `USE_MOCK_AI=false`, `USE_MOCK_IPFS=false`, `GEMINI_API_KEY` dan `PINATA_JWT` terisi di `.env`, jalankan `uvicorn main:app --reload --port 8000`.
- [ ] **Cek `/health`:** Buka `http://localhost:8000/health`, pastikan `"status": "ok"`, `"model_loaded": true`, `"mock_mode": false`.
- [ ] **Frontend aktif:** Jalankan Live Server (port `5500`) atau `npx serve frontend` (pastikan origin cocok dengan `FRONTEND_ORIGIN` di `.env`).
- [ ] **MetaMask siap:** Ekstensi terpasang, berada di jaringan **Sepolia Testnet**, akun kurator dan akun pengguna memiliki Sepolia ETH yang cukup.
- [ ] **Foto demo & tangkapan layar cadangan** siap di folder lokal.

---

## 7. Pemetaan ke Rubrik Tema P6 (Status Jujur)

| Butir Rubrik Tema P6 | Implementasi di EcoSort | Status Jujur |
|---|---|---|
| **Klasifikasi CNN** | MobileNetV2 (`cnn_waste.pt`) untuk 3 kelas (`Organik`, `Plastik`, `Kertas`), inferensi CPU lewat `services/classifier.py` | ✅ Berjalan di kode & backend; **metrik evaluasi pelatihan perlu diverifikasi** dari notebook Colab / `ai/training/results/`. |
| **Deteksi Objek YOLO** | Ultralytics YOLO (`yolo_waste.pt`) lewat `services/detector.py`, mengembalikan hingga 10 bounding box dalam piksel asli | ✅ Berjalan di kode & backend; **anotasi kotak latih dibuat semi-otomatis** (keterbatasan yang diakui jujur). |
| **Penjelasan LLM** | Gemini API (`services/explainer.py`) menghasilkan JSON `{description, sorting_guide, impact}`, timeout 8 detik + fallback template statis | ✅ Berjalan; respons LLM bersifat generatif sehingga kalimatnya dapat sedikit berbeda tiap panggilan. |
| **ERC-1155: Kuota Edisi** | `maxSupply` (1–1000), `minted`, dan `remaining(tokenId)` di `EcoSortCards1155.sol` + tampil di `mint.html`, `galeri.html`, `kartu.html`, `wallet.html` | ✅ Berjalan penuh di kontrak & antarmuka. |
| **ERC-1155: Distribusi** | Fungsi `distribute(uint256 tokenId, address[] recipients)` di `EcoSortCards1155.sol` (khusus kurator, menghormati kuota & 1 edisi per wallet) | ⚠️ **Fungsi kontrak ada dan lolos tes Hardhat**, tetapi **belum ada tombol/antarmukanya di frontend**. |
| **ERC-1155: Saldo** | `balanceOf` & `balanceOfBatch` dipakai di `web3.js` (`getBalance`, `getCollection`) dan `wallet.html` / `mint.html` | ✅ Berjalan penuh. |
| **ERC-1155: Event** | `CardCreated`, `EditionMinted`, `CuratorUpdated`, `CardActiveChanged` di kontrak; `EditionMinted` dipindai untuk riwayat transaksi di `wallet.js` | ✅ Berjalan, dengan catatan pemindaian riwayat bergantung pada RPC publik Sepolia (dibantu cache `localStorage`). |
