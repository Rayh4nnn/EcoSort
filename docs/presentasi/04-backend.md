# Bagian 4: Backend API (FastAPI, Validasi, Integrasi Gemini & Pinata, & Pengujian)

**Target Pembicara:** Pembicara 4 | **Durasi:** 6 menit paparan + 2 menit demo langsung  
**Batas Topik:** Server FastAPI (`/api/classify`, `/api/ipfs/upload`, `/health`, `/docs`), validasi gambar, CORS, konfigurasi `.env`, orkestrasi AI di sisi server, integrasi Gemini LLM (prompt, timeout, fallback), integrasi Pinata IPFS, penanganan error (`503 MODEL_NOT_LOADED`, `502 IPFS_FAILED`, `413`), mode MOCK, dan pengujian `pytest`.

---

## 0. Lembar Fakta Cepat

| Item | Nilai / Keterangan |
|---|---|
| **Framework & Port** | FastAPI (`ai/api/main.py`), berjalan di `http://localhost:8000` |
| **Dokumentasi Otomatis** | Swagger UI di `http://localhost:8000/docs` |
| **Endpoint Utama** | `POST /api/classify`, `POST /api/ipfs/upload`, `GET /health` |
| **Validasi Gambar** | `JPEG` / `PNG` saja, maks `5 MB` (`413 IMAGE_TOO_LARGE`), `PIL.Image.verify()` (`400 INVALID_IMAGE`) |
| **Format Error Standar** | `{ "error": { "code": "...", "message": "..." } }` |
| **LLM Gemini** | Endpoint `generateContent` (`services/explainer.py`), timeout `8.0 detik`, maks `120 kata`, fallback statis |
| **IPFS Pinata** | `pinFileToIPFS` + `pinJSONToIPFS` (`services/pinata.py`), timeout `30.0 detik`, error `502 IPFS_FAILED` |
| **CORS Origins** | `FRONTEND_ORIGIN` (bawaan `http://127.0.0.1:5500,http://localhost:5500`) |
| **Mode Mock** | `USE_MOCK_AI=true` (`services/mock_ai.py`, hash SHA-256), `USE_MOCK_IPFS=false` |
| **Pengujian Pytest** | `ai/api/tests/` (`32 passed`: 22 tes mock/validasi/CORS/IPFS + 10 tes real AI & keputusan) |

---

## 1. Peran Bagian Ini dalam Sistem

Bagian Backend adalah **penghubung aman dan pusat pemrosesan** di sisi server. Browser tidak bisa langsung menjalankan model PyTorch/YOLO atau menyimpan rahasia seperti `GEMINI_API_KEY` dan `PINATA_JWT` karena kunci tersebut akan terbaca publik. Server FastAPI menerima gambar dari frontend, memvalidasi keamanan berkasnya, mengorkestrasi model AI, meminta penjelasan ke Gemini dengan pengaman timeout, dan meneruskan unggahan kartu ke Pinata IPFS.

---

## 2. Poin Utama yang Wajib Disampaikan

1. **Tiga Endpoint Utama + `/docs`:** `/api/classify` untuk klasifikasi + penjelasan, `/api/ipfs/upload` untuk unggah ke Pinata, dan `/health` untuk memantau kesiapan server & model.
2. **Validasi Berlapis & Format Error Konsisten:** Memeriksa `content-type`, ukuran maksimal 5 MB, dan keaslian isi gambar dengan `Image.verify()`, serta selalu membalas JSON `{ "error": { "code", "message" } }`.
3. **Orkestrasi Inferensi (`routers/classify.py`):** Saat `USE_MOCK_AI=false`, gambar diperkecil maksimal sisi 1280 px untuk inferensi, kotak deteksi dikembalikan ke piksel asli, lalu digabungkan dengan aturan keputusan.
4. **Ketahanan Penjelasan LLM (`services/explainer.py`):** Meminta JSON Bahasa Indonesia ke Gemini dengan timeout 8 detik; otomatis memakai template statis bila gagal atau bila kategori `"Tidak dikenali"`.
5. **Alur Dua Langkah Pinata IPFS (`services/pinata.py`):** Mengunggah gambar dulu untuk memperoleh `imageCid`, menyisipkan `"ipfs://<imageCid>"` ke metadata JSON, lalu mengunggah metadata untuk memperoleh `metadataCid`.
6. **Penanganan Error Tanpa Crash (`503 MODEL_NOT_LOADED`):** Bila berkas `.pt` hilang/rusak saat `USE_MOCK_AI=false`, `/health` melapor `model_loaded: false` dan `/api/classify` mengembalikan HTTP `503`.
7. **Mode MOCK & 32 Pengujian `pytest`:** Mode mock deterministik memudahkan pengembangan dan CI, sementara 32 unit & integration test memastikan kontrak API tidak berubah.

---

## 3. Penjelasan Teknis Bertahap

### 3.1 Konfigurasi, CORS, & Skema (`main.py`, `config.py`, `schemas.py`, `.env.example`)
- **`config.py`:** Kelas `Settings` (di-cache via `@lru_cache(maxsize=1)` di `get_settings()`) membaca `.env` melalui `python-dotenv`, mencakup `USE_MOCK_AI`, `USE_MOCK_IPFS`, `YOLO_MODEL_PATH`, `CNN_MODEL_PATH`, `YOLO_THRESHOLD`, `CNN_THRESHOLD`, `GEMINI_API_KEY`, `LLM_MODEL`, `PINATA_JWT`, dan `FRONTEND_ORIGIN`.
- **`main.py`:** Mendaftarkan `CORSMiddleware` dengan `allow_origins=settings.frontend_origins` (daftar origin dipisah koma) agar browser dari Live Server (`127.0.0.1:5500` / `localhost:5500`) diizinkan mengakses API.
- **`schemas.py`:** Mendefinisikan kontrak Pydantic (`ClassifyResponse`, `IPFSUploadResponse`, `HealthResponse`, `ErrorResponse`) sehingga nama field seperti `image_hash`, `suggestion`, `explanation`, `imageCid`, dan `metadataCid` dijamin konsisten.

### 3.2 Endpoint `/api/classify` & Penanganan Model (`routers/classify.py`, `routers/health.py`)
- **Validasi:** Menolak selain `image/jpeg` / `image/png` (`400 INVALID_IMAGE`), menolak ukuran `> 5 MB` (`413 IMAGE_TOO_LARGE`), memverifikasi struktur biner gambar via `Image.verify()`, dan menghitung `image_hash = "0x" + hashlib.sha256(raw).hexdigest()`.
- **Mode Nyata vs Mock:**
  - Jika `USE_MOCK_AI=true`: memanggil `classify_mock()` di `services/mock_ai.py` yang deterministik dari hash SHA-256 tanpa mengimpor `torch`/`ultralytics`.
  - Jika `USE_MOCK_AI=false`: memanggil `_resize_for_inference()` (sisi maks 1280 px), menjalankan `detect()` dan `classify_image()` *(detail model dijelaskan oleh pembicara AI)*, menskalakan balik bounding box via `_scale_detections()`, lalu memanggil `decide_suggestion()`.
- **Keamanan Kegagalan Model:** Jika `ModelNotLoadedError` terjadi, `/api/classify` mengembalikan status `503` dengan `code: "MODEL_NOT_LOADED"`. Pada `GET /health`, `ensure_loaded()` mengecek kedua model tanpa membuat server crash dan mengembalikan `model_loaded: true` hanya bila keduanya siap.

### 3.3 Integrasi Gemini LLM (`services/explainer.py`)
- **Permintaan ke Gemini:** Mengirim prompt berbahasa Indonesia ke API `generativelanguage.googleapis.com` menggunakan model dari `LLM_MODEL` (misalnya `gemini-flash-lite-latest`), meminta JSON murni berisi `description`, `sorting_guide`, dan `impact` (maksimal 120 kata, `temperature: 0.3`).
- **Pengaman & Fallback:**
  - Batas waktu (*timeout*) ketat **8,0 detik** (`httpx.AsyncClient(timeout=8.0)`).
  - Jika `GEMINI_API_KEY` kosong, jaringan gagal, timeout, atau JSON tidak valid → otomatis kembali ke `_FALLBACK` per kategori (`source: "fallback"`).
  - Jika kategori adalah `"Tidak dikenali"`, `get_explanation()` **langsung mengembalikan template umum** tanpa memanggil Gemini sama sekali.

### 3.4 Integrasi Pinata IPFS (`routers/ipfs.py`, `services/pinata.py`)
- Validasi gambar sama ketatnya (`JPEG`/`PNG`, `<= 5 MB`) plus validasi `json.loads(metadata)`.
- Fungsi `upload_to_ipfs()` mengunggah gambar ke `PINATA_PIN_FILE_URL`, mengambil `IpfsHash` (`imageCid`), menyisipkan `metadata_dict["image"] = f"ipfs://{image_cid}"`, lalu mengunggah JSON ke `PINATA_PIN_JSON_URL` untuk mendapat `metadataCid`.
- Jika `PINATA_JWT` kosong atau request gagal, melempar `IPFSError` dan router mengembalikan `502 IPFS_FAILED`. Untuk pengujian lokal tanpa Pinata, tersedia `USE_MOCK_IPFS=true`.

### 3.5 Pengujian Otomatis (`ai/api/tests/`)
Terdapat 5 berkas uji (`test_classify.py`, `test_cors.py`, `test_health.py`, `test_ipfs.py`, `test_real_ai.py`) dengan total **32 test lulus**:
- Validasi file non-gambar, korup, dan > 5 MB.
- Determinisme mode mock dan format `image_hash` + skema JSON.
- Header CORS untuk origin diizinkan vs ditolak.
- Mock IPFS & penolakan tanpa `PINATA_JWT`.
- Unit test murni `decide_suggestion`, penanganan `503 MODEL_NOT_LOADED`, `bbox` rescaling dengan model di-mock, jaminan `"Tidak dikenali"` tidak memanggil LLM, serta uji model nyata (`skipif` bila berkas `.pt` tidak ada).

---

## 4. Alur Request di Backend FastAPI

```mermaid
flowchart TD
    REQ["POST /api/classify (multipart image)"] --> VAL{"Valid JPEG/PNG & <= 5MB?"}
    VAL -- "Tidak" --> ERR400["400 INVALID_IMAGE / 413 IMAGE_TOO_LARGE"]
    VAL -- "Ya" --> MODE{"USE_MOCK_AI?"}
    MODE -- "true" --> MOCK["services/mock_ai.py (SHA-256 deterministik)"]
    MODE -- "false" --> REAL["Resize <=1280 -> YOLO + CNN -> Scale bbox -> Decision"]
    REAL -- "Model hilang/gagal" --> ERR503["503 MODEL_NOT_LOADED"]
    MOCK --> EXP{"Kategori == 'Tidak dikenali'?"}
    REAL --> EXP
    EXP -- "Ya" --> FB["Template Fallback (tanpa LLM)"]
    EXP -- "Tidak" --> GEM["Gemini API (timeout 8s) -> jika gagal: Fallback"]
    FB --> RES["200 ClassifyResponse JSON"]
    GEM --> RES
```

---

## 5. Keputusan Desain dan Alasannya

| Keputusan | Alasan | Alternatif |
|---|---|---|
| **Memakai FastAPI + Pydantic** | Validasi tipe otomatis, performa asinkron (`async/await` untuk panggilan Gemini & Pinata), dan dokumentasi `/docs` otomatis untuk memudahkan uji coba. | Flask (butuh library tambahan untuk validasi skema dan Swagger UI). |
| **Menyimpan kunci API di `.env` backend, bukan frontend** | `GEMINI_API_KEY` dan `PINATA_JWT` adalah rahasia; jika ditaruh di JS frontend, siapa pun bisa mencurinya dari *Inspect Element*. | Memanggil Pinata/Gemini langsung dari browser (tidak aman). |
| **Mempertahankan mode MOCK (`USE_MOCK_AI=true` & `USE_MOCK_IPFS=true`)** | Tim frontend dan pengujian CI tetap bisa berjalan cepat dan deterministik tanpa harus selalu menyalakan model berat atau memakai kuota API eksternal. | Mengharuskan model nyata dan API key di setiap lingkungan test. |
| **Timeout 8 detik + fallback statis di `explainer.py`** | Mencegah halaman `hasil.html` menunggu terlalu lama atau gagal total jika layanan Gemini sedang lambat. | Menunggu tanpa batas waktu atau membiarkan `/api/classify` gagal 500 saat LLM error. |

---

## 6. Bukti dan Hasil yang Dapat Diverifikasi

- **Hasil `pytest -v` (`ai/api/tests/`):** **32 passed, 1 warning (depresiasi starlette/httpx) dalam 15,39 detik** (seluruh 22 test lama dan 10 test baru di `test_real_ai.py` lulus, termasuk `test_real_models_load_and_infer`).
- **Penanganan Kegagalan Model:** `test_missing_model_returns_503_and_health_false` membuktikan `/health` mengembalikan `200` dengan `model_loaded: false` dan `/api/classify` mengembalikan `503 MODEL_NOT_LOADED`.
- **Jaminan Keamanan Label `"Tidak dikenali"`:** `test_explainer_never_calls_llm_for_unknown` memastikan klien HTTP Gemini (`httpx.AsyncClient`) tidak dipanggil (`assert_not_called()`).

---

## 7. Keterbatasan yang Diakui Secara Jujur

1. **Keluaran Penjelasan LLM Bervariasi:** Kalimat dari Gemini bersifat generatif, sehingga pada foto yang sama redaksi kalimat penjelasan bisa sedikit berbeda antar-panggilan (meski strukturnya tetap JSON 3 field).
2. **Pemrosesan Tunggal di CPU:** Inferensi dijalankan secara sinkron di CPU pada satu proses `uvicorn`; jika banyak pengguna mengunggah foto secara bersamaan, permintaan akan mengantre.
3. **Penyimpanan Sementara di Memori:** Gambar yang diunggah dibaca ke RAM (`await image.read()`, maks 5 MB) sebelum diproses, tidak disimpan permanen di disk server.

---

## 8. Kerangka Slide (7 Slide — ~6 Menit)

| Slide | Judul | Poin Ringkas (3–5 butir) | Saran Visual | Catatan Bicara (2–4 kalimat) |
|---|---|---|---|---|
| **1** | **Peran Server Backend FastAPI** | • Pintu tunggal AI, Gemini LLM, & Pinata IPFS<br>• Menjaga rahasia `GEMINI_API_KEY` & `PINATA_JWT` di `.env`<br>• Dokumentasi interaktif otomatis di `/docs` | Diagram Backend di antara Frontend, Model AI, Gemini, dan Pinata | "Backend FastAPI berperan sebagai orkestrator yang aman di sisi server. Dengan memusatkan akses model AI, Gemini, dan Pinata di server, kunci API rahasia tidak pernah terekspos ke browser pengguna." |
| **2** | **Endpoint API & Validasi Gambar** | • `POST /api/classify`, `POST /api/ipfs/upload`, `GET /health`<br>• Validasi ketat: JPEG/PNG, maks 5 MB, `Image.verify()`<br>• Format error seragam `{ "error": { "code", "message" } }` | Tabel 3 endpoint & kode error (`INVALID_IMAGE`, `413`, `503`, `502`) | "Kami menyediakan tiga endpoint utama yang skemanya dijaga ketat dengan Pydantic. Setiap gambar yang masuk divalidasi tipe, ukuran maksimal 5 megabyte, dan keaslian kontennya sebelum diproses." |
| **3** | **Orkestrasi AI & Penanganan Model Hilang** | • Mode nyata (`USE_MOCK_AI=false`) vs mode mock (`true`)<br>• Resize gambar maks `1280` px + skalakan balik `bbox`<br>• Jika model gagal dimuat: `503 MODEL_NOT_LOADED`, server tidak crash | Alur `routers/classify.py` & respons `/health` | "Saat mode nyata aktif, router classify memperkecil gambar sementara agar inferensi cepat, lalu mengembalikan koordinat kotak ke ukuran asli. Jika file model hilang, server tetap aman dan memberi status 503 MODEL_NOT_LOADED." |
| **4** | **Integrasi Gemini LLM & Fallback Statis** | • Prompt terstruktur Bahasa Indonesia (maks 120 kata)<br>• Timeout ketat `8 detik` via `httpx.AsyncClient`<br>• Fallback otomatis ke template statis & blokir LLM untuk `"Tidak dikenali"` | Diagram `explainer.py`: Gemini vs Fallback | "Untuk penjelasan edukatif, backend meminta JSON tiga bagian ke Gemini dengan batas waktu delapan detik. Jika API gagal atau kategorinya Tidak dikenali, sistem otomatis memakai template statis tanpa memanggil LLM." |
| **5** | **Integrasi Pinata IPFS** | • `POST /api/ipfs/upload` menerima gambar + metadata JSON<br>• Langkah 1: unggah file → `imageCid`<br>• Langkah 2: sisipkan `ipfs://<imageCid>` → unggah JSON → `metadataCid` | Diagram alur 2 langkah di `services/pinata.py` | "Saat kurator mengunggah kartu, backend menjalankan dua tahap unggah ke Pinata: pertama mengunggah file gambar untuk mendapatkan CID gambar, lalu menyisipkan tautan IPFS-nya ke dalam JSON metadata sebelum diunggah." |
| **6** | **Pengujian Otomatis (`pytest`) & Mode Mock** | • Mode `mock_ai.py` deterministik berbasis SHA-256<br>• `32` test pytest lulus (`test_classify`, `cors`, `health`, `ipfs`, `real_ai`)<br>• Mencakup validasi error, CORS, 503, dan uji model nyata | Tangkapan layar output `pytest -v` (`08-pytest-pass.png`) | "Untuk memastikan keandalan API, kami menyiapkan 32 pengujian otomatis menggunakan pytest. Pengujian mencakup validasi gambar, aturan CORS, error 503 saat model hilang, hingga uji muat model nyata." |
| **7** | **Keterbatasan Jujur & Demo Langsung** | • Kalimat LLM bisa sedikit bervariasi tiap panggilan<br>• Inferensi CPU sinkron pada 1 proses worker<br>• Lanjut demo langsung: `/health` & `/docs` | Tangkapan layar `07-swagger-docs-health.png` | "Keterbatasan yang kami catat adalah sifat generatif LLM yang redaksinya bisa bervariasi serta pemrosesan CPU yang masih berurutan pada satu worker. Sekarang mari kita lihat status endpoint backend secara langsung." |

---

## 9. Demo Bagian Ini (2 Menit)

1. **Langkah:**
   - Buka `http://localhost:8000/health` di browser → tunjukkan `"status": "ok"`, `"model_loaded": true`, `"mock_mode": false`.
   - Buka `http://localhost:8000/docs` → tunjukkan dokumentasi Swagger UI untuk `/api/classify`, `/api/ipfs/upload`, dan `/health`.
   - *(Opsional bila waktu cukup)* Jalankan satu uji coba **Try it out** pada `/api/classify` di `/docs` dengan mengunggah foto sampah untuk memperlihatkan JSON respons lengkap (`mock: false`, `detections`, `classifier`, `suggestion`, `explanation`, `models`).
   - Tunjukkan di terminal hasil `pytest -v` (`32 passed`).
2. **Hasil yang Diharapkan:**
   - `/health` merespons `200 OK` dengan `model_loaded: true`, Swagger UI menampilkan skema lengkap, dan JSON klasifikasi sesuai format spec.
3. **Rencana Cadangan Jika Gagal:**
   - Jika server lokal bermasalah atau port `8000` terblokir: tampilkan tangkapan layar cadangan `07-swagger-docs-health.png` dan `08-pytest-pass.png`.

---

## 10. Pertanyaan yang Mungkin Diajukan Dosen & Jawabannya

1. **Mengapa tidak langsung memanggil Gemini dan Pinata dari JavaScript frontend?**  
   Karena keduanya membutuhkan rahasia (`GEMINI_API_KEY` dan `PINATA_JWT`). Menaruhnya di frontend akan membuat kunci API dapat dilihat dan disalahgunakan siapa saja.
2. **Bagaimana jika gambar yang dikirim pengguna sebenarnya bukan JPEG/PNG, misalnya file `.txt` yang diganti ekstensi menjadi `.jpg`?**  
   Backend tidak hanya mengecek `content-type`, tetapi juga membuka dan memverifikasi struktur biner gambar memakai `PIL.Image.verify()`. File palsu akan ditolak dengan `400 INVALID_IMAGE`.
3. **Apa arti `CORS` dan mengapa harus dikonfigurasi?**  
   CORS adalah mekanisme keamanan browser yang memblokir permintaan antar-origin berbeda (port `5500` ke port `8000`) kecuali server secara eksplisit mengizinkannya melalui `CORSMiddleware` dan `FRONTEND_ORIGIN`.
4. **Mengapa batas waktu panggilan Gemini diset 8 detik?**  
   Agar pengguna tidak menunggu terlalu lama jika API eksternal melambat; setelah 8 detik, server langsung beralih ke template statis sehingga antarmuka tetap responsif.
5. **Mengapa kategori `"Tidak dikenali"` dilarang memanggil Gemini?**  
   Untuk menghemat kuota API dan mencegah LLM mengarang penjelasan sampah padahal sistem sendiri belum yakin jenis sampahnya.
6. **Bagaimana backend mencegah server crash jika file `.pt` lupa ditaruh di `ai/models/`?**  
   `detector.py` dan `classifier.py` melempar `ModelNotLoadedError` yang ditangkap dengan rapi oleh `/api/classify` (mengembalikan `503 MODEL_NOT_LOADED`) dan `/health` (`model_loaded: false`).
7. **Apakah mode MOCK masih berguna setelah model nyata terpasang?**  
   Ya. Mode MOCK (`USE_MOCK_AI=true`) tetap berguna untuk pengujian unit cepat di lingkungan tanpa file model atau tanpa akses jaringan.
8. **Bagaimana `test_real_ai.py` menguji router `/api/classify` tanpa bergantung pada akurasi model?**  
   Untuk menguji logika router dan penyekalaan `bbox` secara terisolasi, `test_real_ai.py` melakukan `patch` pada `services.detector.detect` dan `services.classifier.classify_image`, selain tetap memiliki tes terpisah untuk model nyata.
9. **Apa perbedaan kode status `400`, `413`, `502`, dan `503` di backend ini?**  
   `400` untuk file/format gambar atau JSON tidak valid; `413` untuk gambar melebihi 5 MB; `502` bila gagal berkomunikasi dengan Pinata IPFS; dan `503` bila model AI belum termuat.
10. **Bagaimana cara mengganti model Gemini atau ambang batas AI tanpa mengubah kode?**  
    Cukup mengubah variabel `LLM_MODEL`, `YOLO_THRESHOLD`, dan `CNN_THRESHOLD` di berkas `ai/api/.env`, lalu memulai ulang server `uvicorn`.

---

## 11. Glosarium Istilah

1. **FastAPI:** Framework web Python modern yang cepat untuk membangun REST API dengan validasi data otomatis.
2. **Pydantic:** Library Python yang memvalidasi bentuk dan tipe data JSON masukan/keluaran API (`schemas.py`).
3. **Endpoint:** Alamat URL spesifik di server API (misalnya `/api/classify` atau `/health`).
4. **Swagger UI (`/docs`):** Antarmuka dokumentasi interaktif bawaan FastAPI untuk menguji endpoint langsung dari browser.
5. **REST / JSON:** Gaya arsitektur pertukaran data web berbasis HTTP yang mengembalikan teks terstruktur JSON.
6. **Timeout:** Batas waktu maksimal menunggu jawaban layanan eksternal sebelum permintaan dibatalkan otomatis.
7. **Fallback:** Mekanisme cadangan otomatis (template statis) ketika layanan utama (Gemini LLM) gagal atau timeout.
8. **Environment Variables (`.env`):** Berkas konfigurasi lokal untuk menyimpan pengaturan dan kunci rahasia di luar kode sumber.
9. **Pinata:** Layanan penyedia node IPFS berbasis API untuk menyimpan file dan metadata JSON secara persisten.
10. **Pytest:** Kerangka kerja pengujian otomatis di Python untuk memverifikasi fungsi dan endpoint API.
