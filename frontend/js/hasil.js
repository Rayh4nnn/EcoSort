// =========================================
// ECOSORT - HASIL KLASIFIKASI
// Membutuhkan: config.js, api.js
// =========================================
(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);

    const resultImage = $("resultImage");
    const emptyImage = $("emptyImage");
    const resultFileName = $("resultFileName");
    const imageContainer = $("imageContainer");
    const boxLayer = $("boxLayer");
    const detectionList = $("detectionList");

    const statusBadge = $("statusBadge");
    const loadingState = $("loadingState");
    const errorState = $("errorState");
    const resultState = $("resultState");
    const errorTitle = $("errorTitle");
    const errorMessage = $("errorMessage");
    const retryButton = $("retryButton");
    const nextStatus = $("nextStatus");

    const savedImage = sessionStorage.getItem("ecosortImage");
    const savedFileName = sessionStorage.getItem("ecosortFileName");

    const CATEGORY_COLORS = {
        Organik: "#2f9e44",
        Plastik: "#1c7ed6",
        Kertas: "#f08c00"
    };
    const UNKNOWN_COLOR = "#868e96";

    let currentDetections = [];


    // ---------- Helper tampilan ----------

    function colorFor(label) {
        return CATEGORY_COLORS[label] || UNKNOWN_COLOR;
    }

    function percent(value) {
        const number = Number(value);
        return isNaN(number) ? "-" : Math.round(number * 100) + "%";
    }

    function setBadge(text, kind) {
        statusBadge.textContent = text;
        statusBadge.classList.remove("hr-ai-ok", "hr-ai-err");

        if (kind === "ok") statusBadge.classList.add("hr-ai-ok");
        if (kind === "err") statusBadge.classList.add("hr-ai-err");
    }

    function showState(state) {
        loadingState.hidden = state !== "loading";
        errorState.hidden = state !== "error";
        resultState.hidden = state !== "result";
    }

    function setText(id, value) {
        $(id).textContent = value === undefined || value === null || value === ""
            ? "-"
            : String(value);
    }


    // ---------- Bounding box ----------
    // Gambar ditampilkan dengan object-fit: contain, jadi posisi dihitung
    // dari ukuran area tampil dan ukuran asli gambar.

    function drawBoxes() {
        boxLayer.innerHTML = "";

        if (!currentDetections.length || !resultImage.naturalWidth) {
            return;
        }

        const naturalW = resultImage.naturalWidth;
        const naturalH = resultImage.naturalHeight;

        const boxW = imageContainer.clientWidth;
        const boxH = imageContainer.clientHeight;

        const scale = Math.min(boxW / naturalW, boxH / naturalH);

        const offsetX = (boxW - naturalW * scale) / 2;
        const offsetY = (boxH - naturalH * scale) / 2;

        currentDetections.forEach((det) => {
            if (!Array.isArray(det.bbox) || det.bbox.length < 4) return;

            const [x1, y1, x2, y2] = det.bbox.map(Number);
            const color = colorFor(det.label);

            const box = document.createElement("div");
            box.className = "hr-ai-box";
            box.style.left = offsetX + x1 * scale + "px";
            box.style.top = offsetY + y1 * scale + "px";
            box.style.width = (x2 - x1) * scale + "px";
            box.style.height = (y2 - y1) * scale + "px";
            box.style.borderColor = color;

            const tag = document.createElement("span");
            tag.className = "hr-ai-box-tag";
            tag.style.background = color;
            tag.textContent = (det.label || "?") + " " + percent(det.confidence);

            box.appendChild(tag);
            boxLayer.appendChild(box);
        });
    }

    window.addEventListener("resize", drawBoxes);


    // ---------- Render hasil ----------

    function renderDetectionList(detections) {
        detectionList.innerHTML = "";

        if (!detections.length) {
            detectionList.hidden = true;
            return;
        }

        detections.forEach((det) => {
            const item = document.createElement("span");
            item.className = "hr-ai-legend-item";

            const dot = document.createElement("i");
            dot.style.background = colorFor(det.label);

            item.appendChild(dot);
            item.appendChild(
                document.createTextNode((det.label || "?") + " " + percent(det.confidence))
            );

            detectionList.appendChild(item);
        });

        detectionList.hidden = false;
    }

    function renderScores(scores) {
        const list = $("scoreList");
        list.innerHTML = "";

        if (!scores) return;

        Object.keys(scores).forEach((label) => {
            const value = Number(scores[label]) || 0;

            const row = document.createElement("div");
            row.className = "hr-ai-score-row";

            const name = document.createElement("span");
            name.textContent = label;

            const track = document.createElement("div");
            track.className = "hr-ai-score-track";

            const fill = document.createElement("div");
            fill.className = "hr-ai-score-fill";
            fill.style.width = Math.max(0, Math.min(100, value * 100)) + "%";
            fill.style.background = colorFor(label);
            track.appendChild(fill);

            const num = document.createElement("strong");
            num.textContent = percent(value);

            row.appendChild(name);
            row.appendChild(track);
            row.appendChild(num);
            list.appendChild(row);
        });
    }

    function renderGuide(guide) {
        const target = $("explainGuide");
        target.innerHTML = "";

        const steps = Array.isArray(guide)
            ? guide
            : String(guide || "")
                .split(/\n+/)
                .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
                .filter(Boolean);

        if (steps.length > 1) {
            const ol = document.createElement("ol");
            steps.forEach((step) => {
                const li = document.createElement("li");
                li.textContent = step;
                ol.appendChild(li);
            });
            target.appendChild(ol);
        } else {
            const p = document.createElement("p");
            p.textContent = steps[0] || "-";
            target.appendChild(p);
        }
    }

    function render(result) {
        const suggestion = result.suggestion || {};
        const classifier = result.classifier || {};
        const models = result.models || {};
        const explanation = result.explanation || {};

        const category = suggestion.category || "Tidak dikenali";
        const color = colorFor(category);

        const chip = $("categoryChip");
        chip.textContent = category;
        chip.style.background = color;

        setText("confidenceBig", percent(suggestion.confidence));
        setText("predCategory", category);
        setText("predConfidence", percent(suggestion.confidence));
        setText("modelDetector", models.detector);
        setText("modelClassifier",
            (models.classifier || "CNN") +
            (classifier.label ? " (" + classifier.label + " " + percent(classifier.confidence) + ")" : "")
        );

        let agreement = "-";
        if (suggestion.agreement === true) agreement = "YOLO dan CNN sepakat";
        if (suggestion.agreement === false) agreement = "Berbeda, perlu dicek kurator";
        setText("predAgreement", agreement);

        renderScores(classifier.scores);

        $("mockNotice").hidden = !result.mock;

        currentDetections = Array.isArray(result.detections) ? result.detections : [];
        renderDetectionList(currentDetections);
        drawBoxes();

        // Penjelasan edukasi
        setText("explainDescription", explanation.description);
        setText("explainImpact", explanation.impact);
        renderGuide(explanation.sorting_guide);

        const sourceLabel = explanation.source === "llm"
            ? "Dihasilkan LLM"
            : "Template standar";
        setText("explainSource", sourceLabel);

        $("explainSection").hidden = false;

        setBadge(result.mock ? "Hasil Simulasi" : "Analisis Selesai", "ok");
        nextStatus.textContent = "Siap direview";
        showState("result");
    }

    function showError(error) {
        sessionStorage.removeItem("ecosortAI");
        sessionStorage.removeItem("ecosortAIFor");

        const code = error && error.code;
        errorTitle.textContent = code === "NETWORK" ? "Server AI Tidak Terjangkau" : "Analisis Gagal";
        errorMessage.textContent =
            (error && error.message) || "Terjadi kesalahan saat menganalisis gambar.";

        currentDetections = [];
        boxLayer.innerHTML = "";
        detectionList.hidden = true;
        $("explainSection").hidden = true;

        setBadge("Gagal", "err");
        nextStatus.textContent = "Review manual";
        showState("error");
    }


    // ---------- Alur utama ----------

    // Penanda agar hasil lama tidak dipakai untuk gambar baru.
    function imageSignature() {
        return (savedFileName || "") + ":" + (savedImage ? savedImage.length : 0);
    }

    async function analyze(force) {
        const cached = sessionStorage.getItem("ecosortAI");
        const cachedFor = sessionStorage.getItem("ecosortAIFor");

        if (!force && cached && cachedFor === imageSignature()) {
            try {
                render(JSON.parse(cached));
                return;
            } catch (_) {
                // cache rusak, lanjut analisis ulang
            }
        }

        showState("loading");
        setBadge("Menganalisis...");
        nextStatus.textContent = "Menunggu hasil";
        retryButton.disabled = true;

        try {
            const blob = await EcoSortAPI.dataUrlToBlob(savedImage);
            const result = await EcoSortAPI.classify(blob, savedFileName || "image.jpg");

            sessionStorage.setItem("ecosortAI", JSON.stringify(result));
            sessionStorage.setItem("ecosortAIFor", imageSignature());

            render(result);
        } catch (error) {
            console.error("Klasifikasi gagal:", error);
            showError(error);
        } finally {
            retryButton.disabled = false;
        }
    }

    function init() {
        if (!savedImage) {
            resultImage.hidden = true;
            emptyImage.hidden = false;
            resultFileName.textContent = "Tidak tersedia";

            errorTitle.textContent = "Gambar Tidak Ditemukan";
            errorMessage.textContent = "Silakan unggah gambar terlebih dahulu.";
            retryButton.hidden = true;

            setBadge("Tidak ada gambar", "err");
            showState("error");
            return;
        }

        resultImage.src = savedImage;
        resultImage.hidden = false;
        emptyImage.hidden = true;
        resultFileName.textContent = savedFileName || "Gambar pengguna";

        resultImage.addEventListener("load", drawBoxes);

        analyze(false);
    }

    retryButton.addEventListener("click", () => analyze(true));

    init();
})();
