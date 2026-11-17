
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
    const demoMintedCards = document.getElementById("demoMintedCards");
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
    // 4. MEMBACA DATA DEMO MINTING
    // ==========================================

    function getDemoMintData() {
        const savedData = sessionStorage.getItem("ecosortMintDemo");

        if (!savedData) {
            return null;
        }

        try {
            return JSON.parse(savedData);
        } catch (error) {
            console.error("Data demo minting tidak valid:", error);
            return null;
        }
    }


    // ==========================================
    // 5. MENENTUKAN STATUS KARTU
    // ==========================================

    function getCardStatus(card) {
        return card.demoMint ? "demo" : "waiting";

        if (
            demoData &&
            demoData.category &&
            String(card.category).toLowerCase() ===
            String(demoData.category).toLowerCase()
        ) {

            // Hanya satu kartu terbaru dengan kategori yang sama
            // yang ditampilkan sebagai demo minting.
            const matchingCards = allCards.filter(item =>
                String(item.category).toLowerCase() ===
                String(demoData.category).toLowerCase()
            );

            const newestMatchingCard = matchingCards[0];

            if (
                newestMatchingCard &&
                newestMatchingCard.id === card.id
            ) {
                return "demo";
            }
        }

        return "waiting";
    }


    // ==========================================
    // 6. MEMPERBARUI STATISTIK
    // ==========================================


function updateStatistics() {

    const demoCount = allCards.filter(card => {
        return Boolean(card.demoMint);
    }).length;

    totalCards.textContent = allCards.length;
    approvedCards.textContent = allCards.length;
    demoMintedCards.textContent = demoCount;

    // Belum ada transaksi blockchain sungguhan.
    mintedCards.textContent = "0";
}


    // ==========================================
    // 7. MEMBUAT ELEMEN KARTU
    // ==========================================

    function createCardElement(card, index, demoData) {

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


        // Informasi status
        const footer = document.createElement("div");
        footer.className = "gl-card-footer";


        const status = document.createElement("span");
        status.className = "gl-card-status";

        if (statusType === "demo") {
            status.classList.add("gl-status-demo");
            status.textContent = "DEMO MINTING";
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

            // Menyimpan identitas kartu yang dipilih.
            // Berguna untuk menghubungkan preview dengan proses minting.
            sessionStorage.setItem(
                "ecosortSelectedCard",
                JSON.stringify(card)
            );

            window.location.href = "kartu.html";

        });


        body.append(category, title, description, footer, button);
        article.append(image, body);

        return article;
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