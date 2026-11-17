// =========================================
// ECOSORT - GALERI STORAGE (IndexedDB)
// Mendengarkan event 'ecosort:approved'
// =========================================
(function () {
    "use strict";

    function openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open("EcoSortDB", 1);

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

    async function handleApproved(event) {
        const reviewData = event.detail;
        const imageData = sessionStorage.getItem("ecosortImage");

        // Hanya simpan jika kurasi benar-benar disetujui
        if (!reviewData || reviewData.status !== "Disetujui" || !imageData) {
            return;
        }

        let completedOrFailed = false;
        let db = null;

        function notifyFailed(message) {
            if (completedOrFailed) return;
            completedOrFailed = true;
            if (db) {
                try { db.close(); } catch (_) {}
            }
            document.dispatchEvent(new CustomEvent("ecosort:save-failed", {
                detail: { message }
            }));
        }

        function notifySaved() {
            if (completedOrFailed) return;
            completedOrFailed = true;
            if (db) {
                try { db.close(); } catch (_) {}
            }
            document.dispatchEvent(new CustomEvent("ecosort:saved"));
        }

        try {
            db = await openDatabase();
            const transaction = db.transaction("cards", "readwrite");
            const store = transaction.objectStore("cards");

            const getAllRequest = store.getAll();

            getAllRequest.onsuccess = function () {
                const allCards = getAllRequest.result || [];
                const targetHash = reviewData.imageHash;
                const existing = targetHash
                    ? allCards.find((c) => c && c.imageHash === targetHash)
                    : null;

                if (existing) {
                    // Jika kartu dengan imageHash yang sama sudah punya tokenId, jangan perbarui kartunya
                    if (existing.tokenId) {
                        notifyFailed("Kartu ini sudah diterbitkan di blockchain dan tidak dapat diubah.");
                        return;
                    }

                    // Perbarui kartu dan pertahankan id, createdAt, tokenId, txHash, imageCid, metadataCid
                    const updatedCard = {
                        ...existing,
                        fileName: reviewData.fileName || existing.fileName,
                        category: reviewData.category,
                        description: reviewData.description,
                        sortingGuide: reviewData.sortingGuide,
                        curatorNote: reviewData.curatorNote,
                        status: reviewData.status,
                        image: imageData,
                        imageHash: reviewData.imageHash,
                        curator: reviewData.curator,
                        aiSuggestion: reviewData.aiSuggestion,
                        approvedAt: reviewData.approvedAt || Date.now()
                    };

                    store.put(updatedCard);
                } else {
                    const newCard = {
                        id: Date.now(),
                        fileName: reviewData.fileName,
                        category: reviewData.category,
                        description: reviewData.description,
                        sortingGuide: reviewData.sortingGuide,
                        curatorNote: reviewData.curatorNote,
                        status: reviewData.status,
                        image: imageData,
                        createdAt: Date.now(),
                        imageHash: reviewData.imageHash,
                        curator: reviewData.curator,
                        aiSuggestion: reviewData.aiSuggestion,
                        approvedAt: reviewData.approvedAt || Date.now()
                    };

                    store.add(newCard);
                }
            };

            getAllRequest.onerror = function () {
                const msg = getAllRequest.error ? getAllRequest.error.message : "Gagal membaca database.";
                notifyFailed(msg);
            };

            transaction.oncomplete = function () {
                console.log("Data kurasi berhasil disimpan ke IndexedDB galeri.");
                notifySaved();
            };

            transaction.onerror = function () {
                console.error("Gagal menyimpan kartu ke IndexedDB:", transaction.error);
                const msg = transaction.error ? transaction.error.message : "Gagal menyimpan ke IndexedDB.";
                notifyFailed(msg);
            };
        } catch (error) {
            console.error("Terjadi kesalahan pada IndexedDB galeri:", error);
            const msg = error ? (error.message || String(error)) : "Terjadi kesalahan internal pada penyimpanan.";
            notifyFailed(msg);
        }
    }

    document.addEventListener("ecosort:approved", handleApproved);
})();
