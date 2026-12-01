
document.addEventListener("DOMContentLoaded", function () {

    // ==========================================
    // 1. KONFIGURASI DATABASE
    // ==========================================

    const DB_NAME = "EcoSortDB";
    const STORE_NAME = "cards";

    const galleryGrid = document.getElementById("galleryGrid");
    const emptyState = document.getElementById("emptyState");
    const noFilterResult = document.getElementById("noFilterResult");
    const galleryMessage = document.getElementById("galleryMessage");
    const filterResult = document.getElementById("filterResult");

    const totalCards = document.getElementById("totalCards");
    const approvedCards = document.getElementById("approvedCards");
    const mintedCards = document.getElementById("mintedCards");

    const categoryFilter = document.getElementById("categoryFilter");
    const statusFilter = document.getElementById("statusFilter");
    const resetFilter = document.getElementById("resetFilter");
    const clearFilterButton = document.getElementById("clearFilterButton");

    let allCards = [];


    // ==========================================
    // 2. MEMBUKA DATABASE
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


    // ==========================================
    // 3. MENGAMBIL SEMUA KARTU
    // ==========================================

    function getAllCards(db) {
        return new Promise((resolve, reject) => {

            const transaction = db.transaction(STORE_NAME, "readonly");
            const store = transaction.objectStore(STORE_NAME);
            const request = store.getAll();

            request.onsuccess = function () {
                resolve(request.result);
            };

            request.onerror = function () {
                reject(request.error);
            };

        });
    }


    // ==========================================
    // 4. MENENTUKAN STATUS KARTU
    // ==========================================

    function getCardStatus(card) {
        if (card && card.tokenId && card.tokenId !== "null" && String(card.tokenId).trim() !== "") {
            return "onchain";
        }
        return "waiting";
    }


    // ==========================================
    // 5. MEMPERBARUI STATISTIK
    // ==========================================

    function updateStatistics() {
        const publishedCount = allCards.filter(card => {
            return getCardStatus(card) === "onchain";
        }).length;

        if (totalCards) totalCards.textContent = allCards.length;
        if (approvedCards) approvedCards.textContent = allCards.length;
        if (mintedCards) mintedCards.textContent = publishedCount;
    }


    // ==========================================
    // 6. MEMBUAT ELEMEN KARTU
    // ==========================================

    function createCardElement(card, index) {

        const article = document.createElement("article");
        article.className = "gl-card";

        const statusType = getCardStatus(card);

        article.dataset.category =
            String(card.category || "").toLowerCase();

        article.dataset.status = statusType;


        // Gambar kartu
        const image = document.createElement("img");
        image.className = "gl-card-image";
        image.alt = "Gambar sampah " + (card.category || "");

        if (card.image) {
            image.src = card.image;
        }


        // Isi kartu
        const body = document.createElement("div");
        body.className = "gl-card-body";


        // Kategori
        const category = document.createElement("span");
        category.className = "gl-card-category";
        category.textContent = card.category || "-";


        // Judul
        const title = document.createElement("h3");
        title.textContent = card.description || "Kartu EcoSort";


        // Panduan pemilahan
        const description = document.createElement("p");
        description.className = "gl-card-description";
        description.textContent =
            card.sortingGuide || "Belum ada panduan pemilahan.";


        // Info on-chain (sisa kuota & link transaksi)
        const onChainInfo = document.createElement("div");
        onChainInfo.className = "gl-card-onchain-info";

        if (statusType === "onchain") {
            const quotaSpan = document.createElement("span");
            quotaSpan.className = "gl-card-quota";
            quotaSpan.dataset.tokenId = String(card.tokenId);
            quotaSpan.textContent = card.maxSupply ? `Sisa kuota: - / ${card.maxSupply}` : "";
            onChainInfo.appendChild(quotaSpan);

            if (card.txHash && window.EcoSortWeb3 && window.EcoSortWeb3.txUrl) {
                const txLink = document.createElement("a");
                txLink.className = "gl-card-tx-link";
                txLink.href = window.EcoSortWeb3.txUrl(card.txHash);
                txLink.target = "_blank";
                txLink.rel = "noopener noreferrer";
                txLink.textContent = "Lihat Transaksi ↗";
                onChainInfo.appendChild(txLink);
            }
        }


        // Informasi status
        const footer = document.createElement("div");
        footer.className = "gl-card-footer";


        const status = document.createElement("span");
        status.className = "gl-card-status";

        if (statusType === "onchain") {
            status.classList.add("gl-status-onchain");
            status.textContent = "SUDAH TERBIT #" + card.tokenId;
        } else {
            status.classList.add("gl-status-waiting");
            status.textContent = "MENUNGGU MINTING";
        }


        // Tanggal pembuatan
        const date = document.createElement("span");
        date.className = "gl-card-date";

        date.textContent = card.createdAt
            ? new Date(card.createdAt).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "short",
                year: "numeric"
            })
            : "-";

        footer.append(status, date);


        // Tombol preview
        const button = document.createElement("button");
        button.className = "gl-card-button";
        button.textContent = "Lihat Preview";

        button.addEventListener("click", function () {

            sessionStorage.setItem(
                "ecosortReview",
                JSON.stringify({
                    fileName: card.fileName,
                    category: card.category,
                    description: card.description,
                    sortingGuide: card.sortingGuide,
                    curatorNote: card.curatorNote,
                    status: card.status
                })
            );

            sessionStorage.setItem("ecosortImage", card.image || "");
            sessionStorage.setItem("ecosortFileName", card.fileName || "");

            // Menyimpan data kartu lengkap untuk preview dan minting
            sessionStorage.setItem(
                "ecosortSelectedCard",
                JSON.stringify({
                    ...card,
                    id: card.id,
                    tokenId: card.tokenId,
                    imageHash: card.imageHash,
                    metadataCid: card.metadataCid,
                    maxSupply: card.maxSupply
                })
            );

            window.location.href = "kartu.html";

        });


        body.append(category, title, description, onChainInfo, footer, button);
        article.append(image, body);

        return article;
    }


    // ==========================================
    // 7. MEMBACA INFO ON-CHAIN SECARA PARALEL
    // ==========================================

    async function loadOnChainCardInfos(cards) {
        if (!window.EcoSortWeb3 || !window.EcoSortWeb3.getCardInfo) return;

        const onChainCards = cards.filter(c => getCardStatus(c) === "onchain");
        if (onChainCards.length === 0) return;

        const BATCH_SIZE = 5;
        for (let i = 0; i < onChainCards.length; i += BATCH_SIZE) {
            const batch = onChainCards.slice(i, i + BATCH_SIZE);
            await Promise.allSettled(
                batch.map(async (card) => {
                    try {
                        const info = await window.EcoSortWeb3.getCardInfo(card.tokenId);
                        if (info && info.maxSupply > 0) {
                            const quotaEls = galleryGrid.querySelectorAll(
                                `.gl-card-quota[data-token-id="${card.tokenId}"]`
                            );
                            quotaEls.forEach((el) => {
                                el.textContent = `Sisa kuota ${info.remaining} / ${info.maxSupply}`;
                            });
                        }
                    } catch (_) {
                        // Jangan memblokir atau menampilkan error jika RPC gagal
                    }
                })
            );
        }
    }


    // ==========================================
    // 8. MENAMPILKAN KARTU BERDASARKAN FILTER
    // ==========================================

    function renderGallery() {

        galleryGrid.innerHTML = "";

        const selectedCategory = categoryFilter.value;
        const selectedStatus = statusFilter.value;


        const filteredCards = allCards.filter((card, index) => {

            const categoryMatch =
                selectedCategory === "all" ||
                String(card.category).toLowerCase() === selectedCategory;

                const cardStatus = getCardStatus(card);

            const statusMatch =
                selectedStatus === "all" ||
                cardStatus === selectedStatus;

            return categoryMatch && statusMatch;

        });


        // Kondisi galeri kosong
        if (allCards.length === 0) {
            emptyState.hidden = false;
            noFilterResult.hidden = true;
            filterResult.textContent = "";
            return;
        }

        emptyState.hidden = true;


        // Tidak ada hasil filter
        if (filteredCards.length === 0) {
            noFilterResult.hidden = false;
            filterResult.textContent = "Menampilkan 0 kartu.";
            return;
        }

        noFilterResult.hidden = true;

        filterResult.textContent =
            "Menampilkan " + filteredCards.length +
            " dari " + allCards.length + " kartu.";


        filteredCards.forEach((card, index) => {
            galleryGrid.appendChild(
                createCardElement(card, index)
            );
        });

        // Muat info on-chain secara paralel tanpa memblokir render awal
        loadOnChainCardInfos(filteredCards);

    }


    // ==========================================
    // 9. MEMUAT GALERI
    // ==========================================

    async function loadGallery() {

        try {

            const db = await openDatabase();
            allCards = await getAllCards(db);

            // Urutkan dari kartu terbaru.
            allCards.sort((a, b) => {
                return (b.createdAt || 0) - (a.createdAt || 0);
            });

            updateStatistics();
            renderGallery();

            db.close();

        } catch (error) {

            console.error("Gagal memuat galeri:", error);

            galleryMessage.textContent =
                "Galeri gagal dimuat. Pastikan halaman dibuka melalui Live Server.";

        }

    }


    // ==========================================
    // 10. EVENT FILTER
    // ==========================================

    categoryFilter.addEventListener("change", renderGallery);
    statusFilter.addEventListener("change", renderGallery);


    // Reset semua filter
    resetFilter.addEventListener("click", function () {

        categoryFilter.value = "all";
        statusFilter.value = "all";

        renderGallery();

    });


    // Tombol tampilkan semua kartu
    clearFilterButton.addEventListener("click", function () {

        categoryFilter.value = "all";
        statusFilter.value = "all";

        renderGallery();

    });


    // ==========================================
    // 11. JALANKAN GALERI
    // ==========================================

    loadGallery();

});