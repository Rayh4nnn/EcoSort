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
        const provider = new ethers.JsonRpcProvider(PUBLIC_RPC);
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
        sha256Hex,
        shortAddress,
        txUrl,
        addressUrl,
        ipfsUrl,
        translateError
    };
})();
