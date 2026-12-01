// ==========================================
// ECOSORT - ON-CHAIN MINTING (ERC-1155)
// Membutuhkan: ethers.js, config.js, contract-abi.js, web3.js
// ==========================================
(function () {
    "use strict";

    // ── Database Constants ───────────────────────────────────────────────────
    const DB_NAME = "EcoSortDB";
    const STORE_NAME = "cards";

    // ── Elemen Kartu ─────────────────────────────────────────────────────────
    const emptyCard = document.getElementById("emptyCard");
    const selectedCard = document.getElementById("selectedCard");
    const mintImage = document.getElementById("mintImage");
    const mintCategory = document.getElementById("mintCategory");
    const mintDescription = document.getElementById("mintDescription");
    const mintGuide = document.getElementById("mintGuide");
    const mintFileName = document.getElementById("mintFileName");

    // ── Elemen Wallet ────────────────────────────────────────────────────────
    const connectButton = document.getElementById("mintConnectButton");
    const walletStatus = document.getElementById("mintWalletStatus");
    const walletAddress = document.getElementById("mintWalletAddress");
    const walletNetwork = document.getElementById("mintNetwork");

    // ── Elemen Kontrak ───────────────────────────────────────────────────────
    const contractStatusDot = document.getElementById("contractStatusDot");
    const contractStatus = document.getElementById("contractStatus");
    const contractInfo = document.getElementById("contractInfo");
    const contractAddressDisplay = document.getElementById("contractAddressDisplay");
    const contractEtherscanLink = document.getElementById("contractEtherscanLink");

    // ── Elemen Metadata Badges ───────────────────────────────────────────────
    const ipfsBadge = document.getElementById("ipfsBadge");
    const tokenIdBadge = document.getElementById("tokenIdBadge");
    const editionInfoCol = document.getElementById("editionInfoCol");
    const remainingBadge = document.getElementById("remainingBadge");

    // ── Elemen Minting & Hasil ───────────────────────────────────────────────
    const mintButton = document.getElementById("mintButton");
    const mintNotice = document.getElementById("mintNotice");
    const mintResult = document.getElementById("mintResult");
    const resultHeading = document.getElementById("resultHeading");
    const resultSubheading = document.getElementById("resultSubheading");
    const resultStatus = document.getElementById("resultStatus");
    const resultTokenLabel = document.getElementById("resultTokenLabel");
    const resultTokenId = document.getElementById("resultTokenId");
    const editionNumberRow = document.getElementById("editionNumberRow");
    const resultEditionNumber = document.getElementById("resultEditionNumber");
    const resultWallet = document.getElementById("resultWallet");
    const txEtherscanLink = document.getElementById("txEtherscanLink");

    // ── State Aktif ──────────────────────────────────────────────────────────
    let selectedCardData = null;
    let connectedAccount = null;
    let currentChainId = null;
    let isCuratorUser = false;
    let onChainCardInfo = null;
    let isTransacting = false;
    const locallyMintedEditions = new Set();

    // ==========================================
    // 1. DATABASE HELPER (INDEXEDDB)
    // ==========================================

    function openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);

            request.onupgradeneeded = function (event) {
                const db = event.target.result;
                if (!db.objectStoreNames.contains("cards")) {
                    db.createObjectStore("cards", { keyPath: "id" });
                }
            };

            request.onsuccess = function () {
                resolve(request.result);
            };

            request.onerror = function () {
                reject(request.error);
            };
        });
    }

    async function getAllCardsFromDatabase() {
        try {
            const db = await openDatabase();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, "readonly");
                const store = tx.objectStore(STORE_NAME);
                const req = store.getAll();
                req.onsuccess = () => {
                    db.close();
                    resolve(req.result || []);
                };
                req.onerror = () => {
                    db.close();
                    reject(req.error);
                };
            });
        } catch (err) {
            console.error("Gagal membaca database:", err);
            return [];
        }
    }

    async function updateCardInDatabase(updatedCard) {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.put(updatedCard);
            tx.oncomplete = () => {
                db.close();
                resolve(true);
            };
            tx.onerror = () => {
                db.close();
                reject(tx.error);
            };
        });
    }

    // ==========================================
    // 2. MEMUAT KARTU YANG DIPILIH
    // ==========================================

    async function loadSelectedCard() {
        const savedReview = sessionStorage.getItem("ecosortReview");
        const savedImage = sessionStorage.getItem("ecosortImage");
        const savedSelectedCard = sessionStorage.getItem("ecosortSelectedCard");

        const allCards = await getAllCardsFromDatabase();

        let card = null;

        if (savedSelectedCard) {
            try {
                const parsed = JSON.parse(savedSelectedCard);
                card = allCards.find((c) => (parsed.id && c.id === parsed.id) || (parsed.imageHash && c.imageHash === parsed.imageHash)) || parsed;
            } catch (_) {}
        }

        if (!card && savedReview) {
            try {
                const review = JSON.parse(savedReview);
                if (review.status === "Disetujui") {
                    card = allCards.find((c) => review.imageHash && c.imageHash === review.imageHash) || {
                        ...review,
                        image: savedImage
                    };
                }
            } catch (_) {}
        }

        if (!card) {
            emptyCard.hidden = false;
            selectedCard.hidden = true;
            await updateActionState();
            return;
        }

        selectedCardData = card;

        // Pastikan imageHash ada untuk keperluan on-chain
        if (!selectedCardData.imageHash && selectedCardData.image && window.EcoSortWeb3) {
            try {
                const blob = await fetch(selectedCardData.image).then((r) => r.blob());
                selectedCardData.imageHash = await window.EcoSortWeb3.sha256Hex(blob);
            } catch (_) {}
        }

        emptyCard.hidden = true;
        selectedCard.hidden = false;

        mintImage.src = selectedCardData.image || "";
        mintCategory.textContent = selectedCardData.category || "-";
        mintDescription.textContent = selectedCardData.description || "-";
        mintGuide.textContent = selectedCardData.sortingGuide || "-";
        mintFileName.textContent = selectedCardData.fileName || "-";

        await updateActionState();
    }

    // ==========================================
    // 3. SMART CONTRACT UI
    // ==========================================

    function updateContractUI() {
        const cfg = window.ECOSORT_CONFIG || {};
        const contractAddress = cfg.CONTRACT_ADDRESS;

        if (contractAddress && window.EcoSortWeb3) {
            contractStatus.textContent = "Smart Contract Terhubung (Sepolia)";
            contractStatus.style.color = "#247a3d";
            contractInfo.textContent = "Kontrak EcoSortCards1155 siap untuk transaksi on-chain.";
            if (contractStatusDot) {
                contractStatusDot.style.background = "#247a3d";
            }

            contractAddressDisplay.textContent = window.EcoSortWeb3.shortAddress(contractAddress);
            contractEtherscanLink.href = window.EcoSortWeb3.addressUrl(contractAddress);
            contractEtherscanLink.hidden = false;
        } else {
            contractStatus.textContent = "Smart Contract Belum Dikonfigurasi";
            contractStatus.style.color = "#8a651f";
            contractInfo.textContent = "CONTRACT_ADDRESS belum diisi di js/config.js. Jalankan deploy script terlebih dahulu.";
            if (contractStatusDot) {
                contractStatusDot.style.background = "#e6a638";
            }
            contractAddressDisplay.textContent = "-";
            contractEtherscanLink.hidden = true;
        }
    }

    // ==========================================
    // 4. INFORMASI JARINGAN & WALLET
    // ==========================================

    function getNetworkName(chainId) {
        const networks = {
            "0x1": "Ethereum Mainnet",
            "0xaa36a7": "Ethereum Sepolia",
            "0x89": "Polygon Mainnet",
            "0x13882": "Polygon Amoy Testnet",
            "0x38": "BNB Smart Chain",
            "0x61": "BNB Testnet"
        };
        return networks[chainId?.toLowerCase()] || ("Jaringan tidak dikenal (" + chainId + ")");
    }

    async function updateWallet(account, chainId) {
        connectedAccount = account || null;
        currentChainId = chainId || null;

        if (!account) {
            walletStatus.textContent = "Belum terhubung";
            walletAddress.textContent = "-";
            walletNetwork.textContent = "-";
            connectButton.hidden = false;
            connectButton.disabled = false;
            connectButton.textContent = "Connect MetaMask";
        } else {
            walletStatus.textContent = "Connected";
            walletAddress.textContent = window.EcoSortWeb3
                ? window.EcoSortWeb3.shortAddress(account)
                : account.slice(0, 6) + "..." + account.slice(-4);
            walletNetwork.textContent = getNetworkName(chainId);
            connectButton.hidden = true;
        }

        await updateActionState();
    }

    async function connectMetaMask() {
        if (!window.EcoSortWeb3 || !window.EcoSortWeb3.hasWallet()) {
            walletStatus.textContent = "MetaMask belum terpasang.";
            mintNotice.textContent = "Silakan pasang ekstensi browser MetaMask.";
            return;
        }

        try {
            connectButton.disabled = true;
            connectButton.textContent = "Menghubungkan...";
            const account = await window.EcoSortWeb3.connect();
            const chainId = await window.ethereum.request({ method: "eth_chainId" });
            await updateWallet(account, chainId);
        } catch (err) {
            console.error("Wallet connection error:", err);
            walletStatus.textContent = "Koneksi gagal";
            mintNotice.textContent = window.EcoSortWeb3.translateError(err);
            connectButton.disabled = false;
            connectButton.textContent = "Connect MetaMask";
        }
    }

    async function checkExistingConnection() {
        if (!window.EcoSortWeb3 || !window.EcoSortWeb3.hasWallet()) {
            await updateWallet(null, null);
            return;
        }

        try {
            const account = await window.EcoSortWeb3.getAccount();
            if (account) {
                const chainId = await window.ethereum.request({ method: "eth_chainId" });
                await updateWallet(account, chainId);
            } else {
                await updateWallet(null, null);
            }
        } catch (_) {
            await updateWallet(null, null);
        }
    }

    // ==========================================
    // 5. UPDATE ACTION STATE (ALUR ON-CHAIN NYATA)
    // ==========================================

    async function updateActionState() {
        onChainCardInfo = null;
        updateContractUI();

        if (!selectedCardData) {
            mintButton.disabled = true;
            mintButton.textContent = "Mint Digital Card";
            mintNotice.textContent = "Pilih kartu yang disetujui dari Galeri terlebih dahulu.";
            ipfsBadge.textContent = "-";
            tokenIdBadge.textContent = "-";
            editionInfoCol.hidden = true;
            return;
        }

        // IPFS Metadata Badge
        if (selectedCardData.metadataCid) {
            if (selectedCardData.ipfsMock) {
                ipfsBadge.textContent = "Simulasi (Mock)";
                ipfsBadge.style.color = "#c43e3e";
            } else {
                ipfsBadge.textContent = "Tersedia di IPFS";
                ipfsBadge.style.color = "#247a3d";
            }
        } else {
            ipfsBadge.textContent = "Belum Terhubung";
            ipfsBadge.style.color = "#89948b";
        }

        // Verifikasi hak kurator jika wallet terhubung
        if (connectedAccount && window.EcoSortWeb3) {
            try {
                isCuratorUser = await window.EcoSortWeb3.isCurator(connectedAccount);
            } catch (_) {
                isCuratorUser = false;
            }
        } else {
            isCuratorUser = false;
        }

        // ── ALUR B: KARTU SUDAH PUNYA TOKEN ID (CETAK EDISI / MINT) ─────────────
        if (selectedCardData.tokenId) {
            tokenIdBadge.textContent = "#" + selectedCardData.tokenId;
            tokenIdBadge.style.color = "#247a3d";

            try {
                if (window.EcoSortWeb3) {
                    onChainCardInfo = await window.EcoSortWeb3.getCardInfo(selectedCardData.tokenId);
                    editionInfoCol.hidden = false;
                    remainingBadge.textContent = `${onChainCardInfo.remaining} / ${onChainCardInfo.maxSupply}`;
                }
            } catch (err) {
                console.warn("Gagal membaca info kartu on-chain:", err);
            }

            // Jika maxSupply == 0, anggap data belum terbaca: ulangi pembacaan hingga 5 kali dengan jeda 2 detik
            if (!onChainCardInfo || onChainCardInfo.maxSupply === 0) {
                mintButton.disabled = true;
                mintButton.textContent = "Membaca Data...";
                mintNotice.textContent = "Membaca data kartu dari blockchain...";
                for (let retry = 0; retry < 5; retry++) {
                    await new Promise((resolve) => setTimeout(resolve, 2000));
                    try {
                        const info = await window.EcoSortWeb3.getCardInfo(selectedCardData.tokenId);
                        if (info && info.maxSupply > 0) {
                            onChainCardInfo = info;
                            editionInfoCol.hidden = false;
                            remainingBadge.textContent = `${info.remaining} / ${info.maxSupply}`;
                            break;
                        }
                    } catch (_) {}
                }
            }

            mintButton.textContent = "Cetak Edisi (Mint)";

            if (!connectedAccount) {
                mintButton.disabled = true;
                mintNotice.textContent = "Hubungkan dompet MetaMask untuk mencetak edisi kartu ini.";
                return;
            }

            // Anggap kartu "dinonaktifkan" atau "kuota habis" hanya jika onChainCardInfo.maxSupply > 0
            if (onChainCardInfo && onChainCardInfo.maxSupply > 0) {
                if (!onChainCardInfo.active) {
                    mintButton.disabled = true;
                    mintNotice.textContent = "Kartu ini sedang dinonaktifkan oleh administrator kontrak.";
                    return;
                }

                if (onChainCardInfo.remaining <= 0) {
                    mintButton.disabled = true;
                    mintNotice.textContent = "Kuota edisi untuk kartu ini sudah habis tercetak.";
                    return;
                }
            }

            // Cek penanda lokal edisi yang sudah dicetak pada sesi ini tanpa menunggu balanceOf
            const localMintKey = connectedAccount ? `${connectedAccount.toLowerCase()}:${selectedCardData.tokenId}` : "";
            if (localMintKey && locallyMintedEditions.has(localMintKey)) {
                mintButton.disabled = true;
                mintNotice.textContent = "Wallet ini sudah memiliki edisi kartu ini.";
                return;
            }

            if (window.EcoSortWeb3 && window.EcoSortWeb3.getBalance && connectedAccount) {
                try {
                    const balance = await window.EcoSortWeb3.getBalance(connectedAccount, selectedCardData.tokenId);
                    if (balance > 0n) {
                        mintButton.disabled = true;
                        mintNotice.textContent = "Wallet ini sudah memiliki edisi kartu ini.";
                        return;
                    }
                } catch (balErr) {
                    console.warn("Gagal membaca balance:", balErr);
                }
            }

            mintButton.disabled = false;
            mintNotice.textContent = "Kartu telah terbit di blockchain. Siap dicetak (1 edisi per wallet).";
            return;
        }

        // ── ALUR A: KARTU BELUM PUNYA TOKEN ID (TERBITKAN KARTU / KURATOR) ──────
        tokenIdBadge.textContent = "Belum Terbit";
        tokenIdBadge.style.color = "#89948b";
        editionInfoCol.hidden = true;

        mintButton.textContent = "Terbitkan Kartu (Kurator)";

        if (!connectedAccount) {
            mintButton.disabled = true;
            mintNotice.textContent = "Hubungkan dompet MetaMask kurator untuk menerbitkan kartu ini.";
            return;
        }

        if (!selectedCardData.metadataCid) {
            mintButton.disabled = true;
            mintNotice.textContent = "Metadata IPFS belum disiapkan. Silakan klik 'Persiapkan Metadata IPFS' terlebih dahulu.";
            return;
        }

        if (selectedCardData.ipfsMock) {
            mintButton.disabled = true;
            mintNotice.textContent = "Kartu ini memakai CID simulasi (mock). Unggah IPFS dengan PINATA_JWT asli untuk dapat menerbitkan ke Sepolia.";
            return;
        }

        if (!isCuratorUser) {
            mintButton.disabled = true;
            const shortAddr = window.EcoSortWeb3 ? window.EcoSortWeb3.shortAddress(connectedAccount) : connectedAccount;
            mintNotice.textContent = `Dompet ${shortAddr} bukan kurator terdaftar. Hanya kurator yang dapat menerbitkan kartu baru.`;
            return;
        }

        mintButton.disabled = false;
        mintNotice.textContent = "Data kartu dan otorisasi kurator siap. Klik untuk menerbitkan kartu ke smart contract Sepolia.";
    }

    // ==========================================
    // 6. EKSEKUSI TRANSAKSI ON-CHAIN
    // ==========================================

    mintButton.addEventListener("click", async () => {
        if (isTransacting || !selectedCardData || !connectedAccount || !window.EcoSortWeb3) {
            return;
        }

        isTransacting = true;
        mintButton.disabled = true;
        const originalButtonText = mintButton.textContent;

        // ─────────────────────────────────────────────────────────────────────
        // AKSI 1: TERBITKAN KARTU BARU (createCard oleh Kurator)
        // ─────────────────────────────────────────────────────────────────────
        if (!selectedCardData.tokenId) {
            mintNotice.textContent = "Menunggu konfirmasi di MetaMask...";
            mintButton.textContent = "Menunggu Wallet...";

            const metadataUri = selectedCardData.metadataUri || ("ipfs://" + selectedCardData.metadataCid);
            const maxSupply = selectedCardData.maxSupply || 50;
            const imageHash = selectedCardData.imageHash;

            try {
                if (!imageHash) {
                    throw new Error("imageHash kartu tidak ditemukan. Harap pastikan kartu telah melewati kurasi.");
                }

                const onSent = (txHash) => {
                    const url = window.EcoSortWeb3 ? window.EcoSortWeb3.txUrl(txHash) : `https://sepolia.etherscan.io/tx/${txHash}`;
                    mintNotice.innerHTML = `Transaksi dikirim, menunggu konfirmasi blok... <a href="${url}" target="_blank" rel="noopener" style="color: #247a3d; text-decoration: underline; font-weight: 600;">Lihat di Etherscan ↗</a>`;
                    mintButton.textContent = "Menunggu Konfirmasi Blok...";
                };

                let { tokenId, txHash } = await window.EcoSortWeb3.createCard(
                    {
                        category: selectedCardData.category,
                        maxSupply,
                        imageHash,
                        uri: metadataUri
                    },
                    onSent
                );

                // Jika tokenId null atau kosong, panggil findTokenIdByImageHash(imageHash)
                if (!tokenId || tokenId === "null" || String(tokenId).trim() === "") {
                    if (imageHash && window.EcoSortWeb3.findTokenIdByImageHash) {
                        try {
                            const foundId = await window.EcoSortWeb3.findTokenIdByImageHash(imageHash);
                            if (foundId) {
                                tokenId = foundId;
                            }
                        } catch (_) {}
                    }
                }

                // Jika tetap tidak ada, JANGAN simpan tokenId (jangan pernah menyimpan string "null")
                if (!tokenId || tokenId === "null" || String(tokenId).trim() === "") {
                    resultHeading.textContent = "Penerbitan Terkirim!";
                    resultSubheading.textContent = "Transaksi penerbitan kartu telah dikirim ke Ethereum Sepolia.";
                    resultStatus.textContent = "Menunggu Sinkronisasi Token ID";
                    resultStatus.style.color = "#8a651f";
                    resultTokenLabel.textContent = "Token ID";
                    resultTokenId.textContent = "Belum Terbaca";
                    editionNumberRow.hidden = true;
                    resultWallet.textContent = window.EcoSortWeb3.shortAddress(connectedAccount);
                    txEtherscanLink.href = window.EcoSortWeb3.txUrl(txHash);
                    mintResult.hidden = false;

                    mintNotice.textContent = "Transaksi berhasil, tetapi Token ID belum terbaca. Muat ulang halaman lalu klik Terbitkan lagi untuk sinkronisasi.";
                    mintButton.disabled = false;
                    mintButton.textContent = originalButtonText;
                    return;
                }

                // Tampilkan hasil sukses on-chain terlebih dahulu
                resultHeading.textContent = "Penerbitan Kartu Berhasil!";
                resultSubheading.textContent = "Kartu digital resmi diterbitkan on-chain di Ethereum Sepolia.";
                resultStatus.textContent = "Kartu Terbit (On-Chain)";
                resultStatus.style.color = "#247a3d";
                resultTokenLabel.textContent = "Token ID";
                resultTokenId.textContent = "#" + tokenId;
                editionNumberRow.hidden = true;
                resultWallet.textContent = window.EcoSortWeb3.shortAddress(connectedAccount);
                txEtherscanLink.href = window.EcoSortWeb3.txUrl(txHash);
                mintResult.hidden = false;

                mintNotice.textContent = `Selamat! Kartu berhasil diterbitkan dengan Token ID #${tokenId}.`;

                // Pisahkan penyimpanan lokal: jika updateCardInDatabase gagal, tetap tampilkan sukses on-chain
                selectedCardData.tokenId = String(tokenId);
                selectedCardData.txHash = txHash;

                // Catat ke riwayat lokal ecosortHistory (maks 200 entri)
                try {
                    if (window.EcoSortWeb3 && window.EcoSortWeb3.saveToHistory) {
                        window.EcoSortWeb3.saveToHistory({
                            type: "create",
                            account: connectedAccount,
                            tokenId: String(tokenId),
                            editionNumber: null,
                            txHash: txHash,
                            timestamp: Date.now()
                        });
                    }
                } catch (histErr) {
                    console.warn("Gagal mencatat riwayat penerbitan ke localStorage:", histErr);
                }

                try {
                    await updateCardInDatabase(selectedCardData);
                    sessionStorage.setItem("ecosortSelectedCard", JSON.stringify(selectedCardData));
                } catch (dbErr) {
                    console.error("Gagal menyimpan ke database lokal, mencoba ulang:", dbErr);
                    try {
                        await updateCardInDatabase(selectedCardData);
                        sessionStorage.setItem("ecosortSelectedCard", JSON.stringify(selectedCardData));
                    } catch (dbRetryErr) {
                        console.error("Gagal menyimpan ulang ke database lokal:", dbRetryErr);
                        mintNotice.textContent = `Kartu terbit on-chain (Token ID #${tokenId}), tetapi gagal disimpan ke database lokal. Harap catat Token ID #${tokenId} dan tautan transaksi Etherscan Anda.`;
                    }
                }

                // Ulangi getCardInfo(tokenId) hingga 10 kali dengan jeda 2 detik sampai maxSupply > 0
                for (let attempt = 0; attempt < 10; attempt++) {
                    await new Promise((resolve) => setTimeout(resolve, 2000));
                    try {
                        const info = await window.EcoSortWeb3.getCardInfo(tokenId);
                        if (info && info.maxSupply > 0) {
                            onChainCardInfo = info;
                            editionInfoCol.hidden = false;
                            remainingBadge.textContent = `${info.remaining} / ${info.maxSupply}`;
                            break;
                        }
                    } catch (_) {}
                }

                await updateActionState();
            } catch (err) {
                console.error("Gagal menerbitkan kartu:", err);
                const friendlyMsg = window.EcoSortWeb3.translateError(err);
                const isImageHashUsed =
                    err?.revert?.name === "ImageHashUsed" ||
                    (typeof err?.message === "string" && (err.message.includes("ImageHashUsed") || err.message.includes("pernah dijadikan kartu"))) ||
                    (friendlyMsg && friendlyMsg.includes("pernah dijadikan kartu"));

                if (isImageHashUsed && imageHash && window.EcoSortWeb3.findTokenIdByImageHash) {
                    try {
                        mintNotice.textContent = "Mencari Token ID di blockchain...";
                        const existingTokenId = await window.EcoSortWeb3.findTokenIdByImageHash(imageHash);
                        if (existingTokenId) {
                            selectedCardData.tokenId = String(existingTokenId);
                            try {
                                await updateCardInDatabase(selectedCardData);
                                sessionStorage.setItem("ecosortSelectedCard", JSON.stringify(selectedCardData));
                            } catch (_) {}
                            mintNotice.textContent = `Kartu ini sudah diterbitkan on-chain sebelumnya (Token ID #${existingTokenId}). Data lokal disinkronkan.`;
                            await updateActionState();
                            return;
                        }
                    } catch (findErr) {
                        console.error("Gagal mencari tokenId on-chain:", findErr);
                    }
                }

                mintNotice.textContent = "Penerbitan kartu gagal: " + friendlyMsg;
                mintButton.disabled = false;
                mintButton.textContent = originalButtonText;
            } finally {
                isTransacting = false;
            }
            return;
        }

        // ─────────────────────────────────────────────────────────────────────
        // AKSI 2: CETAK EDISI KARTU (mintEdition oleh Pengguna)
        // ─────────────────────────────────────────────────────────────────────
        mintNotice.textContent = "Menunggu konfirmasi di MetaMask...";
        mintButton.textContent = "Menunggu Wallet...";

        const previousMinted = (onChainCardInfo && onChainCardInfo.minted) || 0;

        try {
            const onSent = (txHash) => {
                const url = window.EcoSortWeb3 ? window.EcoSortWeb3.txUrl(txHash) : `https://sepolia.etherscan.io/tx/${txHash}`;
                mintNotice.innerHTML = `Transaksi dikirim, menunggu konfirmasi blok... <a href="${url}" target="_blank" rel="noopener" style="color: #247a3d; text-decoration: underline; font-weight: 600;">Lihat di Etherscan ↗</a>`;
                mintButton.textContent = "Mencetak Edisi (Pending)...";
            };

            const { editionNumber, txHash } = await window.EcoSortWeb3.mintEdition(
                selectedCardData.tokenId,
                onSent
            );

            // Simpan penanda lokal agar updateActionState langsung memperlakukan sebagai sudah memiliki edisi
            if (connectedAccount && selectedCardData.tokenId) {
                locallyMintedEditions.add(`${connectedAccount.toLowerCase()}:${selectedCardData.tokenId}`);
            }

            // Tampilkan hasil sukses
            resultHeading.textContent = "Pencetakan Edisi Berhasil!";
            resultSubheading.textContent = "Edisi kartu edukasi telah berhasil dicetak ke dompet Anda.";
            resultStatus.textContent = "Edisi Dicetak";
            resultStatus.style.color = "#247a3d";
            resultTokenLabel.textContent = "Token ID";
            resultTokenId.textContent = "#" + selectedCardData.tokenId;

            if (editionNumber) {
                editionNumberRow.hidden = false;
                resultEditionNumber.textContent = `#${editionNumber}`;
            } else {
                editionNumberRow.hidden = true;
            }

            resultWallet.textContent = window.EcoSortWeb3.shortAddress(connectedAccount);
            txEtherscanLink.href = window.EcoSortWeb3.txUrl(txHash);
            mintResult.hidden = false;

            mintNotice.textContent = editionNumber
                ? `Selamat! Edisi #${editionNumber} dari kartu #${selectedCardData.tokenId} berhasil dicetak!`
                : `Selamat! Edisi kartu #${selectedCardData.tokenId} berhasil dicetak!`;

            // Catat ke riwayat lokal ecosortHistory (maks 200 entri)
            try {
                if (window.EcoSortWeb3 && window.EcoSortWeb3.saveToHistory) {
                    window.EcoSortWeb3.saveToHistory({
                        type: "mint",
                        account: connectedAccount,
                        tokenId: String(selectedCardData.tokenId),
                        editionNumber: editionNumber ? String(editionNumber) : null,
                        txHash: txHash,
                        timestamp: Date.now()
                    });
                }
            } catch (histErr) {
                console.warn("Gagal mencatat riwayat mint ke localStorage:", histErr);
            }

            // Ulangi getCardInfo hingga 10 kali (jeda 2 detik) sampai info.minted lebih besar dari nilai sebelum mint
            for (let attempt = 0; attempt < 10; attempt++) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
                try {
                    const info = await window.EcoSortWeb3.getCardInfo(selectedCardData.tokenId);
                    if (info && info.minted > previousMinted) {
                        onChainCardInfo = info;
                        editionInfoCol.hidden = false;
                        remainingBadge.textContent = `${info.remaining} / ${info.maxSupply}`;
                        break;
                    }
                } catch (_) {}
            }

            await updateActionState();
        } catch (err) {
            console.error("Gagal mencetak edisi:", err);
            const friendlyMsg = window.EcoSortWeb3.translateError(err);
            mintNotice.textContent = "Pencetakan gagal: " + friendlyMsg;
            mintButton.disabled = false;
            mintButton.textContent = originalButtonText;
        } finally {
            isTransacting = false;
        }
    });

    // ==========================================
    // 7. EVENT METAMASK
    // ==========================================

    connectButton.addEventListener("click", connectMetaMask);

    if (window.ethereum) {
        window.ethereum.on("accountsChanged", async function (accounts) {
            if (!accounts || accounts.length === 0) {
                await updateWallet(null, null);
            } else {
                const chainId = await window.ethereum.request({ method: "eth_chainId" });
                await updateWallet(accounts[0], chainId);
            }
        });

        window.ethereum.on("chainChanged", async function (chainId) {
            const accounts = await window.ethereum.request({ method: "eth_accounts" });
            if (accounts && accounts.length > 0) {
                await updateWallet(accounts[0], chainId);
            } else {
                await updateWallet(null, chainId);
            }
        });
    }

    // Inisialisasi halaman
    loadSelectedCard();
    checkExistingConnection();
})();
