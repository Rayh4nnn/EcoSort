// =========================================
// ECOSORT - WEB3 HELPER (ethers v6 + MetaMask)
// Muat berurutan di HTML:
//   1) ethers UMD (CDN)   2) config.js   3) contract-abi.js   4) web3.js
// =========================================
(function () {
    "use strict";

    const cfg = window.ECOSORT_CONFIG || {};
    const ABI = window.ECOSORT_ABI;

    const CHAIN_ID_HEX = cfg.CHAIN_ID_HEX || "0xaa36a7";
    const PUBLIC_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
    const EXPLORER = "https://sepolia.etherscan.io";
    const CATEGORIES = ["Organik", "Plastik", "Kertas"];

    // Daftar RPC untuk membaca log event getMintHistory (fallback jika terjadi pruned history)
    const LOG_RPCS = [
        ...(cfg.LOG_RPC_URL ? [cfg.LOG_RPC_URL] : []),
        PUBLIC_RPC,
        "https://eth-sepolia.api.onfinality.io/public",
        "https://sepolia.drpc.org",
        "https://1rpc.io/sepolia"
    ];

    // Status kesehatan RPC selama sesi
    const badRpcs = new Set();
    const busyRpcUntil = {}; // rpcUrl -> timestamp (ms) sampai kapan dianggap sibuk (429)
    const rpcChunkFailCounts = {}; // rpcUrl -> jumlah potongan yang gagal 2x berturut-turut
    const rpcProviderInstances = {};

    function isRateLimited(err) {
        if (!err) return false;
        if (err.status === 429) return true;
        if (err.info && err.info.response && err.info.response.status === 429) return true;
        var msg = "";
        try {
            msg = (err.message || "") + " " + (err.shortMessage || "") + " " + (err.code || "") + " " + (err.data || "");
        } catch (_) {}
        return msg.includes("429") || /too many requests/i.test(msg);
    }

    function getRpcProvider(url) {
        if (!rpcProviderInstances[url]) {
            rpcProviderInstances[url] = new ethers.JsonRpcProvider(url, 11155111, { staticNetwork: true });
        }
        return rpcProviderInstances[url];
    }

    const ERROR_MESSAGES = {
        NotCurator: "Hanya kurator yang boleh membuat kartu.",
        ImageHashUsed: "Gambar ini sudah pernah dijadikan kartu.",
        InvalidCategory: "Kategori kartu tidak valid.",
        InvalidMaxSupply: "Kuota edisi tidak valid (harus 1 sampai 1000).",
        InvalidTokenId: "Kartu tidak ditemukan.",
        CardNotActive: "Kartu ini sedang tidak aktif.",
        QuotaExceeded: "Kuota edisi kartu ini sudah habis.",
        AlreadyMinted: "Wallet ini sudah memiliki edisi kartu ini.",
        SoulboundTransfer: "Kartu tidak dapat dipindahtangankan."
    };

    // ---------- Persiapan ----------

    function assertReady() {
        if (!window.ethers) {
            throw new Error("Library ethers belum termuat. Periksa koneksi internet.");
        }
        if (!ABI) {
            throw new Error("ABI kontrak belum tersedia (contract-abi.js).");
        }
        if (!cfg.CONTRACT_ADDRESS) {
            throw new Error("Alamat kontrak belum diisi di config.js.");
        }
    }

    function hasWallet() {
        return Boolean(window.ethereum);
    }

    // ---------- Wallet & jaringan ----------

    async function ensureSepolia() {
        const current = await window.ethereum.request({ method: "eth_chainId" });

        if (current.toLowerCase() === CHAIN_ID_HEX.toLowerCase()) {
            return;
        }

        try {
            await window.ethereum.request({
                method: "wallet_switchEthereumChain",
                params: [{ chainId: CHAIN_ID_HEX }]
            });
        } catch (error) {
            if (error.code === 4902) {
                await window.ethereum.request({
                    method: "wallet_addEthereumChain",
                    params: [{
                        chainId: CHAIN_ID_HEX,
                        chainName: "Sepolia",
                        nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
                        rpcUrls: [PUBLIC_RPC],
                        blockExplorerUrls: [EXPLORER]
                    }]
                });
            } else if (error.code === 4001) {
                throw new Error("Perpindahan jaringan ke Sepolia dibatalkan.");
            } else {
                throw error;
            }
        }
    }

    async function connect() {
        if (!hasWallet()) {
            throw new Error("MetaMask belum terpasang. Silakan instal ekstensi MetaMask.");
        }

        const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
        await ensureSepolia();
        return accounts[0];
    }

    async function getAccount() {
        if (!hasWallet()) {
            return null;
        }

        try {
            const accounts = await window.ethereum.request({ method: "eth_accounts" });
            return (accounts && accounts.length > 0) ? accounts[0] : null;
        } catch (_) {
            return null;
        }
    }

    function onAccountsChanged(callback) {
        if (!hasWallet() || typeof callback !== "function") {
            return;
        }

        window.ethereum.on("accountsChanged", function (accounts) {
            const account = (accounts && accounts.length > 0) ? accounts[0] : null;
            callback(account);
        });
    }

    // ---------- Kontrak ----------

    // Pembacaan memakai RPC publik Sepolia agar tidak bergantung jaringan wallet.
    function getReadContract() {
        assertReady();
        const provider = new ethers.JsonRpcProvider(PUBLIC_RPC, ethers.Network.from(11155111), { staticNetwork: true });
        return new ethers.Contract(cfg.CONTRACT_ADDRESS, ABI, provider);
    }

    async function getWriteContract() {
        assertReady();

        if (!hasWallet()) {
            throw new Error("MetaMask belum terpasang.");
        }

        await ensureSepolia();

        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        return new ethers.Contract(cfg.CONTRACT_ADDRESS, ABI, signer);
    }

    async function isCurator(address) {
        return getReadContract().isCurator(address);
    }

    async function getCardInfo(tokenId) {
        const contract = getReadContract();

        const [card, remaining] = await Promise.all([
            contract.cards(tokenId),
            contract.remaining(tokenId)
        ]);

        return {
            tokenId: String(tokenId),
            category: CATEGORIES[Number(card.category)] || "-",
            maxSupply: Number(card.maxSupply),
            minted: Number(card.minted),
            remaining: Number(remaining),
            imageHash: card.imageHash,
            uri: card.uri,
            active: card.active
        };
    }

    // Kartu yang dimiliki sebuah wallet (saldo > 0)
    async function getCollection(address) {
        const contract = getReadContract();
        const next = Number(await contract.nextTokenId());

        if (next <= 1) {
            return [];
        }

        const ids = [];
        for (let i = 1; i < next; i++) {
            ids.push(i);
        }

        const balances = await contract.balanceOfBatch(ids.map(() => address), ids);

        return ids.filter((id, index) => balances[index] > 0n);
    }

    // Saldo edisi untuk kartu tertentu (balanceOf)
    async function getBalance(address, tokenId) {
        assertReady();
        const contract = getReadContract();
        const balance = await contract.balanceOf(address, tokenId);
        return BigInt(balance);
    }

    // Mencari tokenId on-chain berdasarkan imageHash (1 .. nextTokenId - 1)
    async function findTokenIdByImageHash(imageHash) {
        if (!imageHash) return null;
        assertReady();
        const contract = getReadContract();
        const next = Number(await contract.nextTokenId());
        const target = String(imageHash).toLowerCase();

        for (let i = 1; i < next; i++) {
            try {
                const card = await contract.cards(i);
                if (card && card.imageHash && String(card.imageHash).toLowerCase() === target) {
                    return String(i);
                }
            } catch (_) {}
        }
        return null;
    }

    async function createCard({ category, maxSupply, imageHash, uri }, onSent) {
        const index = typeof category === "string"
            ? CATEGORIES.indexOf(category)
            : Number(category);

        if (index < 0 || index >= CATEGORIES.length) {
            throw new Error("Kategori kartu tidak valid.");
        }

        const contract = await getWriteContract();
        const tx = await contract.createCard(index, maxSupply, imageHash, uri);

        if (typeof onSent === "function") {
            try {
                onSent(tx.hash);
            } catch (e) {
                console.warn("onSent callback error:", e);
            }
        }

        const receipt = await tx.wait();

        let tokenId = null;

        for (const log of receipt.logs) {
            try {
                const parsed = contract.interface.parseLog(log);
                if (parsed && parsed.name === "CardCreated") {
                    tokenId = parsed.args.tokenId.toString();
                    break;
                }
            } catch (_) {
                // log dari kontrak lain
            }
        }

        return { tokenId, txHash: tx.hash };
    }

    async function mintEdition(tokenId, onSent) {
        const contract = await getWriteContract();
        const tx = await contract.mintEdition(tokenId);

        if (typeof onSent === "function") {
            try {
                onSent(tx.hash);
            } catch (e) {
                console.warn("onSent callback error:", e);
            }
        }

        const receipt = await tx.wait();

        let editionNumber = null;

        for (const log of receipt.logs) {
            try {
                const parsed = contract.interface.parseLog(log);
                if (parsed && parsed.name === "EditionMinted") {
                    editionNumber = parsed.args.editionNumber.toString();
                    break;
                }
            } catch (_) {
                // log dari kontrak lain
            }
        }

        return { editionNumber, txHash: tx.hash };
    }

    // ---------- Utilitas ----------

    // SHA-256 sebagai bytes32 (0x...). Sama dengan image_hash dari backend.
    async function sha256Hex(blob) {
        const buffer = await blob.arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", buffer);
        const hex = Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
        return "0x" + hex;
    }

    function shortAddress(address) {
        return address ? address.slice(0, 6) + "..." + address.slice(-4) : "-";
    }

    function txUrl(hash) {
        return EXPLORER + "/tx/" + hash;
    }

    function addressUrl(address) {
        return EXPLORER + "/address/" + address;
    }

    function ipfsUrl(uri) {
        const gateway = cfg.IPFS_GATEWAY || "https://ipfs.io/ipfs/";
        return String(uri || "").replace(/^ipfs:\/\//, gateway);
    }

    // Terjemahkan error ethers/MetaMask/kontrak menjadi pesan yang ramah.
    function translateError(error) {
        if (!error) {
            return "Terjadi kesalahan yang tidak diketahui.";
        }

        if (error.code === 4001 || error.code === "ACTION_REJECTED") {
            return "Transaksi dibatalkan di wallet.";
        }

        let name = error.revert && error.revert.name;

        if (!name && ABI && window.ethers) {
            const iface = new ethers.Interface(ABI);
            const candidates = [
                error.data,
                error.info?.error?.data,
                error.error?.data,
                error.data?.data
            ];

            for (const dataCandidate of candidates) {
                if (dataCandidate && typeof dataCandidate === "string" && dataCandidate.startsWith("0x")) {
                    try {
                        const parsed = iface.parseError(dataCandidate);
                        if (parsed && parsed.name) {
                            name = parsed.name;
                            break;
                        }
                    } catch (_) {}
                }
            }
        }

        if (name && ERROR_MESSAGES[name]) {
            return ERROR_MESSAGES[name];
        }

        if (error.code === "INSUFFICIENT_FUNDS") {
            return "Saldo ETH Sepolia tidak cukup untuk biaya gas.";
        }

        return error.shortMessage || error.message || "Transaksi gagal.";
    }

    // ---------- Riwayat minting & Penyimpanan Lokal ----------

    /**
     * Simpan entri transaksi tunggal ke localStorage "ecosortHistory"
     * Maksimal 200 entri, deduplikasi berdasarkan txHash.
     */
    function saveToHistory(entry) {
        if (!entry || !entry.txHash) return;
        try {
            var raw = localStorage.getItem("ecosortHistory");
            var list = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(list)) list = [];

            var txLower = String(entry.txHash).toLowerCase();
            var exists = list.some(function (item) {
                return item && item.txHash && String(item.txHash).toLowerCase() === txLower;
            });

            if (!exists) {
                list.unshift({
                    type: entry.type || "mint",
                    account: String(entry.account || "").toLowerCase(),
                    tokenId: String(entry.tokenId || ""),
                    editionNumber: entry.editionNumber !== null && entry.editionNumber !== undefined ? String(entry.editionNumber) : null,
                    txHash: entry.txHash,
                    timestamp: entry.timestamp || Date.now()
                });
                if (list.length > 200) {
                    list = list.slice(0, 200);
                }
                localStorage.setItem("ecosortHistory", JSON.stringify(list));
            }
        } catch (e) {
            console.warn("Gagal menyimpan ke ecosortHistory:", e);
        }
    }

    /**
     * Simpan banyak entri ke localStorage "ecosortHistory" sekaligus.
     */
    function saveHistoryEntries(entries) {
        if (!entries || !entries.length) return;
        try {
            var raw = localStorage.getItem("ecosortHistory");
            var list = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(list)) list = [];

            var txMap = {};
            list.forEach(function (item) {
                if (item && item.txHash) {
                    txMap[String(item.txHash).toLowerCase()] = true;
                }
            });

            var added = false;
            entries.forEach(function (entry) {
                if (!entry || !entry.txHash) return;
                var txLower = String(entry.txHash).toLowerCase();
                if (!txMap[txLower]) {
                    txMap[txLower] = true;
                    list.unshift({
                        type: entry.type || "mint",
                        account: String(entry.account || "").toLowerCase(),
                        tokenId: String(entry.tokenId || ""),
                        editionNumber: entry.editionNumber !== null && entry.editionNumber !== undefined ? String(entry.editionNumber) : null,
                        txHash: entry.txHash,
                        timestamp: entry.timestamp || Date.now()
                    });
                    added = true;
                }
            });

            if (added) {
                list.sort(function (a, b) {
                    return (b.timestamp || 0) - (a.timestamp || 0);
                });
                if (list.length > 200) {
                    list = list.slice(0, 200);
                }
                localStorage.setItem("ecosortHistory", JSON.stringify(list));
            }
        } catch (e) {
            console.warn("Gagal menyimpan ke ecosortHistory:", e);
        }
    }

    /**
     * Ambil entri riwayat lokal untuk akun tertentu (atau semua jika account kosong)
     */
    function getLocalHistory(account) {
        try {
            var raw = localStorage.getItem("ecosortHistory");
            var list = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(list)) return [];
            if (!account) return list;
            var accLower = String(account).toLowerCase();
            return list.filter(function (item) {
                return item && item.account && String(item.account).toLowerCase() === accLower;
            });
        } catch (_) {
            return [];
        }
    }

    /**
     * Ambil riwayat EditionMinted untuk sebuah alamat.
     * Menggunakan multi-RPC fallback dan retry per chunk 9000 blok.
     * Mengembalikan { events: [...], limited: boolean, partial: boolean, failedRanges: [...] }
     */
    async function getMintHistory(address) {
        assertReady();

        function getCandidateRpcs() {
            var now = Date.now();
            var list = LOG_RPCS.filter(function (url) {
                if (badRpcs.has(url)) return false;
                if (busyRpcUntil[url] && busyRpcUntil[url] > now) return false;
                return true;
            });
            if (list.length === 0) {
                list = [PUBLIC_RPC];
            }
            var good = null;
            try {
                good = sessionStorage.getItem("ecosortGoodLogRpc");
            } catch (_) {}
            if (good && list.includes(good)) {
                list = [good, ...list.filter(function (u) { return u !== good; })];
            }
            return list;
        }

        // Cari latestBlock menggunakan RPC kandidat
        var activeRpcs = getCandidateRpcs();
        var latestBlock = 0;
        for (var i = 0; i < activeRpcs.length; i++) {
            try {
                var p = getRpcProvider(activeRpcs[i]);
                latestBlock = Number(await p.getBlockNumber());
                if (latestBlock > 0) break;
            } catch (_) {}
        }
        if (!latestBlock) {
            latestBlock = 12200000;
        }

        var deployBlock = (cfg.DEPLOY_BLOCK && cfg.DEPLOY_BLOCK > 0)
            ? cfg.DEPLOY_BLOCK
            : Math.max(0, latestBlock - 40000);
        var limited = !(cfg.DEPLOY_BLOCK && cfg.DEPLOY_BLOCK > 0);

        var CHUNK = 9000;
        var allEvents = [];
        var partial = false;
        var failedRanges = [];
        var consecutiveFailedChunks = 0;

        for (var from = deployBlock; from <= latestBlock; from += CHUNK + 1) {
            var to = Math.min(from + CHUNK, latestBlock);
            var chunkLogs = null;
            var chunkSucceeded = false;

            // Prioritaskan RPC yang berhasil terakhir dan saring RPC yang sibuk/buruk
            var candidateRpcs = getCandidateRpcs();

            for (var r = 0; r < candidateRpcs.length; r++) {
                var rpcUrl = candidateRpcs[r];
                var provider = getRpcProvider(rpcUrl);
                var contractInstance = new ethers.Contract(cfg.CONTRACT_ADDRESS, ABI, provider);
                var rpcSuccess = false;
                var rateLimited = false;

                // Maksimal 2 percobaan (bukan 3). Jika 429 / Too Many Requests, tandai sibuk 60 detik dan jangan ulangi.
                for (var attempt = 1; attempt <= 2; attempt++) {
                    try {
                        var filter = contractInstance.filters.EditionMinted(null, address);
                        chunkLogs = await contractInstance.queryFilter(filter, from, to);
                        rpcSuccess = true;
                        break;
                    } catch (err) {
                        if (isRateLimited(err)) {
                            rateLimited = true;
                            // Tandai RPC tersebut buruk selama 60 detik dan langsung lanjut ke RPC berikutnya
                            busyRpcUntil[rpcUrl] = Date.now() + 60000;
                            break;
                        }
                        if (attempt < 2) {
                            await new Promise(function (res) { setTimeout(res, 600); });
                        }
                    }
                }

                if (rpcSuccess) {
                    chunkSucceeded = true;
                    // Ingat RPC terakhir yang berhasil menjawab eth_getLogs
                    try {
                        sessionStorage.setItem("ecosortGoodLogRpc", rpcUrl);
                    } catch (_) {}
                    break;
                } else if (!rateLimited) {
                    // Gagal 2 kali berturut-turut pada potongan ini
                    rpcChunkFailCounts[rpcUrl] = (rpcChunkFailCounts[rpcUrl] || 0) + 1;
                    if (rpcChunkFailCounts[rpcUrl] >= 2) {
                        badRpcs.add(rpcUrl);
                    }
                }
            }

            if (chunkSucceeded && chunkLogs) {
                consecutiveFailedChunks = 0;
                for (var j = 0; j < chunkLogs.length; j++) {
                    var log = chunkLogs[j];
                    allEvents.push({
                        type: "mint",
                        tokenId: log.args.tokenId.toString(),
                        to: log.args.to,
                        editionNumber: log.args.editionNumber.toString(),
                        blockNumber: log.blockNumber,
                        transactionHash: log.transactionHash,
                        timestamp: null
                    });
                }
            } else {
                console.warn("getMintHistory: semua RPC gagal untuk blok " + from + "-" + to);
                failedRanges.push({ from: from, to: to });
                partial = true;
                consecutiveFailedChunks++;
                if (consecutiveFailedChunks >= 3) {
                    console.warn("getMintHistory: 3 potongan berturut-turut gagal, pemindaian dihentikan.");
                    break;
                }
            }

            // Pindai potongan secara berurutan dengan jeda 150 ms antar potongan agar tidak melebihi batas laju
            if (to < latestBlock) {
                await new Promise(function (res) { setTimeout(res, 150); });
            }
        }

        // Ambil timestamp unik per blok (max 10 paralel)
        var blockTimestamps = {};
        var uniqueBlocks = [];
        for (var k = 0; k < allEvents.length; k++) {
            var bn = allEvents[k].blockNumber;
            if (blockTimestamps[bn] === undefined) {
                blockTimestamps[bn] = null;
                uniqueBlocks.push(bn);
            }
        }

        if (uniqueBlocks.length > 0) {
            var tsProvider = getRpcProvider(PUBLIC_RPC);
            for (var bi = 0; bi < uniqueBlocks.length; bi += 10) {
                var batch = uniqueBlocks.slice(bi, bi + 10);
                var results = await Promise.allSettled(
                    batch.map(function (b) { return tsProvider.getBlock(b); })
                );
                for (var ri = 0; ri < results.length; ri++) {
                    if (results[ri].status === "fulfilled" && results[ri].value) {
                        blockTimestamps[batch[ri]] = results[ri].value.timestamp;
                    }
                }
            }
        }

        for (var m = 0; m < allEvents.length; m++) {
            allEvents[m].timestamp = blockTimestamps[allEvents[m].blockNumber] || null;
        }

        // Urutkan terbaru dulu
        allEvents.sort(function (a, b) { return b.blockNumber - a.blockNumber; });

        // Tambahkan setiap event on-chain yang ditemukan ke localStorage ecosortHistory
        saveHistoryEntries(allEvents.map(function (ev) {
            return {
                type: "mint",
                account: ev.to || address,
                tokenId: ev.tokenId,
                editionNumber: ev.editionNumber,
                txHash: ev.transactionHash,
                timestamp: ev.timestamp ? ev.timestamp * 1000 : Date.now()
            };
        }));

        return {
            events: allEvents,
            limited: limited,
            partial: partial,
            failedRanges: failedRanges
        };
    }

    /**
     * Saldo ETH (formatted string, 4 desimal) untuk alamat yang diberikan.
     * Memakai browser provider agar hasilnya sesuai jaringan wallet pengguna.
     */
    async function getEthBalance(address) {
        if (!window.ethers || !window.ethereum) return "0";
        var provider = new ethers.BrowserProvider(window.ethereum);
        var balance = await provider.getBalance(address);
        return ethers.formatEther(balance);
    }

    /**
     * Nama jaringan berdasarkan chainId hex.
     */
    function getNetworkName(chainId) {
        var networks = {
            "0x1": "Ethereum Mainnet",
            "0xaa36a7": "Sepolia Testnet",
            "0x89": "Polygon Mainnet",
            "0x13882": "Polygon Amoy Testnet",
            "0x38": "BNB Smart Chain",
            "0x61": "BNB Testnet"
        };
        if (!chainId) return "-";
        var id = chainId.toLowerCase();
        return networks[id] || ("Jaringan tidak dikenal (" + chainId + ")");
    }

    window.EcoSortWeb3 = {
        CATEGORIES,
        hasWallet,
        getAccount,
        onAccountsChanged,
        connect,
        ensureSepolia,
        isCurator,
        getCardInfo,
        getCollection,
        getBalance,
        findTokenIdByImageHash,
        createCard,
        mintEdition,
        getMintHistory,
        saveToHistory,
        saveHistoryEntries,
        getLocalHistory,
        LOG_RPCS,
        getEthBalance,
        getNetworkName,
        sha256Hex,
        shortAddress,
        txUrl,
        addressUrl,
        ipfsUrl,
        translateError
    };
})();
