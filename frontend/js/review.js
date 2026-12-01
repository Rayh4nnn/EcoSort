/* =========================================
   ECOSORT - REVIEW & CURATE (Web3 + AI Integration)
   ========================================= */
(function () {
    "use strict";

    // ─── DOM Elements ────────────────────────────────────────────────────────
    const reviewImage = document.getElementById("reviewImage");
    const reviewEmptyImage = document.getElementById("reviewEmptyImage");
    const reviewFileName = document.getElementById("reviewFileName");

    const curatorStatusTitle = document.getElementById("curatorStatusTitle");
    const curatorStatusMessage = document.getElementById("curatorStatusMessage");
    const connectWalletBtn = document.getElementById("connectWalletBtn");

    const aiStatusBadge = document.getElementById("aiStatusBadge");
    const aiEmptyPlaceholder = document.getElementById("aiEmptyPlaceholder");
    const aiContentBox = document.getElementById("aiContentBox");
    const aiCategoryText = document.getElementById("aiCategoryText");
    const aiConfidenceText = document.getElementById("aiConfidenceText");
    const aiAgreementText = document.getElementById("aiAgreementText");
    const aiMockNoticeRow = document.getElementById("aiMockNoticeRow");
    const reapplyAiBtn = document.getElementById("reapplyAiBtn");

    const categoryInputs = document.querySelectorAll('input[name="category"]');
    const descriptionInput = document.getElementById("wasteDescription");
    const guideInput = document.getElementById("sortingGuide");
    const noteInput = document.getElementById("curatorNote");

    const categoryError = document.getElementById("categoryError");
    const reviewFeedback = document.getElementById("reviewFeedback");

    const summaryCategory = document.getElementById("summaryCategory");
    const summaryDescription = document.getElementById("summaryDescription");
    const summaryGuide = document.getElementById("summaryGuide");
    const summaryStatus = document.getElementById("summaryStatus");

    const approveButton = document.getElementById("approveButton");
    const rejectButton = document.getElementById("rejectButton");
    const galleryLink = document.getElementById("galleryLink");
    const previewCardLink = document.getElementById("previewCardLink");

    // ─── Session Data ────────────────────────────────────────────────────────
    const savedImage = sessionStorage.getItem("ecosortImage");
    const savedFileName = sessionStorage.getItem("ecosortFileName");

    // State curator
    let currentAccount = null;
    let isCurator = false;
    let isCheckingCurator = false;

    // AI Data yang valid untuk gambar ini
    let validAiData = null;

    // ─── Image Setup ─────────────────────────────────────────────────────────
    if (savedImage) {
        reviewImage.src = savedImage;
        reviewImage.hidden = false;
        reviewEmptyImage.hidden = true;
        reviewFileName.textContent = savedFileName || "Gambar pengguna";
    } else {
        reviewImage.hidden = true;
        reviewEmptyImage.hidden = false;
        reviewFileName.textContent = "Tidak tersedia";
    }

    // ─── Image Signature (harus cocok dengan hasil.js) ──────────────────────
    function imageSignature() {
        return (savedFileName || "") + ":" + (savedImage ? savedImage.length : 0);
    }

    // ─── AI Helper Functions ─────────────────────────────────────────────────
    function formatSortingGuide(guide) {
        if (!guide) return "";
        if (Array.isArray(guide)) {
            return guide.map((step, idx) => `${idx + 1}. ${step}`).join("\n");
        }
        return String(guide);
    }

    function applyAiDataToForm(ai, force = false) {
        if (!ai) return;

        const suggestion = ai.suggestion || {};
        const explanation = ai.explanation || {};

        // 1. Kategori radio
        if (suggestion.category && (force || !document.querySelector('input[name="category"]:checked'))) {
            const targetRadio = document.querySelector(`input[name="category"][value="${suggestion.category}"]`);
            if (targetRadio) {
                targetRadio.checked = true;
            }
        }

        // 2. Deskripsi (maxlength 500)
        if (explanation.description && (force || !descriptionInput.value.trim())) {
            descriptionInput.value = explanation.description.slice(0, 500);
        }

        // 3. Panduan pemilahan (maxlength 1000)
        const guideFormatted = formatSortingGuide(explanation.sorting_guide);
        if (guideFormatted && (force || !guideInput.value.trim())) {
            guideInput.value = guideFormatted.slice(0, 1000);
        }

        categoryError.textContent = "";
        updateSummary();
    }

    function initAiRecommendation() {
        if (!savedImage) {
            showEmptyAi();
            return;
        }

        const cachedAI = sessionStorage.getItem("ecosortAI");
        const cachedFor = sessionStorage.getItem("ecosortAIFor");

        // Baca ecosortAI HANYA jika ecosortAIFor cocok dengan gambar yang sedang ditinjau
        if (cachedAI && cachedFor === imageSignature()) {
            try {
                validAiData = JSON.parse(cachedAI);
            } catch (_) {
                validAiData = null;
            }
        } else {
            validAiData = null;
        }

        if (!validAiData) {
            showEmptyAi();
            return;
        }

        // Tampilkan elemen dinamis
        aiEmptyPlaceholder.hidden = true;
        aiContentBox.hidden = false;
        aiStatusBadge.textContent = "Tersedia";
        aiStatusBadge.className = "rv-pending";
        aiStatusBadge.style.background = "#e8f3e7";
        aiStatusBadge.style.color = "#24583d";

        const suggestion = validAiData.suggestion || {};
        const confNum = Number(suggestion.confidence);
        const confText = isNaN(confNum) ? "-" : Math.round(confNum * 100) + "%";

        aiCategoryText.textContent = suggestion.category || "-";
        aiConfidenceText.textContent = confText;

        let agreementText = "-";
        if (suggestion.agreement === true) {
            agreementText = "YOLO dan CNN sepakat";
        } else if (suggestion.agreement === false) {
            agreementText = "Berbeda, perlu dicek kurator";
        }
        aiAgreementText.textContent = agreementText;

        // Penanda mode demo / mock
        if (validAiData.mock) {
            aiMockNoticeRow.hidden = false;
        } else {
            aiMockNoticeRow.hidden = true;
        }

        // Isi otomatis form hanya untuk kolom yang masih kosong
        applyAiDataToForm(validAiData, false);
    }

    function showEmptyAi() {
        validAiData = null;
        aiEmptyPlaceholder.hidden = false;
        aiContentBox.hidden = true;
        aiStatusBadge.textContent = "Belum Ada Hasil";
        aiStatusBadge.className = "rv-pending";
        aiStatusBadge.style.background = "#fff5df";
        aiStatusBadge.style.color = "#946d20";
    }

    if (reapplyAiBtn) {
        reapplyAiBtn.addEventListener("click", () => {
            if (validAiData) {
                applyAiDataToForm(validAiData, true);
                reviewFeedback.textContent = "Rekomendasi AI berhasil diterapkan ulang ke formulir.";
                reviewFeedback.style.color = "var(--rv-green)";
            }
        });
    }

    // ─── Summary Update ──────────────────────────────────────────────────────
    function updateSummary() {
        const selectedCategory = document.querySelector('input[name="category"]:checked');

        summaryCategory.textContent = selectedCategory
            ? selectedCategory.value
            : "Belum dipilih";

        summaryDescription.textContent =
            descriptionInput.value.trim() || "Belum diisi";

        summaryGuide.textContent =
            guideInput.value.trim() || "Belum diisi";

        if (summaryStatus.textContent !== "Disetujui" && summaryStatus.textContent !== "Ditolak") {
            summaryStatus.textContent = "Menunggu pemeriksaan";
        }
    }

    categoryInputs.forEach((input) => {
        input.addEventListener("change", () => {
            categoryError.textContent = "";
            reviewFeedback.textContent = "";
            if (summaryStatus.textContent !== "Disetujui" && summaryStatus.textContent !== "Ditolak") {
                summaryStatus.textContent = "Menunggu pemeriksaan";
            }
            updateSummary();
        });
    });

    descriptionInput.addEventListener("input", updateSummary);
    guideInput.addEventListener("input", updateSummary);
    noteInput.addEventListener("input", () => {
        reviewFeedback.textContent = "";
    });

    // ─── Akses Kurator (5 State) ─────────────────────────────────────────────
    // Keadaan:
    // 1. MetaMask tidak ada (NO_WALLET)
    // 2. Belum terhubung (NOT_CONNECTED)
    // 3. Sedang memeriksa (CHECKING)
    // 4. Kurator terverifikasi (CURATOR)
    // 5. Bukan kurator (NOT_CURATOR)

    function renderCuratorState(state, account, customMsg) {
        switch (state) {
            case "NO_WALLET":
                curatorStatusTitle.textContent = "MetaMask Tidak Terdeteksi";
                curatorStatusMessage.textContent =
                    "Ekstensi MetaMask tidak ditemukan di browser ini. Pasang MetaMask untuk melakukan kurasi.";
                connectWalletBtn.style.display = "none";
                break;

            case "NOT_CONNECTED":
                curatorStatusTitle.textContent = "Dompet Belum Terhubung";
                curatorStatusMessage.textContent =
                    customMsg || "Silakan hubungkan MetaMask untuk memverifikasi hak akses kurator Anda.";
                connectWalletBtn.style.display = "inline-block";
                connectWalletBtn.textContent = "Connect MetaMask";
                break;

            case "CHECKING":
                curatorStatusTitle.textContent = "Sedang Memeriksa Otorisasi...";
                curatorStatusMessage.textContent =
                    "Memverifikasi status kurator on-chain untuk alamat dompet...";
                connectWalletBtn.style.display = "none";
                break;

            case "CURATOR":
                curatorStatusTitle.textContent = "Kurator Terverifikasi";
                curatorStatusMessage.textContent =
                    `Dompet: ${account} — Terverifikasi sebagai kurator on-chain. Anda memiliki wewenang untuk menyetujui kartu ini.`;
                connectWalletBtn.style.display = "none";
                break;

            case "NOT_CURATOR":
                curatorStatusTitle.textContent = "Akses Terbatas (Bukan Kurator)";
                curatorStatusMessage.textContent =
                    customMsg || `Dompet ${account} bukan kurator terdaftar di smart contract. Hanya kurator yang dapat menyetujui kartu.`;
                connectWalletBtn.style.display = "inline-block";
                connectWalletBtn.textContent = "Ganti Akun";
                break;
        }
    }

    async function checkCuratorStatus(silent = true) {
        if (!window.EcoSortWeb3 || !window.EcoSortWeb3.hasWallet()) {
            renderCuratorState("NO_WALLET");
            currentAccount = null;
            isCurator = false;
            return;
        }

        isCheckingCurator = true;
        renderCuratorState("CHECKING");

        let account = null;
        try {
            account = await window.EcoSortWeb3.getAccount();
        } catch (_) {
            account = null;
        }

        if (!account) {
            currentAccount = null;
            isCurator = false;
            isCheckingCurator = false;
            renderCuratorState("NOT_CONNECTED");
            return;
        }

        currentAccount = account;

        try {
            const ok = await window.EcoSortWeb3.isCurator(account);
            isCurator = Boolean(ok);

            if (isCurator) {
                renderCuratorState("CURATOR", account);
            } else {
                renderCuratorState("NOT_CURATOR", account);
            }
        } catch (err) {
            console.error("Gagal memeriksa isCurator on-chain:", err);
            isCurator = false;
            renderCuratorState(
                "NOT_CURATOR",
                account,
                `Gagal memeriksa status kurator di smart contract: ${err.shortMessage || err.message}`
            );
        } finally {
            isCheckingCurator = false;
        }
    }

    connectWalletBtn.addEventListener("click", async () => {
        if (!window.EcoSortWeb3 || !window.EcoSortWeb3.hasWallet()) {
            renderCuratorState("NO_WALLET");
            return;
        }

        renderCuratorState("CHECKING");

        if (currentAccount) {
            try {
                await window.ethereum.request({
                    method: "wallet_requestPermissions",
                    params: [{ eth_accounts: {} }]
                });
            } catch (err) {
                console.warn("Pemilihan akun MetaMask dibatalkan:", err);
            }
            // Jika pengguna membatalkan, tetap lanjutkan ke pemeriksaan ulang status kurator
            await checkCuratorStatus(false);
        } else {
            try {
                const account = await window.EcoSortWeb3.connect();
                if (account) {
                    await checkCuratorStatus(false);
                }
            } catch (err) {
                console.error("Gagal menghubungkan wallet:", err);
                renderCuratorState("NOT_CONNECTED", null, window.EcoSortWeb3.translateError(err));
            }
        }
    });

    if (window.EcoSortWeb3 && window.EcoSortWeb3.onAccountsChanged) {
        window.EcoSortWeb3.onAccountsChanged((_newAccount) => {
            checkCuratorStatus(true);
        });
    }

    // ─── Approve Review ──────────────────────────────────────────────────────
    approveButton.addEventListener("click", async () => {
        if (!savedImage) {
            reviewFeedback.textContent = "Tidak ada gambar yang tersedia untuk dikurasi.";
            reviewFeedback.style.color = "#c43e3e";
            return;
        }

        const selectedCategory = document.querySelector('input[name="category"]:checked');
        if (!selectedCategory) {
            categoryError.textContent = "Silakan pilih kategori final terlebih dahulu.";
            categoryError.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }

        if (!descriptionInput.value.trim()) {
            reviewFeedback.textContent = "Silakan isi deskripsi sampah terlebih dahulu.";
            reviewFeedback.style.color = "#c43e3e";
            descriptionInput.focus();
            return;
        }

        if (!guideInput.value.trim()) {
            reviewFeedback.textContent = "Silakan isi panduan pemilahan terlebih dahulu.";
            reviewFeedback.style.color = "#c43e3e";
            guideInput.focus();
            return;
        }

        // Cek koneksi wallet kurator
        if (!window.EcoSortWeb3 || !window.EcoSortWeb3.hasWallet()) {
            reviewFeedback.textContent = "MetaMask tidak terdeteksi. Silakan instal MetaMask.";
            reviewFeedback.style.color = "#c43e3e";
            return;
        }

        // Jika belum terhubung, hubungkan dulu
        if (!currentAccount) {
            try {
                reviewFeedback.textContent = "Menghubungkan ke MetaMask...";
                reviewFeedback.style.color = "var(--rv-muted)";
                currentAccount = await window.EcoSortWeb3.connect();
                await checkCuratorStatus(false);
            } catch (err) {
                reviewFeedback.textContent = "Koneksi MetaMask dibatalkan: " + window.EcoSortWeb3.translateError(err);
                reviewFeedback.style.color = "#c43e3e";
                return;
            }
        }

        if (isCheckingCurator) {
            reviewFeedback.textContent = "Sedang memeriksa status kurator on-chain, silakan tunggu sebentar...";
            reviewFeedback.style.color = "var(--rv-muted)";
            return;
        }

        if (!isCurator) {
            reviewFeedback.textContent = "Akses ditolak: Dompet Anda bukan kurator yang terdaftar di smart contract.";
            reviewFeedback.style.color = "#c43e3e";
            return;
        }

        approveButton.disabled = true;
        approveButton.textContent = "Memproses...";

        try {
            // Hitung imageHash (SHA-256) lewat EcoSortWeb3.sha256Hex
            const blob = await fetch(savedImage).then((r) => r.blob());
            const imageHash = await window.EcoSortWeb3.sha256Hex(blob);

            let aiSuggestion = null;
            if (validAiData) {
                aiSuggestion = {
                    category: validAiData.suggestion ? validAiData.suggestion.category : null,
                    confidence: validAiData.suggestion ? validAiData.suggestion.confidence : null,
                    agreement: validAiData.suggestion ? Boolean(validAiData.suggestion.agreement) : false,
                    mock: Boolean(validAiData.mock)
                };
            }

            const reviewData = {
                fileName: savedFileName || "Gambar pengguna",
                category: selectedCategory.value,
                description: descriptionInput.value.trim(),
                sortingGuide: guideInput.value.trim(),
                curatorNote: noteInput.value.trim(),
                status: "Disetujui",
                imageHash: imageHash,
                curator: currentAccount,
                approvedAt: Date.now(),
                aiSuggestion: aiSuggestion
            };

            // Pasang pendengar ecosort:saved dan ecosort:save-failed SEBELUM mengirim ecosort:approved
            const savePromise = new Promise((resolve, reject) => {
                let timer = null;

                function cleanup() {
                    if (timer) clearTimeout(timer);
                    document.removeEventListener("ecosort:saved", onSaved);
                    document.removeEventListener("ecosort:save-failed", onFailed);
                }

                function onSaved() {
                    cleanup();
                    resolve();
                }

                function onFailed(e) {
                    cleanup();
                    const msg = (e.detail && e.detail.message) || "Gagal menyimpan ke galeri.";
                    reject(new Error(msg));
                }

                document.addEventListener("ecosort:saved", onSaved);
                document.addEventListener("ecosort:save-failed", onFailed);

                timer = setTimeout(() => {
                    cleanup();
                    reject(new Error("Batas waktu penyimpanan (5 detik) terlampaui."));
                }, 5000);
            });

            sessionStorage.setItem("ecosortReview", JSON.stringify(reviewData));
            sessionStorage.removeItem("ecosortSelectedCard");

            // Kirim event custom agar galeri-storage.js menyimpannya ke IndexedDB
            document.dispatchEvent(new CustomEvent("ecosort:approved", { detail: reviewData }));

            // Tunggu konfirmasi penyimpanan dari galeri-storage.js
            await savePromise;

            summaryStatus.textContent = "Disetujui";

            if (previewCardLink) previewCardLink.hidden = false;
            if (galleryLink) galleryLink.hidden = false;

            reviewFeedback.textContent = "Kurasi berhasil disetujui dan disimpan ke galeri!";
            reviewFeedback.style.color = "var(--rv-green)";

            approveButton.textContent = "Kurasi Disetujui";
            approveButton.disabled = true;
            approveButton.style.opacity = "0.65";
            approveButton.style.cursor = "not-allowed";

            rejectButton.disabled = true;
            rejectButton.style.opacity = "0.5";
        } catch (err) {
            console.error("Gagal memproses persetujuan kurasi:", err);
            sessionStorage.removeItem("ecosortReview");

            if (previewCardLink) previewCardLink.hidden = true;
            if (galleryLink) galleryLink.hidden = true;

            reviewFeedback.textContent = "Gagal menyetujui kurasi: " + (err.message || err);
            reviewFeedback.style.color = "#c43e3e";

            approveButton.disabled = false;
            approveButton.style.opacity = "1";
            approveButton.style.cursor = "pointer";
            approveButton.textContent = "Setujui Kurasi →";
        }
    });

    // ─── Reject Review ───────────────────────────────────────────────────────
    rejectButton.addEventListener("click", () => {
        const confirmed = window.confirm(
            "Apakah kamu yakin ingin menolak pengajuan ini?"
        );

        if (!confirmed) {
            return;
        }

        sessionStorage.removeItem("ecosortReview");

        summaryStatus.textContent = "Ditolak";
        reviewFeedback.textContent = "Pengajuan kurasi telah ditolak.";
        reviewFeedback.style.color = "#bd4b4b";

        approveButton.disabled = true;
        rejectButton.disabled = true;
        approveButton.style.opacity = "0.5";
        rejectButton.style.opacity = "0.5";
    });

    // ─── Initial Execution ───────────────────────────────────────────────────
    updateSummary();
    initAiRecommendation();
    checkCuratorStatus(true);
})();
