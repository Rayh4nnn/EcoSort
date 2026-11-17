
document.addEventListener("DOMContentLoaded", function () {

    // ==========================================
    // 1. MENGAMBIL DATA DARI SESSION STORAGE
    // ==========================================

    const reviewData = JSON.parse(
        sessionStorage.getItem("ecosortReview") || "null"
    );

    const imageData = sessionStorage.getItem("ecosortImage");
    const fileName = sessionStorage.getItem("ecosortFileName");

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

    if (!reviewData) {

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
    // 5. MENAMPILKAN HASIL KURASI
    // ==========================================

    const category = reviewData.category || "-";
    const description = reviewData.description || "-";
    const sortingGuide = reviewData.sortingGuide || "-";

    cardCategory.textContent = category.toUpperCase();
    cardTitle.textContent = description;
    cardDescription.textContent = sortingGuide;

    detailFileName.textContent =
        reviewData.fileName || fileName || "-";

    detailCategory.textContent = category;
    detailDescription.textContent = description;
    detailGuide.textContent = sortingGuide;

    detailStatus.textContent =
        reviewData.status || "Belum tersedia";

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

            const link = document.createElement("a");

            link.href = imageURL;
            link.download = `EcoSort-Card-${safeCategory}.png`;

            document.body.appendChild(link);
            link.click();
            link.remove();

            downloadButton.textContent = "Berhasil Diunduh!";

        } catch (error) {

            console.error("Download kartu gagal:", error);

            alert(
                "Gagal mengunduh kartu. Silakan periksa Console browser."
            );

        } finally {

            downloadButton.disabled = false;

            setTimeout(() => {
                downloadButton.textContent = "Unduh Preview Kartu";
            }, 2000);

        }

    });

});