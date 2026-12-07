# Bagian 1: Blockchain, Smart Contract ERC-1155, & IPFS

**Target Pembicara:** Pembicara 1 | **Durasi:** 6 menit paparan + 2 menit demo langsung  
**Batas Topik:** Kontrak `EcoSortCards1155.sol`, pengujian Hardhat, deploy Sepolia, metadata ERC-1155 & IPFS (sisi kontrak/frontend), serta cara `web3.js` membaca saldo & riwayat event. *(Detail endpoint upload Pinata di server dijelaskan oleh pembicara Backend).*

---

## 0. Lembar Fakta Cepat

| Item | Nilai / Keterangan |
|---|---|
| **Kontrak Utama** | `blockchain/contracts/EcoSortCards1155.sol` (Solidity `^0.8.24`) |
| **Standar Token** | ERC-1155 (`@openzeppelin/contracts`: `ERC1155`, `Ownable`, `ReentrancyGuard`) |
| **Jaringan** | Ethereum Sepolia Testnet (`CHAIN_ID_HEX: "0xaa36a7"`) |
| **Alamat Kontrak Sepolia** | `0x01394711F880738ecb509a4dAde9EA96435CD414` |
| **Blok Deploy (`DEPLOY_BLOCK`)** | `12114322` (tercatat di `frontend/js/config.js`) |
| **Kuota Edisi (`maxSupply`)** | Minimal `1`, maksimal `1000` edisi per kartu |
| **Kategori On-Chain** | `0` = Organik, `1` = Plastik, `2` = Kertas |
| **Sifat Transfer** | *Soulbound* (non-transferable antar-wallet; hanya mint & burn) |
| **Pengujian Hardhat** | `blockchain/test/EcoSortCards.test.js` (29 skenario uji `it(...)`) |
| **Berkas Frontend Web3** | `frontend/js/config.js`, `contract-abi.js`, `web3.js`, `metadata.js`, `mint.js`, `wallet.js` |

---

## 1. Peran Bagian Ini dalam Sistem

Bagian Blockchain bertugas menjadi **buku besar permanen dan transparan** untuk kartu edukasi EcoSort. Setelah sebuah foto sampah lolos kurasi dan gambar serta deskripsinya disimpan di IPFS, smart contract `EcoSortCards1155` memastikan setiap foto hanya bisa diterbitkan menjadi satu jenis kartu dengan kuota terbatas, hanya kurator yang boleh menerbitkannya, dan setiap pengguna hanya bisa mencetak satu edisi untuk dikoleksi di dompetnya tanpa bisa diperjualbelikan.

---

## 2. Poin Utama yang Wajib Disampaikan

1. **Mengapa ERC-1155:** Satu kontrak dapat mengelola banyak jenis kartu sekaligus (`tokenId` 1, 2, 3, …), dengan banyak edisi (semi-fungible) dan pengecekan saldo massal (`balanceOfBatch`).
2. **Struktur Kartu & Anti-Duplikat:** Setiap kartu menyimpan `category`, `maxSupply`, `minted`, `imageHash` (SHA-256 gambar), `uri` (`ipfs://...`), dan status `active`. `usedImageHash` mencegah foto yang sama diterbitkan dua kali.
3. **Kontrol Akses Kurator & Owner:** Hanya `owner` yang dapat mengangkat/mencabut kurator (`setCuratorStatus`) dan menonaktifkan kartu (`setCardActive`). Hanya `curators` yang boleh menerbitkan kartu (`createCard`) atau mendistribusikan massal (`distribute`).
4. **Aturan Pencetakan & Soulbound:** Siapa pun dapat memanggil `mintEdition(tokenId)` selama kartu aktif, kuota masih ada, dan wallet belum pernah mencetak kartu tersebut (`_hasMinted`). Transfer antar-wallet diblokir di `_update()`.
5. **Metadata ERC-1155 & IPFS:** Gambar dan JSON metadata diunggah ke IPFS (via backend Pinata), lalu `uri` kontrak menyimpan `ipfs://<metadataCid>`.
6. **Otomasi Deploy & Integrasi Frontend:** `scripts/deploy.js` men-deploy ke Sepolia, mendaftarkan deployer sebagai kurator, dan menulis alamat + ABI langsung ke `frontend/js/`.
7. **Pembacaan On-Chain & Keterbatasan RPC Publik:** `web3.js` memisahkan pembacaan (RPC publik Sepolia) dan penulisan (MetaMask), serta menangani keterbatasan `eth_getLogs` pada RPC publik saat memuat riwayat di `wallet.js`.

---

## 3. Penjelasan Teknis Bertahap

### 3.1 Struktur Smart Contract (`blockchain/contracts/EcoSortCards1155.sol`)
- **Konsep sederhana:** Bayangkan kontrak seperti mesin pencetak kartu koleksi terbatas. Ada **Pemilik (`Owner`)** yang menunjuk **Kurator**, dan **Kurator** yang mendaftarkan desain kartu baru beserta jumlah cetakan maksimalnya.
- **Detail kode:**
  - `struct Card` menyimpan `category` (`0..2`), `maxSupply` (`1..1000`), `minted`, `imageHash` (`bytes32`), `uri` (`string`), dan `active` (`bool`).
  - `createCard(category, maxSupply, imageHash, tokenUri)` memakai modifier `onlyCurator`. Jika `usedImageHash[imageHash]` sudah `true`, transaksi gagal dengan error `ImageHashUsed()`. Jika valid, `nextTokenId` bertambah dan event `CardCreated` dipancarkan.
  - `mintEdition(tokenId)` dan `distribute(tokenId, recipients)` memanggil fungsi internal `_doMint(tokenId, to)` yang dilindungi `nonReentrant`. Di `_doMint`, kontrak mengecek `card.active`, `card.minted < card.maxSupply`, dan `!_hasMinted[to][tokenId]`, lalu memanggil `_mint(to, tokenId, 1, "")` dan memancarkan `EditionMinted(tokenId, to, card.minted)`.
  - `_update(from, to, ids, values)` meng-override ERC-1155 standar: jika `from != address(0) && to != address(0)` (transfer antar-wallet), langsung di-revert dengan `SoulboundTransfer()`.

### 3.2 Pengujian & Deploy (`blockchain/test/EcoSortCards.test.js`, `scripts/deploy.js`)
- **Pengujian:** Terdapat 29 skenario `it(...)` di `EcoSortCards.test.js` yang menguji hak akses kurator/owner, penolakan `imageHash` ganda, batas `maxSupply`, `mintEdition`, kuota habis, `mint` ganda per wallet, `distribute`, penolakan `safeTransferFrom`/`safeBatchTransferFrom`, kartu nonaktif, `uri()`, dan seluruh event.
- **Deploy:** `scripts/deploy.js` men-deploy kontrak, otomatis memanggil `setCuratorStatus(deployer.address, true)`, lalu menulis `window.ECOSORT_ABI` ke `frontend/js/contract-abi.js` dan `CONTRACT_ADDRESS` ke `frontend/js/config.js`.

### 3.3 Metadata ERC-1155 & IPFS (`frontend/js/metadata.js`)
- Di `metadata.js`, kartu yang disetujui disusun menjadi objek JSON standar ERC-1155:
  - `name` (`"EcoSort - <Kategori>"`), `description` (deskripsi + panduan pemilahan), `image` (diisi `ipfs://<imageCid>` oleh backend), dan `attributes` (`Waste Category`, `Sorting Guide`, `Curator Status: "Disetujui"`, `Edition Size`).
- `EcoSortAPI.uploadToIPFS(blob, metadataObject, fileName)` mengirim gambar & JSON ke backend *(alur server Pinata dijelaskan oleh pembicara Backend)*, lalu menyimpan `imageCid`, `metadataCid`, dan `maxSupply` ke IndexedDB sebelum masuk ke halaman Mint.

### 3.4 Integrasi Frontend Web3 (`frontend/js/web3.js`, `mint.js`, `wallet.js`)
- **Pemisahan Read vs Write:**
  - `getReadContract()` memakai `ethers.JsonRpcProvider(PUBLIC_RPC, ethers.Network.from(11155111), { staticNetwork: true })` sehingga pengguna tetap bisa melihat info kartu, koleksi, dan kuota meskipun MetaMask belum terhubung atau sedang di jaringan lain.
  - `getWriteContract()` memanggil `ensureSepolia()` (otomatis meminta `wallet_switchEthereumChain` ke `0xaa36a7`) dan memakai `ethers.BrowserProvider(window.ethereum)`.
- **Penerbitan & Pencetakan (`mint.js`):**
  - Jika kartu belum punya `tokenId` dan wallet adalah kurator (`isCurator`), tombol memanggil `EcoSortWeb3.createCard(...)`. Jika gagal dengan `ImageHashUsed`, `mint.js` memanggil `findTokenIdByImageHash(imageHash)` untuk sinkronisasi otomatis.
  - Jika kartu sudah punya `tokenId`, pengguna memanggil `EcoSortWeb3.mintEdition(tokenId)` setelah mengecek `getBalance(address, tokenId) == 0n`.
- **Koleksi & Riwayat (`wallet.js` & `getMintHistory`):**
  - `getCollection(address)` memanggil `balanceOfBatch` untuk semua `tokenId` dari `1` hingga `nextTokenId - 1`.
  - `getMintHistory(address)` memindai event `EditionMinted(null, address)` dari `DEPLOY_BLOCK` (`12114322`) per potongan 9.000 blok secara berurutan (jeda 150 ms) melewati daftar RPC cadangan (`LOG_RPCS`), menangani error `429` dengan jeda 60 detik dan menyimpan RPC yang berhasil di `sessionStorage` (`ecosortGoodLogRpc`). Hasilnya digabung dengan cache `localStorage` (`ecosortHistory`) agar transaksi dari browser ini tidak hilang bila RPC publik bermasalah.

---

## 4. Alur Blockchain & IPFS

```mermaid
flowchart TD
    A["Kartu Disetujui Kurator"] --> B["metadata.js: Susun JSON ERC-1155 & Kuota"]
    B --> C["Upload ke IPFS via Backend Pinata"]
    C --> D["Dapat imageCid & metadataCid"]
    D --> E{"Sudah punya tokenId?"}
    E -- "Belum (Kurator)" --> F["mint.js: EcoSortWeb3.createCard()"]
    F --> G["Event CardCreated -> dapat tokenId"]
    E -- "Sudah (Pengguna)" --> H["mint.js: EcoSortWeb3.mintEdition(tokenId)"]
    G --> H
    H --> I["Event EditionMinted -> Saldo bertambah (+1)"]
    I --> J["wallet.js: getCollection & getMintHistory"]
```

---

## 5. Keputusan Desain dan Alasannya

| Keputusan | Alasan | Alternatif |
|---|---|---|
| **Memakai ERC-1155 daripada ERC-721** | Satu kontrak dapat menampung banyak jenis kartu dengan kuota edisi masing-masing, serta mendukung `balanceOfBatch` dalam 1 panggilan RPC. | ERC-721 (harus deploy banyak kontrak atau membuat ID unik per edisi, lebih boros gas untuk koleksi massal). |
| **Menjadikan Kartu *Soulbound*** | Kartu ditujukan sebagai lencana edukasi, bukan aset spekulasi/jual-beli; mencegah satu orang menimbun edisi dari banyak akun. | ERC-1155 standar yang bebas ditransfer antar-wallet. |
| **Menyimpan Gambar & Metadata di IPFS, hanya `uri` & `imageHash` di On-Chain** | Menyimpan gambar di Ethereum sangat mahal; `imageHash` (SHA-256) cukup untuk membuktikan keaslian dan mencegah duplikasi gambar. | Menyimpan SVG/teks penuh on-chain (biaya gas tinggi dan ukuran terbatas). |
| **Multi-RPC Fallback (`LOG_RPCS`) + Cache `ecosortHistory` di `localStorage`** | RPC publik Sepolia sering membatasi `eth_getLogs` (error `4444` *pruned history* atau `429`). | Memakai indexer eksternal berbayar seperti The Graph atau Alchemy/Moralis API. |

---

## 6. Bukti dan Hasil yang Dapat Diverifikasi

- **Kontrak Sepolia Aktif:** `0x01394711F880738ecb509a4dAde9EA96435CD414` (terverifikasi di [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x01394711F880738ecb509a4dAde9EA96435CD414), `DEPLOY_BLOCK: 12114322`).
- **Pengujian Hardhat (`blockchain/test/EcoSortCards.test.js`):** 29 skenario uji mencakup `createCard`, `mintEdition`, `distribute`, aturan `SoulboundTransfer`, `usedImageHash`, kuota, hak kurator/owner, `uri`, dan seluruh event. *(Catatan: jalankan `npx hardhat test` di `blockchain/` sebelum presentasi untuk tangkapan layar terbaru).*
- **Integrasi Nyata di Frontend:** `web3.js` menerjemahkan seluruh *custom error* kontrak (`ERROR_MESSAGES`) ke Bahasa Indonesia yang ramah pengguna.

---

## 7. Keterbatasan yang Diakui Secara Jujur

1. **Berjalan di Jaringan Uji Sepolia:** Kontrak belum di-deploy ke Ethereum Mainnet sehingga ETH yang dipakai adalah testnet ETH bernilai uji coba.
2. **Fungsi `distribute` Belum Memiliki UI:** Fungsi `distribute(tokenId, recipients)` sudah ada dan lolos tes di `EcoSortCards1155.sol`, tetapi belum dibuatkan tombol atau form di halaman frontend.
3. **Riwayat Transaksi Bergantung pada RPC Publik:** Pemindaian event `EditionMinted` di `wallet.js` mengandalkan RPC publik gratis Sepolia yang sewaktu-waktu bisa membatasi blok lama (`4444`) atau membatasi laju (`429`).

---

## 8. Kerangka Slide (7 Slide — ~6 Menit)

| Slide | Judul | Poin Ringkas (3–5 butir) | Saran Visual | Catatan Bicara (2–4 kalimat) |
|---|---|---|---|---|
| **1** | **Peran Blockchain di EcoSort** | • Bukti kepemilikan & keaslian kartu edukasi<br>• Standar ERC-1155 di Ethereum Sepolia<br>• Kuota terbatas & tidak bisa diperjualbelikan (*soulbound*) | Diagram alur singkat dari Kurasi → IPFS → Smart Contract | "Di EcoSort, blockchain memastikan kartu edukasi tidak hanya tersimpan di browser, tetapi tercatat permanen di Ethereum Sepolia. Kami memilih standar ERC-1155 karena satu kontrak dapat mengelola banyak jenis kartu sekaligus dengan kuota edisi masing-masing." |
| **2** | **Arsitektur Kontrak `EcoSortCards1155`** | • `struct Card`: kategori, `maxSupply` (1–1000), `minted`, `imageHash`, `uri`, `active`<br>• `usedImageHash`: 1 foto = 1 kartu<br>• Peran `Owner` vs `Curator` | Potongan kode `struct Card` & daftar fungsi utama kontrak | "Setiap kartu di kontrak menyimpan kategori, kuota maksimal, jumlah yang sudah dicetak, serta hash SHA-256 gambarnya. Dengan `usedImageHash`, foto yang sama tidak bisa diterbitkan dua kali menjadi kartu berbeda." |
| **3** | **Aturan Minting, Kuota, & Soulbound** | • `createCard`: khusus kurator<br>• `mintEdition`: siapa pun, maks 1 edisi per wallet<br>• `_update`: blokir transfer antar-wallet (`SoulboundTransfer`) | Bagan alur `_doMint` dan `_update` | "Kurator bertugas menerbitkan kartu baru lewat `createCard`, sedangkan pengguna biasa bisa mencetak satu edisi lewat `mintEdition`. Kami juga meng-override fungsi `_update` agar kartu bersifat soulbound dan tidak bisa dipindahtangankan antar-wallet." |
| **4** | **Metadata ERC-1155 & Penyimpanan IPFS** | • Gambar & JSON tidak disimpan on-chain (hemat gas)<br>• `metadata.js` menyusun JSON standar ERC-1155<br>• `uri` kontrak menyimpan `ipfs://<metadataCid>` | Contoh JSON metadata & diagram hubungan CID ke kontrak | "Untuk menghemat biaya gas, gambar dan deskripsi disimpan di IPFS melalui Pinata. Smart contract hanya menyimpan tautan CID-nya dan hash gambar untuk menjaga integritas data." |
| **5** | **Pengujian Hardhat & Deploy Sepolia** | • 29 skenario uji di `EcoSortCards.test.js`<br>• `deploy.js` otomatis mendaftarkan deployer sebagai kurator<br>• Otomatis menulis ABI & alamat ke `frontend/js/` | Tangkapan layar `npx hardhat test` & halaman kontrak Etherscan | "Sebelum masuk ke frontend, kontrak diuji dengan 29 skenario Hardhat mulai dari batas kuota hingga penolakan transfer. Script `deploy.js` kami juga otomatis menyalin ABI dan alamat kontrak Sepolia langsung ke folder frontend." |
| **6** | **Integrasi Frontend (`web3.js`, `mint.js`, `wallet.js`)** | • Read via RPC publik Sepolia, Write via MetaMask<br>• `balanceOfBatch` untuk menu Koleksi Saya<br>• `getMintHistory` multi-RPC + cache `localStorage` | Tangkapan layar `mint.html` dan `wallet.html` | "Di frontend, pembacaan data kuota dan koleksi memakai RPC publik agar tetap tampil meski MetaMask belum terhubung. Khusus untuk riwayat event `EditionMinted`, kami menambahkan fallback beberapa RPC publik dan cache lokal agar tetap tangguh terhadap batas laju RPC." |
| **7** | **Keterbatasan Jujur & Demo Langsung** | • Masih di testnet Sepolia<br>• `distribute` baru ada di kontrak, belum ada tombol UI<br>• Lanjut demo langsung: Mint & Wallet | Checklist demo atau transisi ke browser | "Secara jujur kami catat bahwa kontrak ini masih berjalan di jaringan uji Sepolia dan fungsi distribusi massal belum memiliki tombol di antarmuka web. Sekarang mari kita lihat demo langsung penerbitan dan pencetakan kartu di browser." |

---

## 9. Demo Bagian Ini (2 Menit)

1. **Langkah:**
   - Buka `frontend/mint.html` dengan kartu yang sudah punya `metadataCid` (pastikan **Akun Kurator** aktif di MetaMask).
   - Klik **Terbitkan Kartu (Kurator)** → konfirmasi MetaMask → tunggu `Token ID` muncul.
   - Ganti akun MetaMask ke **Akun Pengguna** → muat ulang atau klik **Cetak Edisi (Mint)** → konfirmasi MetaMask.
   - Klik tautan **Lihat di Etherscan** lalu buka `frontend/wallet.html` untuk menunjukkan kartu di **Koleksi Saya** dan **Riwayat Transaksi**.
2. **Hasil yang Diharapkan:**
   - `Token ID` baru muncul, sisa kuota berkurang (`remaining` turun 1), transaksi sukses di Sepolia Etherscan, serta koleksi & riwayat tampil di `wallet.html`.
3. **Rencana Cadangan Jika Gagal:**
   - Jika konfirmasi Sepolia lambat atau gas testnet kurang: buka kartu yang **sudah diterbitkan sebelumnya** di `galeri.html` → tunjukkan info kuota on-chain dan tautan transaksi Etherscan yang sudah terekam, atau tampilkan tangkapan layar cadangan `01-etherscan-contract.png` dan `03-wallet-collection-history.png`.

---

## 10. Pertanyaan yang Mungkin Diajukan Dosen & Jawabannya

1. **Mengapa memakai ERC-1155, bukan ERC-721?**  
   ERC-1155 mendukung banyak jenis kartu dengan banyak edisi dalam satu kontrak (`tokenId` 1, 2, 3...) serta fungsi `balanceOfBatch` yang efisien untuk membaca seluruh koleksi pengguna dalam satu panggilan.
2. **Bagaimana memastikan kartu tidak bisa diperjualbelikan?**  
   Fungsi `_update` di `EcoSortCards1155.sol` di-override untuk menolak setiap transfer jika `from != address(0)` dan `to != address(0)` dengan error `SoulboundTransfer()`.
3. **Apa fungsi `imageHash` di kontrak?**  
   `imageHash` adalah hash SHA-256 gambar asli (`bytes32`). Mapping `usedImageHash` memastikan satu gambar yang sama tidak bisa dibuatkan kartu baru berkali-kali (`ImageHashUsed()`).
4. **Mengapa `maxSupply` dibatasi 1 sampai 1000?**  
   Untuk menjaga agar setiap kartu edukasi memiliki edisi terbatas yang masuk akal dan mencegah nilai `0` atau terlalu besar. Batas ini divalidasi langsung di `createCard` (`InvalidMaxSupply()`).
5. **Bagaimana peran `Owner` dan `Curator` dibedakan?**  
   `Owner` (deployer) mengatur siapa saja kurator (`setCuratorStatus`) dan dapat menonaktifkan kartu (`setCardActive`). `Curator` bertugas memvalidasi dan menerbitkan kartu (`createCard`, `distribute`).
6. **Bagaimana `distribute` bekerja dan mengapa belum ada di UI?**  
   `distribute(tokenId, recipients)` memanggil `_doMint` untuk setiap alamat penerima sehingga tetap mematuhi kuota dan aturan 1 edisi per wallet. Fungsinya sudah lulus tes Hardhat, namun antarmuka webnya belum dibuat karena fokus demo pada alur kurator-pengguna individual.
7. **Mengapa `deploy.js` menulis ke `frontend/js/`?**  
   Agar alamat kontrak terbaru dan ABI selalu sinkron ke frontend tanpa perlu menyalin manual setiap kali deploy ulang.
8. **Apa yang terjadi jika pengguna mencoba mint dua kali pada kartu yang sama?**  
   Di frontend tombol dinonaktifkan lewat `getBalance`, dan di kontrak transaksi akan di-revert dengan error `AlreadyMinted()`.
9. **Mengapa pembacaan riwayat di `wallet.js` butuh banyak RPC (`LOG_RPCS`)?**  
   Karena RPC publik Sepolia sering mengembalikan error `4444` (*pruned history*) atau `429` (*too many requests*) saat memindai rentang blok panjang.
10. **Apakah kartu yang sudah terbit bisa diedit isinya?**  
    Data di blockchain (`uri`, `imageHash`, `category`, `maxSupply`) bersifat permanen setelah `createCard`. Jika ada kesalahan serius, owner hanya dapat menonaktifkan pencetakan baru melalui `setCardActive(tokenId, false)`.

---

## 11. Glosarium Istilah

1. **Smart Contract:** Program yang berjalan otomatis di blockchain sesuai aturan kode tanpa perantara.
2. **ERC-1155:** Standar token Ethereum yang mampu mengelola banyak jenis aset (fungible dan non-fungible) dalam satu kontrak.
3. **Soulbound:** Token yang terikat ke satu dompet dan tidak bisa ditransfer ke dompet lain.
4. **Minting:** Proses mencetak/menerbitkan edisi token baru ke alamat dompet di blockchain.
5. **Gas Fee:** Biaya komputasi transaksi di jaringan blockchain (di Sepolia dibayar dengan Sepolia ETH gratis).
6. **ABI (Application Binary Interface):** Daftar fungsi dan struktur data kontrak agar frontend (`ethers.js`) tahu cara memanggil kontrak.
7. **IPFS (InterPlanetary File System):** Jaringan penyimpanan berkas terdistribusi; setiap berkas diidentifikasi oleh **CID** (*Content Identifier*).
8. **SHA-256 (`imageHash`):** Sidik jari digital unik berukuran 32 byte untuk mendeteksi kesamaan file gambar.
9. **Event (`EditionMinted`):** Catatan log permanen yang dipancarkan smart contract saat aksi penting terjadi.
10. **Sepolia:** Jaringan uji (*testnet*) resmi Ethereum untuk simulasi sebelum rilis ke jaringan utama (*mainnet*).
