# Tanya Jawab Gabungan (Lintas Bagian)

Daftar pertanyaan kritis yang sering muncul dari dosen karena menyentuh lebih dari satu komponen (AI, Backend, Frontend, Blockchain).

---

### 1. Mengapa memakai dua model AI (YOLO dan MobileNetV2), bukannya satu model saja?
**Jawaban:**
YOLO unggul dalam **melokalisasi objek** (memberikan kotak pembatas/*bounding box* sehingga pengguna tahu bagian foto mana yang dideteksi), sedangkan MobileNetV2 (CNN) melakukan **klasifikasi keseluruhan gambar** secara global. Menggabungkan keduanya memungkinkan sistem saling melengkapi: bila YOLO tidak menemukan kotak objek dengan yakin, CNN berkeyakinan tinggi (`>= 0.8`) masih bisa memberi saran, dan bila keduanya sepakat (`agreement = true`), keyakinan kurator lebih tinggi.

---

### 2. Bagaimana jika AI salah menebak atau hasilnya "Tidak dikenali"? Apakah otomatis masuk blockchain?
**Jawaban:**
**Tidak.** EcoSort menempatkan **kurator manusia** di tengah alur (`frontend/review.html`). Hasil AI hanyalah rekomendasi awal untuk mengisi formulir. Sebelum data dapat diunggah ke IPFS dan diterbitkan ke blockchain lewat `createCard`, dompet kurator terdaftar wajib memeriksa dan menyetujui (`status = "Disetujui"`). Jika kategori `"Tidak dikenali"`, kurator wajib memilih kategori secara manual.

---

### 3. Mengapa transaksi blockchain baru dipanggil di langkah akhir (Mint), bukan langsung saat foto diunggah?
**Jawaban:**
Setiap transaksi tulis ke blockchain memerlukan **biaya gas** (meski di testnet Sepolia memakai ETH uji coba) dan bersifat permanen. Jika langsung menulis ke blockchain saat foto diunggah, foto gagal/buruk atau hasil AI yang salah akan mengotori *state* kontrak secara permanen. Karena itu, proses klasifikasi dan kurasi dilakukan off-chain terlebih dahulu, dan hanya kartu yang sudah disetujui kurator serta diunggah ke IPFS yang diterbitkan ke `EcoSortCards1155`.

---

### 4. Mengapa gambar dan deskripsi kartu disimpan di IPFS (Pinata) lalu hanya CID-nya yang masuk ke Smart Contract?
**Jawaban:**
Menyimpan gambar atau teks panjang langsung di *storage* Ethereum sangat mahal dari sisi gas. Dengan menyimpan gambar dan metadata JSON di IPFS (melalui Pinata dari `POST /api/ipfs/upload`), kontrak `EcoSortCards1155` cukup menyimpan string URI ringkas (`ipfs://<metadataCid>`) dan `bytes32 imageHash` (SHA-256) sebagai bukti integritas.

---

### 5. Bagaimana cara mencegah satu foto yang sama diterbitkan berulang kali menjadi banyak kartu?
**Jawaban:**
Pengecekan dilakukan dua lapis:
1. Di backend (`routers/classify.py`) dan frontend (`web3.js` `sha256Hex`), sistem menghitung hash SHA-256 dari *bytes* gambar asli (`0x...`).
2. Di smart contract (`EcoSortCards1155.sol` fungsi `createCard`), kontrak memeriksa `mapping(bytes32 => bool) public usedImageHash`. Jika `imageHash` sudah pernah dipakai, transaksi langsung di-revert dengan error `ImageHashUsed()`.

---

### 6. Mengapa di halaman Wallet riwayat transaksi kadang lambat atau menampilkan label "dari browser ini"?
**Jawaban:**
Halaman `wallet.html` membaca log event `EditionMinted` secara langsung dari node RPC publik Sepolia menggunakan `eth_getLogs` (`web3.js` fungsi `getMintHistory`). RPC publik sering membatasi rentang blok lama (error `4444` *pruned history*) atau membatasi laju permintaan (`429`). Untuk mengatasinya, `web3.js` memakai daftar beberapa RPC cadangan (`LOG_RPCS`) per potongan 9.000 blok serta menyimpan cadangan transaksi di `localStorage` (`ecosortHistory`), sehingga transaksi yang baru dilakukan dari browser tetap langsung terlihat.

---

### 7. Apa yang terjadi jika API Gemini sedang down, kuota habis, atau lambat saat demo? Apakah sistem macet?
**Jawaban:**
**Tidak macet.** Di `ai/api/services/explainer.py`, pemanggilan Gemini diberi batas waktu (*timeout*) **8 detik**. Jika gagal, timeout, `GEMINI_API_KEY` kosong, atau kategorinya `"Tidak dikenali"`, backend otomatis beralih ke **template statis per kategori** (`_FALLBACK`) dengan `explanation.source = "fallback"`, sehingga alur frontend tetap berjalan normal.

---

### 8. Apakah kartu di EcoSort bisa diperjualbelikan seperti NFT biasa di OpenSea?
**Jawaban:**
**Tidak bisa.** Sesuai tujuan proyek sebagai **kartu edukasi**, `EcoSortCards1155` meng-override fungsi `_update` ERC-1155 untuk memblokir seluruh transfer antar-wallet (`SoulboundTransfer()`). Hanya proses *mint* (`from == address(0)`) dan *burn* (`to == address(0)`) yang diizinkan, serta setiap wallet dibatasi maksimal **1 edisi per kartu** (`_hasMinted[to][tokenId]`).

---

### 9. Apa perbedaan mode MOCK dan mode nyata pada proyek ini, dan mengapa mode MOCK tetap dipertahankan?
**Jawaban:**
Pada mode MOCK (`USE_MOCK_AI=true`), backend memakai `services/mock_ai.py` yang menghasilkan prediksi deterministik berdasarkan hash SHA-256 gambar tanpa memuat file `.pt` atau mengimpor `torch`/`ultralytics`. Mode ini sengaja dipertahankan sebagai bawaan agar pengembangan antarmuka dan pengujian CI (`pytest`) tetap cepat berjalan meski di mesin tanpa model `.pt` atau paket PyTorch. Saat demo nyata, `.env` cukup diubah ke `USE_MOCK_AI=false`.

---

### 10. Apa saja keterbatasan paling jujur dari sistem EcoSort saat ini?
**Jawaban:**
1. **Jaringan uji Sepolia:** Kontrak masih berjalan di testnet Sepolia, bukan mainnet produksi.
2. **Tombol `distribute` belum ada di UI:** Fungsi distribusi massal sudah ada dan lulus tes di smart contract, tetapi belum dibuatkan tombolnya di antarmuka web.
3. **Kualitas data & anotasi AI:** Kotak deteksi YOLO dibuat secara semi-otomatis dan data uji masih sejenis dengan data latih, sehingga performa pada foto dunia nyata yang sangat berbeda perlu diuji lebih lanjut.
4. **Ketergantungan RPC publik & variasi LLM:** Pembacaan riwayat event bergantung pada ketersediaan RPC publik Sepolia, dan kalimat penjelasan Gemini LLM bisa sedikit berbeda antar-panggilan.
