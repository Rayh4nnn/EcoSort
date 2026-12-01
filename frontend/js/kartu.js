document.addEventListener("DOMContentLoaded", async function () {

    // ==========================================
    // 1. MENGAMBIL DATA DARI SESSION STORAGE
    // ==========================================

    const selectedCard = JSON.parse(
        sessionStorage.getItem("ecosortSelectedCard") || "null"
    );

    const reviewData = JSON.parse(
        sessionStorage.getItem("ecosortReview") || "null"
    );

    const cardData = selectedCard || reviewData;

    const imageData = (cardData && cardData.image) || sessionStorage.getItem("ecosortImage");
    const fileName = (cardData && cardData.fileName) || sessionStorage.getItem("ecosortFileName");

    // ==========================================
    // 2. MENGAMBIL ELEMEN HTML
    // ==========================================

    const digitalCard = document.getElementById("digitalCard");

    const cardImage = document.getElementById("cardImage");
    const cardImagePlaceholder = document.getElementById("cardImagePlaceholder");

    const cardCategory = document.getElementById("cardCategory");
    const cardTitle = document.getElementById("cardTitle");
    const cardDescription = document.getElementById("cardDescription");

    const detailFileName = document.getElementById("detailFileName");
    const detailCategory = document.getElementById("detailCategory");
    const detailDescription = document.getElementById("detailDescription");
    const detailGuide = document.getElementById("detailGuide");
    const detailStatus = document.getElementById("detailStatus");

    const cardNotice = document.getElementById("cardNotice");
    const noticeBadge = document.getElementById("noticeBadge");
    const noticeText = document.getElementById("noticeText");
    const cardMintBadge = document.getElementById("cardMintBadge");
    const metaStorage = document.getElementById("metaStorage");
    const metaTokenId = document.getElementById("metaTokenId");
    const metaMintedLabel = document.getElementById("metaMintedLabel");
    const metaMinted = document.getElementById("metaMinted");
    const metaQuotaLabel = document.getElementById("metaQuotaLabel");
    const metaQuota = document.getElementById("metaQuota");
    const metaCid = document.getElementById("metaCid");
    const mintLink = document.getElementById("mintLink");

    const downloadButton = document.getElementById("downloadButton");

    // ==========================================
    // 3. MENAMPILKAN GAMBAR
    // ==========================================

    if (imageData) {
        cardImage.src = imageData;
        cardImage.style.display = "block";
        cardImagePlaceholder.style.display = "none";
    }

    // ==========================================
    // 4. MEMERIKSA DATA KURASI
    // ==========================================

    if (!cardData) {
        if (noticeBadge) {
            noticeBadge.textContent = "BELUM ADA KARTU";
        }
        if (noticeText) {
            noticeText.textContent = "Belum ada kartu dipilih. Pilih kartu dari Galeri.";
        }

        cardTitle.textContent = "Belum Ada Kartu";
        cardDescription.textContent =
            "Silakan lakukan upload dan proses review terlebih dahulu.";

        cardCategory.textContent = "BELUM TERSEDIA";

        detailFileName.textContent = fileName || "-";
        detailCategory.textContent = "-";
        detailDescription.textContent = "-";
        detailGuide.textContent = "-";
        detailStatus.textContent = "Belum dikurasi";

        downloadButton.disabled = true;
        downloadButton.textContent = "Kartu Belum Tersedia";
        return;
    }

    // ==========================================
    // 5. MENAMPILKAN HASIL KURASI & STATUS ON-CHAIN
    // ==========================================

    const category = cardData.category || "-";
    const description = cardData.description || "-";
    const sortingGuide = cardData.sortingGuide || "-";

    cardCategory.textContent = category.toUpperCase();
    cardTitle.textContent = description;
    cardDescription.textContent = sortingGuide;

    detailFileName.textContent = cardData.fileName || fileName || "-";
    detailCategory.textContent = category;
    detailDescription.textContent = description;
    detailGuide.textContent = sortingGuide;
    detailStatus.textContent = cardData.status || "Disetujui";

    const isPublished = Boolean(
        cardData.tokenId &&
        cardData.tokenId !== "null" &&
        String(cardData.tokenId).trim() !== ""
    );

    if (isPublished) {
        if (cardNotice) {
            cardNotice.classList.add("dc-notice-onchain");
        }
        if (noticeBadge) {
            noticeBadge.textContent = "SUDAH TERBIT ON-CHAIN";
        }
        if (noticeText) {
            noticeText.textContent =
                `Kartu digital ini telah resmi diterbitkan di blockchain Ethereum Sepolia (Token ID #${cardData.tokenId}).`;
        }
        if (cardMintBadge) {
            cardMintBadge.textContent = `TOKEN #${cardData.tokenId}`;
            cardMintBadge.style.color = "#247a3d";
            cardMintBadge.style.fontWeight = "800";
        }
        if (metaTokenId) {
            metaTokenId.textContent = "#" + cardData.tokenId;
            metaTokenId.style.color = "#247a3d";
        }
        if (metaMintedLabel) metaMintedLabel.textContent = "Edisi Tercetak";
        if (metaQuotaLabel) metaQuotaLabel.textContent = "Sisa Kuota";

        // Fallback default sebelum / jika RPC gagal
        const fallbackMax = cardData.maxSupply || 50;
        if (metaMinted) metaMinted.textContent = `- / ${fallbackMax}`;
        if (metaQuota) metaQuota.textContent = `${fallbackMax}`;

        // Mengambil data on-chain dari EcoSortWeb3
        if (window.EcoSortWeb3 && window.EcoSortWeb3.getCardInfo) {
            try {
                const info = await window.EcoSortWeb3.getCardInfo(cardData.tokenId);
                if (info && info.maxSupply > 0) {
                    if (metaMinted) metaMinted.textContent = `${info.minted} / ${info.maxSupply}`;
                    if (metaQuota) metaQuota.textContent = `${info.remaining}`;
                }
            } catch (err) {
                console.warn("Gagal membaca info kartu on-chain:", err);
            }
        }

        if (metaCid) {
            metaCid.textContent = cardData.metadataCid || "-";
        }
        if (metaStorage) {
            metaStorage.textContent = cardData.metadataCid
                ? (cardData.ipfsMock ? "IPFS (Simulasi)" : "IPFS (Pinata)")
                : "IPFS";
        }
        if (mintLink) {
            mintLink.textContent = "Cetak Edisi (Mint) →";
        }
    } else {
        if (cardNotice) {
            cardNotice.classList.remove("dc-notice-onchain");
        }
        if (noticeBadge) {
            noticeBadge.textContent = "MENUNGGU TERBIT";
        }
        if (noticeText) {
            noticeText.textContent =
                "Kartu digital ini telah disetujui kurasi. Lanjutkan ke halaman Mint untuk menerbitkan ke smart contract Sepolia.";
        }
        if (cardMintBadge) {
            cardMintBadge.textContent = "NOT MINTED";
            cardMintBadge.style.color = "";
        }
        if (metaTokenId) {
            metaTokenId.textContent = "Belum diterbitkan";
        }
        if (metaMintedLabel) metaMintedLabel.textContent = "Edisi Tercetak";
        if (metaMinted) metaMinted.textContent = "Belum diterbitkan";
        if (metaQuotaLabel) metaQuotaLabel.textContent = "Kuota edisi (rencana)";
        if (metaQuota) {
            metaQuota.textContent = cardData.maxSupply ? String(cardData.maxSupply) : "-";
        }
        if (metaCid) {
            metaCid.textContent = cardData.metadataCid || "Belum diunggah";
        }
        if (metaStorage) {
            metaStorage.textContent = cardData.metadataCid
                ? (cardData.ipfsMock ? "IPFS (Simulasi)" : "IPFS (Pinata)")
                : "IPFS (Belum Terhubung)";
        }
        if (mintLink) {
            mintLink.textContent = "Persiapkan Minting →";
        }
    }

    // ==========================================
    // 6. DOWNLOAD KARTU DIGITAL MENJADI PNG
    // ==========================================

    downloadButton.addEventListener("click", async function () {

        if (typeof html2canvas === "undefined") {
            alert(
                "Library download belum berhasil dimuat. " +
                "Periksa koneksi internet dan coba kembali."
            );
            return;
        }

        try {
            downloadButton.disabled = true;
            downloadButton.textContent = "Menyiapkan Gambar...";

            // Menunggu font selesai dimuat
            if (document.fonts && document.fonts.ready) {
                await document.fonts.ready;
            }

            // Menunggu gambar selesai dimuat
            if (cardImage.src && cardImage.complete) {
                await cardImage.decode().catch(() => {});
            }

            // Mengubah elemen kartu menjadi canvas
            const canvas = await html2canvas(digitalCard, {
                scale: 3,
                useCORS: true,
                backgroundColor: null,
                logging: false
            });

            // Mengubah canvas menjadi file PNG
            const imageURL = canvas.toDataURL("image/png");

            // Membuat nama file
            const safeCategory = category
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "");

            const tokenPart = isPublished ? `-Token${cardData.tokenId}` : "";
            const link = document.createElement("a");

            link.href = imageURL;
            link.download = `EcoSort-Card-${safeCategory}${tokenPart}.png`;

            document.body.appendChild(link);
            link.click();
            link.remove();

            downloadButton.textContent = "Berhasil Diunduh!";
        } catch (error) {
            console.error("Download kartu gagal:", error);
            alert("Gagal mengunduh kartu. Silakan periksa Console browser.");
        } finally {
            downloadButton.disabled = false;
            setTimeout(() => {
                downloadButton.textContent = "Unduh Preview Kartu";
            }, 2000);
        }
    });

});
