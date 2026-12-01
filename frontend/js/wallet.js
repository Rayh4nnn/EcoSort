(function () {
    "use strict";

    // ---------- Elemen DOM ----------

    var connectButton     = document.getElementById("connectWallet");
    var disconnectButton  = document.getElementById("disconnectWallet");
    var walletStatus      = document.getElementById("walletStatus");
    var walletInfo        = document.getElementById("walletInfo");
    var walletAddress     = document.getElementById("walletAddress");
    var walletNetwork     = document.getElementById("walletNetwork");
    var walletChainId     = document.getElementById("walletChainId");
    var walletBalance     = document.getElementById("walletBalance");
    var networkWarning    = document.getElementById("networkWarning");
    var switchSepoliaBtn  = document.getElementById("switchSepolia");

    var collectionSection = document.getElementById("collectionSection");
    var collectionLoading = document.getElementById("collectionLoading");
    var collectionError   = document.getElementById("collectionError");
    var collectionErrorMsg= document.getElementById("collectionErrorMsg");
    var collectionRetry   = document.getElementById("collectionRetry");
    var collectionEmpty   = document.getElementById("collectionEmpty");
    var collectionGrid    = document.getElementById("collectionGrid");

    var historySection       = document.getElementById("historySection");
    var historyLoading       = document.getElementById("historyLoading");
    var historyError         = document.getElementById("historyError");
    var historyErrorMsg      = document.getElementById("historyErrorMsg");
    var historyRetry         = document.getElementById("historyRetry");
    var historyFallback      = document.getElementById("historyFallback");
    var historyFallbackRetry = document.getElementById("historyFallbackRetry");
    var historyOwnedList     = document.getElementById("historyOwnedList");
    var historyNote          = document.getElementById("historyNote");
    var historyEmpty         = document.getElementById("historyEmpty");
    var historyList          = document.getElementById("historyList");

    var currentAccount = null;
    var currentChainId = null;

    // Menyimpan daftar tokenId yang dimiliki akun saat ini untuk fallback Riwayat
    var currentOwnedTokenIds = [];

    // Cache riwayat hanya untuk data yang sukses penuh (bukan partial)
    var historyCache = {};

    var SEPOLIA = "0xaa36a7";
    var W3 = window.EcoSortWeb3 || {};

    // ---------- Utilitas ----------

    function shortAddr(a) {
        return a ? a.slice(0, 6) + "..." + a.slice(-4) : "-";
    }

    function formatEth(val) {
        var n = parseFloat(val);
        if (isNaN(n)) return "0 ETH";
        return n.toFixed(4) + " ETH";
    }

    function formatTimestamp(ts) {
        if (!ts) return "-";
        var d = new Date(ts);
        return d.toLocaleDateString("id-ID", {
            day: "numeric", month: "short", year: "numeric"
        }) + " " + d.toLocaleTimeString("id-ID", {
            hour: "2-digit", minute: "2-digit"
        });
    }

    function isSepolia(chainId) {
        return chainId && chainId.toLowerCase() === SEPOLIA;
    }

    // ---------- IndexedDB helper ----------

    function openCardsDB() {
        return new Promise(function (resolve, reject) {
            var request = indexedDB.open("EcoSortDB", 1);
            request.onupgradeneeded = function (event) {
                var db = event.target.result;
                if (!db.objectStoreNames.contains("cards")) {
                    db.createObjectStore("cards", { keyPath: "id" });
                }
            };
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error); };
        });
    }

    function findLocalCard(db, tokenId) {
        return new Promise(function (resolve) {
            try {
                var tx = db.transaction("cards", "readonly");
                var store = tx.objectStore("cards");
                var all = store.openCursor();
                var found = null;
                all.onsuccess = function (event) {
                    var cursor = event.target.result;
                    if (!cursor) { resolve(found); return; }
                    var card = cursor.value;
                    if (card.tokenId && String(card.tokenId) === String(tokenId)) {
                        found = card;
                        resolve(found);
                        return;
                    }
                    cursor.continue();
                };
                all.onerror = function () { resolve(null); };
            } catch (_) { resolve(null); }
        });
    }

    // ---------- Update wallet ----------

    async function updateWallet(account, chainId) {
        currentAccount = account;
        currentChainId = chainId;

        if (!account) {
            walletInfo.hidden = true;
            disconnectButton.hidden = true;
            connectButton.hidden = false;
            connectButton.disabled = false;
            connectButton.textContent = "Connect MetaMask";
            walletStatus.textContent = "Wallet belum terhubung.";
            if (networkWarning) networkWarning.hidden = true;
            collectionSection.hidden = true;
            historySection.hidden = true;
            return;
        }

        walletAddress.textContent = shortAddr(account);
        var networkName = W3.getNetworkName
            ? W3.getNetworkName(chainId)
            : (chainId || "-");
        walletNetwork.textContent = networkName;
        walletChainId.textContent = chainId || "-";

        // Saldo ETH (dibaca dari provider wallet jika terhubung)
        walletBalance.textContent = "Memuat…";
        try {
            var bal = W3.getEthBalance
                ? await W3.getEthBalance(account)
                : "0";
            walletBalance.textContent = formatEth(bal);
        } catch (_) {
            walletBalance.textContent = "– ETH";
        }

        walletInfo.hidden = false;
        disconnectButton.hidden = false;
        connectButton.hidden = true;
        walletStatus.textContent = "Wallet berhasil terhubung.";

        // Peringatan jaringan jika bukan Sepolia
        if (networkWarning) {
            if (!isSepolia(chainId)) {
                networkWarning.hidden = false;
            } else {
                networkWarning.hidden = true;
            }
        }

        // Koleksi dan Riwayat tetap ditampilkan dan dimuat dari Sepolia (RPC publik)
        collectionSection.hidden = false;
        historySection.hidden = false;
        loadCollection();
        loadHistory();
    }

    // ---------- Connect / Disconnect ----------

    async function connectWallet() {
        if (!W3.hasWallet || !W3.hasWallet()) {
            walletStatus.textContent =
                "MetaMask belum terpasang. Silakan instal ekstensi MetaMask terlebih dahulu.";
            return;
        }

        try {
            connectButton.disabled = true;
            connectButton.textContent = "Menghubungkan...";

            var account = await W3.connect();

            var chainId = await window.ethereum.request({
                method: "eth_chainId"
            });

            updateWallet(account, chainId);

        } catch (error) {
            if (error.code === 4001) {
                walletStatus.textContent =
                    "Permintaan koneksi ditolak oleh pengguna.";
            } else {
                walletStatus.textContent =
                    "Koneksi gagal: " + (error.message || error);
            }
            connectButton.disabled = false;
            connectButton.textContent = "Connect MetaMask";
        }
    }

    function disconnectWallet() {
        currentAccount = null;
        currentChainId = null;
        currentOwnedTokenIds = [];
        historyCache = {};
        updateWallet(null, null);
    }

    // ---------- Koleksi ----------

    async function loadCollection() {
        if (!currentAccount) return;

        collectionLoading.hidden = false;
        collectionError.hidden = true;
        collectionEmpty.hidden = true;
        collectionGrid.innerHTML = "";

        try {
            var tokenIds = await W3.getCollection(currentAccount);
            currentOwnedTokenIds = tokenIds || [];

            collectionLoading.hidden = true;

            if (!tokenIds || tokenIds.length === 0) {
                collectionEmpty.hidden = false;
                return;
            }

            var db = null;
            try { db = await openCardsDB(); } catch (_) {}

            // Ambil info on-chain + data lokal secara paralel (batch 5)
            for (var i = 0; i < tokenIds.length; i += 5) {
                var batch = tokenIds.slice(i, i + 5);
                var results = await Promise.allSettled(
                    batch.map(function (tid) {
                        return (async function () {
                            var info = await W3.getCardInfo(tid);

                            // Data lokal dari IndexedDB
                            var local = db ? await findLocalCard(db, tid) : null;

                            var name = "Kartu #" + tid;
                            var imageUrl = null;
                            var description = "";

                            if (local) {
                                name = local.description || name;
                                imageUrl = local.image || null;
                                description = local.sortingGuide || "";
                            } else if (info.uri) {
                                // Coba fetch metadata IPFS (timeout 8 detik)
                                try {
                                    var metaUrl = W3.ipfsUrl(info.uri);
                                    var ctrl = new AbortController();
                                    var timer = setTimeout(function () { ctrl.abort(); }, 8000);
                                    var resp = await fetch(metaUrl, { signal: ctrl.signal });
                                    clearTimeout(timer);
                                    if (resp.ok) {
                                        var meta = await resp.json();
                                        name = meta.name || name;
                                        if (meta.image) {
                                            imageUrl = W3.ipfsUrl(meta.image);
                                        }
                                        description = meta.description || "";
                                    }
                                } catch (_) {}
                            }

                            return {
                                tokenId: String(tid),
                                category: info.category || "-",
                                maxSupply: info.maxSupply,
                                remaining: info.remaining,
                                minted: info.minted,
                                name: name,
                                imageUrl: imageUrl,
                                description: description
                            };
                        })();
                    })
                );

                for (var r = 0; r < results.length; r++) {
                    if (results[r].status === "fulfilled") {
                        collectionGrid.appendChild(
                            createCollectionCard(results[r].value)
                        );
                    }
                }
            }

            if (db) db.close();

        } catch (err) {
            console.error("loadCollection error:", err);
            collectionLoading.hidden = true;
            collectionErrorMsg.textContent = "Gagal memuat koleksi: " + (err.message || err);
            collectionError.hidden = false;
        }
    }

    function createCollectionCard(data) {
        var card = document.createElement("div");
        card.className = "wallet-collection-card";

        var imgHtml = data.imageUrl
            ? '<img src="' + escapeHtml(data.imageUrl) + '" alt="' + escapeHtml(data.name) + '" class="wallet-cc-image" />'
            : '<div class="wallet-cc-placeholder">🃏</div>';

        var explorerBase = "https://sepolia.etherscan.io";
        var contractAddr = (window.ECOSORT_CONFIG && window.ECOSORT_CONFIG.CONTRACT_ADDRESS) || "";
        var tokenLink = explorerBase + "/token/" + contractAddr + "?a=" + data.tokenId;

        card.innerHTML =
            imgHtml +
            '<div class="wallet-cc-body">' +
                '<span class="wallet-cc-category">' + escapeHtml(data.category.toUpperCase()) + '</span>' +
                '<h3 class="wallet-cc-name">' + escapeHtml(data.name) + '</h3>' +
                '<div class="wallet-cc-meta">' +
                    '<span>Token #' + escapeHtml(data.tokenId) + '</span>' +
                    '<span>Sisa kuota ' + data.remaining + ' / ' + data.maxSupply + '</span>' +
                '</div>' +
                '<a href="' + tokenLink + '" target="_blank" rel="noopener" class="wallet-cc-link">Lihat di Etherscan ↗</a>' +
            '</div>';

        return card;
    }

    function escapeHtml(str) {
        var div = document.createElement("div");
        div.appendChild(document.createTextNode(str || ""));
        return div.innerHTML;
    }

    // ---------- Riwayat Minting ----------

    async function loadHistory() {
        if (!currentAccount) return;

        var cacheKey = currentAccount.toLowerCase();
        // Hanya gunakan cache jika datanya lengkap (bukan partial)
        if (historyCache[cacheKey] && !historyCache[cacheKey].partial) {
            processAndRenderHistory(historyCache[cacheKey]);
            return;
        }

        historyLoading.hidden = false;
        historyError.hidden = true;
        historyEmpty.hidden = true;
        if (historyFallback) historyFallback.hidden = true;
        historyNote.hidden = true;
        historyList.innerHTML = "";

        try {
            var result = await W3.getMintHistory(currentAccount);

            // Jangan simpan ke cache jika gagal atau partial
            if (result && !result.partial) {
                historyCache[cacheKey] = result;
            } else if (historyCache[cacheKey]) {
                delete historyCache[cacheKey];
            }

            historyLoading.hidden = true;
            processAndRenderHistory(result);
        } catch (err) {
            console.error("loadHistory error:", err);
            historyLoading.hidden = true;

            // Jika RPC melempar error, tetap coba tampilkan riwayat lokal jika ada
            if (historyCache[cacheKey]) delete historyCache[cacheKey];
            processAndRenderHistory({ events: [], partial: true, failedRanges: [] });
        }
    }

    function processAndRenderHistory(result) {
        result = result || { events: [], partial: true };
        var onChainEvents = result.events || [];

        // Ambil data penyimpanan lokal milik akun yang sedang terhubung
        var localItems = (W3.getLocalHistory && currentAccount)
            ? W3.getLocalHistory(currentAccount)
            : [];

        // Peta txHash on-chain untuk deduplikasi
        var onChainTxMap = {};
        onChainEvents.forEach(function (ev) {
            if (ev.transactionHash) {
                onChainTxMap[String(ev.transactionHash).toLowerCase()] = true;
            }
        });

        var merged = [];

        // Masukkan event on-chain
        onChainEvents.forEach(function (ev) {
            merged.push({
                type: ev.type || "mint",
                tokenId: ev.tokenId,
                editionNumber: ev.editionNumber,
                timestamp: ev.timestamp ? ev.timestamp * 1000 : null,
                transactionHash: ev.transactionHash,
                fromLocal: false
            });
        });

        // Masukkan entri lokal yang belum tercatat on-chain
        localItems.forEach(function (loc) {
            var txLower = String(loc.txHash || "").toLowerCase();
            if (txLower && !onChainTxMap[txLower]) {
                merged.push({
                    type: loc.type || "mint",
                    tokenId: loc.tokenId,
                    editionNumber: loc.editionNumber,
                    timestamp: loc.timestamp || null,
                    transactionHash: loc.txHash,
                    fromLocal: true
                });
            }
        });

        // Urutkan terbaru di atas (timestamp descending)
        merged.sort(function (a, b) {
            return (b.timestamp || 0) - (a.timestamp || 0);
        });

        renderHistory(merged, result);
    }

    function renderHistory(mergedEvents, result) {
        historyList.innerHTML = "";
        historyNote.hidden = true;
        historyEmpty.hidden = true;
        if (historyFallback) historyFallback.hidden = true;
        historyError.hidden = true;

        var isPartial = Boolean(result && result.partial);

        // Jika tidak ada data apa pun
        if (!mergedEvents || mergedEvents.length === 0) {
            if (isPartial) {
                // Tampilkan pesan fallback dan daftar kartu yang dimiliki
                if (historyFallback) {
                    historyFallback.hidden = false;
                    renderFallbackOwnedCards();
                } else {
                    historyErrorMsg.textContent =
                        "Riwayat transaksi on-chain tidak dapat dimuat saat ini (layanan RPC publik membatasi data lama).";
                    historyError.hidden = false;
                }
            } else {
                historyEmpty.hidden = false;
            }
            return;
        }

        // Jika ada data tapi hasil query RPC partial
        if (isPartial) {
            historyNote.textContent = "Riwayat mungkin belum lengkap.";
            historyNote.hidden = false;
        } else if (result && result.limited) {
            historyNote.textContent =
                "Riwayat dibatasi pada blok terbaru. Isi DEPLOY_BLOCK di config.js untuk riwayat lengkap.";
            historyNote.hidden = false;
        }

        // Buat tabel riwayat
        var table = document.createElement("table");
        table.className = "wallet-ht";

        var thead = document.createElement("thead");
        thead.innerHTML =
            "<tr>" +
                "<th>Jenis</th>" +
                "<th>Token</th>" +
                "<th>Edisi</th>" +
                "<th>Waktu</th>" +
                "<th>Transaksi</th>" +
            "</tr>";
        table.appendChild(thead);

        var tbody = document.createElement("tbody");

        for (var i = 0; i < mergedEvents.length; i++) {
            var ev = mergedEvents[i];
            var tr = document.createElement("tr");

            var txLink = (W3.txUrl && ev.transactionHash) ? W3.txUrl(ev.transactionHash) : "#";
            var txShort = ev.transactionHash
                ? ev.transactionHash.slice(0, 8) + "…" + ev.transactionHash.slice(-6)
                : "-";

            var jenisText = (ev.type === "create") ? "Penerbitan kartu" : "Cetak edisi";
            var editionText = (ev.type === "create" || !ev.editionNumber) ? "-" : "#" + escapeHtml(ev.editionNumber);
            var localBadge = ev.fromLocal
                ? '<span class="wallet-badge-local">dari browser ini</span>'
                : '';

            tr.innerHTML =
                "<td>" + escapeHtml(jenisText) + "</td>" +
                "<td>#" + escapeHtml(ev.tokenId) + "</td>" +
                "<td>" + editionText + "</td>" +
                "<td>" + formatTimestamp(ev.timestamp) + "</td>" +
                '<td><a href="' + txLink + '" target="_blank" rel="noopener">' + txShort + ' ↗</a>' + localBadge + '</td>';

            tbody.appendChild(tr);
        }

        table.appendChild(tbody);
        historyList.appendChild(table);
    }

    function renderFallbackOwnedCards() {
        if (!historyOwnedList) return;
        historyOwnedList.innerHTML = "";

        var contractAddr = (window.ECOSORT_CONFIG && window.ECOSORT_CONFIG.CONTRACT_ADDRESS) || "";
        var contractUrl = contractAddr
            ? "https://sepolia.etherscan.io/address/" + contractAddr
            : "https://sepolia.etherscan.io";

        if (!currentOwnedTokenIds || currentOwnedTokenIds.length === 0) {
            var emptyDiv = document.createElement("div");
            emptyDiv.style.color = "#64748b";
            emptyDiv.style.fontSize = "13px";
            emptyDiv.textContent = "Belum ada kartu di koleksi.";
            historyOwnedList.appendChild(emptyDiv);
            return;
        }

        for (var i = 0; i < currentOwnedTokenIds.length; i++) {
            var tid = currentOwnedTokenIds[i];
            var item = document.createElement("div");
            item.className = "wallet-history-owned-item";
            item.innerHTML =
                '<span>Kartu #' + escapeHtml(String(tid)) + ': memiliki 1 edisi</span>' +
                '<a href="' + contractUrl + '" target="_blank" rel="noopener">Lihat Kontrak ↗</a>';
            historyOwnedList.appendChild(item);
        }
    }

    // ---------- Event Listeners ----------

    connectButton.addEventListener("click", connectWallet);
    disconnectButton.addEventListener("click", disconnectWallet);

    if (switchSepoliaBtn) {
        switchSepoliaBtn.addEventListener("click", async function () {
            try {
                switchSepoliaBtn.disabled = true;
                switchSepoliaBtn.textContent = "Berpindah…";
                await W3.ensureSepolia();
                var chainId = await window.ethereum.request({ method: "eth_chainId" });
                updateWallet(currentAccount, chainId);
            } catch (err) {
                walletStatus.textContent = "Gagal pindah jaringan: " + (err.message || err);
            } finally {
                switchSepoliaBtn.disabled = false;
                switchSepoliaBtn.textContent = "Pindah ke Sepolia";
            }
        });
    }

    if (collectionRetry) {
        collectionRetry.addEventListener("click", function () {
            loadCollection();
        });
    }

    function retryHistory() {
        if (currentAccount) {
            delete historyCache[currentAccount.toLowerCase()];
        }
        loadHistory();
    }

    if (historyRetry) {
        historyRetry.addEventListener("click", retryHistory);
    }

    if (historyFallbackRetry) {
        historyFallbackRetry.addEventListener("click", retryHistory);
    }

    // Pantau event online browser untuk memuat ulang data tanpa cache yang gagal
    window.addEventListener("online", function () {
        if (currentAccount) {
            delete historyCache[currentAccount.toLowerCase()];
            loadCollection();
            loadHistory();
        }
    });

    // Perubahan akun & jaringan MetaMask
    if (window.ethereum) {
        window.ethereum.on("accountsChanged", function (accounts) {
            if (!accounts || accounts.length === 0) {
                historyCache = {};
                updateWallet(null, null);
            } else {
                window.ethereum.request({ method: "eth_chainId" }).then(function (chainId) {
                    updateWallet(accounts[0], chainId);
                });
            }
        });

        window.ethereum.on("chainChanged", function (chainId) {
            if (currentAccount) {
                updateWallet(currentAccount, chainId);
            }
        });
    }

})();
