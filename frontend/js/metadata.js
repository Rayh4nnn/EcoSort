// =========================================
// ECOSORT - METADATA (IPFS Integration)
// =========================================
(function () {
    "use strict";

    const emptyMetadata = document.getElementById("emptyMetadata");
    const metadataPreview = document.getElementById("metadataPreview");

    const metadataImage = document.getElementById("metadataImage");
    const metadataCategory = document.getElementById("metadataCategory");
    const metadataName = document.getElementById("metadataName");
    const metadataDescription = document.getElementById("metadataDescription");
    const metadataGuide = document.getElementById("metadataGuide");

    const editionSizeInput = document.getElementById("editionSizeInput");
    const jsonPreview = document.getElementById("jsonPreview");

    const downloadJsonButton = document.getElementById("downloadJson");
    const downloadImageButton = document.getElementById("downloadImage");
    const uploadIPFSButton = document.getElementById("uploadIPFS");
    const ipfsStatus = document.getElementById("ipfsStatus");

    let currentCard = null;
    let metadataObject = null;
    let imageData = null;
    let fileName = "ecosort-card";
    let isTokenIdSet = false;

    // ==========================================
    // 1. DATABASE HELPER
    // ==========================================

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

    async function getAllCardsFromDatabase() {
        try {
            const db = await openDatabase();
            return new Promise((resolve, reject) => {
                const tx = db.transaction("cards", "readonly");
                const store = tx.objectStore("cards");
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
            const tx = db.transaction("cards", "readwrite");
            const store = tx.objectStore("cards");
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
    // 2. MEMUAT DATA KARTU & METADATA
    // ==========================================

    function setIpfsStatusMessage(badgeText, isWarning, detailsText) {
        ipfsStatus.textContent = "";
        const badge = document.createElement("span");
        badge.style.display = "block";
        badge.style.fontWeight = isWarning ? "800" : "700";
        badge.style.marginBottom = "4px";
        badge.style.color = isWarning ? "#c43e3e" : "#269653";
        badge.textContent = badgeText;
        const details = document.createElement("span");
        details.textContent = detailsText;
        ipfsStatus.appendChild(badge);
        ipfsStatus.appendChild(details);
    }

    async function loadMetadata() {
        const savedSelectedCard = sessionStorage.getItem("ecosortSelectedCard");
        const savedReview = sessionStorage.getItem("ecosortReview");
        const savedImage = sessionStorage.getItem("ecosortImage");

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

        if (!card || (card.status && card.status !== "Disetujui")) {
            showEmpty();
            return;
        }

        currentCard = card;
        imageData = card.image || savedImage;
        fileName = card.fileName || "ecosort-card";

        if (!imageData) {
            showEmpty();
            return;
        }

        const category = card.category || "Belum ditentukan";
        const description = card.description || "";
        const sortingGuide = card.sortingGuide || "";
        const categoryName = category.charAt(0).toUpperCase() + category.slice(1);

        metadataPreview.hidden = false;
        emptyMetadata.hidden = true;

        metadataImage.src = imageData;
        metadataCategory.textContent = categoryName;
        metadataName.textContent = `EcoSort - ${categoryName}`;
        metadataDescription.textContent = description;
        metadataGuide.textContent = sortingGuide;

        // Atur kuota edisi jika sudah tersimpan di database
        if (card.maxSupply && editionSizeInput) {
            editionSizeInput.value = card.maxSupply;
        }

        // Cek apakah kartu sudah memiliki Token ID (on-chain)
        if (card.tokenId) {
            isTokenIdSet = true;
            if (editionSizeInput) editionSizeInput.disabled = true;
            uploadIPFSButton.disabled = true;
            ipfsStatus.textContent = `Kartu ini sudah diterbitkan di blockchain (Token ID #${card.tokenId}). Metadata tidak dapat diubah.`;
            ipfsStatus.style.color = "#bd4b4b";
        } else {
            isTokenIdSet = false;
            if (editionSizeInput) editionSizeInput.disabled = false;
            uploadIPFSButton.disabled = false;

            if (card.metadataCid) {
                if (card.ipfsMock) {
                    setIpfsStatusMessage(
                        "⚠️ CID simulasi, tidak boleh dipakai untuk mint di Sepolia.",
                        true,
                        `Metadata CID: ${card.metadataCid}`
                    );
                } else {
                    setIpfsStatusMessage(
                        "✅ Metadata sudah terunggah di IPFS",
                        false,
                        `Image CID: ${card.imageCid || "-"} | Metadata CID: ${card.metadataCid}`
                    );
                }
            } else {
                ipfsStatus.textContent = "Metadata siap untuk diunggah ke IPFS.";
                ipfsStatus.style.color = "#64748b";
            }
        }

        downloadJsonButton.disabled = false;
        downloadImageButton.disabled = false;

        buildMetadataObject();
    }

    function buildMetadataObject() {
        if (!currentCard) return null;

        const category = currentCard.category || "Belum ditentukan";
        const description = currentCard.description || "";
        const sortingGuide = currentCard.sortingGuide || "";
        const categoryName = category.charAt(0).toUpperCase() + category.slice(1);

        let editionSize = 50;
        if (editionSizeInput) {
            const parsed = parseInt(editionSizeInput.value, 10);
            if (!isNaN(parsed) && parsed >= 1 && parsed <= 1000) {
                editionSize = parsed;
            }
        }

        const imageUri = currentCard.imageCid
            ? "ipfs://" + currentCard.imageCid
            : "ipfs://GANTI_DENGAN_CID_GAMBAR";

        // Format metadata mengikuti spec bagian 8 (ERC-1155)
        metadataObject = {
            name: `EcoSort - ${categoryName}`,
            description: `${description} Panduan pemilahan: ${sortingGuide}`.trim(),
            image: imageUri,
            external_url: "",
            attributes: [
                {
                    trait_type: "Waste Category",
                    value: categoryName
                },
                {
                    trait_type: "Sorting Guide",
                    value: sortingGuide
                },
                {
                    trait_type: "Curator Status",
                    value: "Disetujui"
                },
                {
                    trait_type: "Edition Size",
                    value: editionSize
                }
            ]
        };

        jsonPreview.textContent = JSON.stringify(metadataObject, null, 2);
        return metadataObject;
    }

    function showEmpty() {
        emptyMetadata.hidden = false;
        metadataPreview.hidden = true;

        jsonPreview.textContent =
            "Metadata tidak dapat dibuat karena data kartu belum tersedia atau belum disetujui.";

        downloadJsonButton.disabled = true;
        downloadImageButton.disabled = true;
        uploadIPFSButton.disabled = true;
        if (editionSizeInput) editionSizeInput.disabled = true;
    }

    function downloadFile(content, name, type) {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = name;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    // Mengunduh metadata JSON
    downloadJsonButton.addEventListener("click", () => {
        buildMetadataObject();
        if (!metadataObject) return;

        const jsonContent = JSON.stringify(metadataObject, null, 2);
        downloadFile(jsonContent, "ecosort-metadata.json", "application/json");
    });

    // Mengunduh gambar kartu
    downloadImageButton.addEventListener("click", () => {
        if (!imageData) return;

        const extension = fileName.includes(".")
            ? fileName.split(".").pop()
            : "png";

        const link = document.createElement("a");
        link.href = imageData;
        link.download = `ecosort-card.${extension}`;

        document.body.appendChild(link);
        link.click();
        link.remove();
    });

    // Perubahan kuota edisi
    if (editionSizeInput) {
        editionSizeInput.addEventListener("input", () => {
            if (isTokenIdSet) return;
            let val = parseInt(editionSizeInput.value, 10);
            if (val < 1) editionSizeInput.value = 1;
            if (val > 1000) editionSizeInput.value = 1000;
            buildMetadataObject();
        });
    }

    // ==========================================
    // 3. UPLOAD KE IPFS (PINATA VIA BACKEND)
    // ==========================================

    async function uploadToIPFS() {
        if (isTokenIdSet) {
            ipfsStatus.textContent = "Kartu yang sudah memiliki Token ID tidak boleh diubah metadatanya.";
            ipfsStatus.style.color = "#bd4b4b";
            return;
        }

        buildMetadataObject();

        if (!metadataObject) {
            ipfsStatus.textContent = "Metadata belum siap.";
            return;
        }

        if (!imageData) {
            ipfsStatus.textContent = "Gambar kartu tidak ditemukan.";
            return;
        }

        try {
            uploadIPFSButton.disabled = true;
            uploadIPFSButton.textContent = "Mengunggah...";
            ipfsStatus.textContent = "Mengirim data ke backend IPFS (/api/ipfs/upload)...";
            ipfsStatus.style.color = "#64748b";

            // Mengubah data URL menjadi Blob
            const imageBlob = await fetch(imageData).then((res) => res.blob());

            if (!window.EcoSortAPI || !window.EcoSortAPI.uploadToIPFS) {
                throw new Error("EcoSortAPI tidak ditemukan. Pastikan api.js dan config.js telah dimuat.");
            }

            const result = await window.EcoSortAPI.uploadToIPFS(
                imageBlob,
                metadataObject,
                fileName || "ecosort-card.jpg"
            );

            if (!result || !result.imageCid || !result.metadataCid) {
                throw new Error("CID dari server tidak lengkap.");
            }

            const isMock = Boolean(result.mock);
            const editionSize = parseInt(editionSizeInput.value, 10) || 50;

            // Perbarui metadataObject dengan image CID dari IPFS
            metadataObject.image = "ipfs://" + result.imageCid;
            jsonPreview.textContent = JSON.stringify(metadataObject, null, 2);

            // Simpan ke kartu di IndexedDB
            currentCard.imageCid = result.imageCid;
            currentCard.metadataCid = result.metadataCid;
            currentCard.metadataUri = "ipfs://" + result.metadataCid;
            currentCard.maxSupply = editionSize;
            currentCard.ipfsMock = isMock;

            await updateCardInDatabase(currentCard);

            // Perbarui sessionStorage agar sinkron
            sessionStorage.setItem("ecosortSelectedCard", JSON.stringify(currentCard));

            if (isMock) {
                setIpfsStatusMessage(
                    "⚠️ PERINGATAN: CID simulasi, tidak boleh dipakai untuk mint di Sepolia.",
                    true,
                    `Image CID: ${result.imageCid} | Metadata CID: ${result.metadataCid}`
                );
            } else {
                setIpfsStatusMessage(
                    "✅ Upload IPFS Berhasil!",
                    false,
                    `Image CID: ${result.imageCid} | Metadata CID: ${result.metadataCid}`
                );
            }
        } catch (error) {
            console.error("IPFS upload error:", error);
            ipfsStatus.textContent = "Upload gagal: " + (error.message || error);
            ipfsStatus.style.color = "#bd4b4b";
        } finally {
            uploadIPFSButton.disabled = isTokenIdSet;
            uploadIPFSButton.textContent = "Upload to IPFS";
        }
    }

    uploadIPFSButton.addEventListener("click", uploadToIPFS);

    // Jalankan inisialisasi
    loadMetadata();
})();
