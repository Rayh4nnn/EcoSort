// =========================================
// ECOSORT - API HELPER (backend AI)
// Membutuhkan: config.js (window.ECOSORT_CONFIG)
// =========================================
(function () {
    "use strict";

    const cfg = window.ECOSORT_CONFIG || {};
    const BASE = (cfg.API_BASE || "http://localhost:8000").replace(/\/$/, "");
    const TIMEOUT_MS = 45000;

    class ApiError extends Error {
        constructor(code, message) {
            super(message);
            this.name = "ApiError";
            this.code = code;
        }
    }

    async function request(path, options) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

        let response;
        try {
            response = await fetch(BASE + path, {
                ...options,
                signal: controller.signal
            });
        } catch (error) {
            if (error.name === "AbortError") {
                throw new ApiError("TIMEOUT", "Server terlalu lama merespons. Coba lagi.");
            }
            throw new ApiError(
                "NETWORK",
                "Tidak dapat terhubung ke server AI. Pastikan backend berjalan di " + BASE + "."
            );
        } finally {
            clearTimeout(timer);
        }

        let data = null;
        try {
            data = await response.json();
        } catch (_) {
            // respons bukan JSON
        }

        if (!response.ok) {
            const err = data && data.error;
            const detail = data && typeof data.detail === "string" ? data.detail : null;
            throw new ApiError(
                (err && err.code) || "HTTP_" + response.status,
                (err && err.message) || detail || "Permintaan gagal (" + response.status + ")."
            );
        }

        return data;
    }

    // POST /api/classify
    function classify(blob, fileName) {
        const form = new FormData();
        form.append("image", blob, fileName || "image.jpg");
        return request("/api/classify", { method: "POST", body: form });
    }

    // POST /api/ipfs/upload  -> { imageCid, metadataCid }
    function uploadToIPFS(blob, metadataObject, fileName) {
        const form = new FormData();
        form.append("image", blob, fileName || "ecosort-card.jpg");
        form.append("metadata", JSON.stringify(metadataObject));
        return request("/api/ipfs/upload", { method: "POST", body: form });
    }

    // GET /health
    function health() {
        return request("/health", { method: "GET" });
    }

    // Data URL (sessionStorage) -> Blob
    async function dataUrlToBlob(dataUrl) {
        const response = await fetch(dataUrl);
        return response.blob();
    }

    window.EcoSortAPI = { classify, uploadToIPFS, health, dataUrlToBlob, ApiError, BASE };
})();
