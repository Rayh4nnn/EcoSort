
// =========================================
// ECOSORT - IMAGE CLASSIFICATION
// =========================================

// Mengambil elemen HTML
const imageInput = document.getElementById("imageInput");
const dropzone = document.getElementById("dropzone");

const uploadContent = document.getElementById("uploadContent");
const previewContent = document.getElementById("previewContent");

const imagePreview = document.getElementById("imagePreview");
const fileName = document.getElementById("fileName");
const fileSize = document.getElementById("fileSize");

const selectImageButton = document.getElementById("selectImageButton");
const removeImageButton = document.getElementById("removeImageButton");
const analyzeButton = document.getElementById("analyzeButton");

const errorMessage = document.getElementById("errorMessage");
const selectedStatus = document.getElementById("selectedStatus");
const backendNotice = document.getElementById("backendNotice");

// Konfigurasi upload
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png"
];

// Menyimpan gambar yang dipilih
let selectedFile = null;
let previewURL = null;


// =========================================
// MEMBUKA FILE EXPLORER
// =========================================

selectImageButton.addEventListener("click", () => {
    imageInput.click();
});


// =========================================
// MEMILIH GAMBAR
// =========================================

imageInput.addEventListener("change", (event) => {
    const file = event.target.files[0];

    if (file) {
        handleImage(file);
    }
});


// =========================================
// VALIDASI DAN PREVIEW GAMBAR
// =========================================

function handleImage(file) {

    clearError();

    // Hapus data alur sebelumnya dari sessionStorage
    sessionStorage.removeItem("ecosortSelectedCard");
    sessionStorage.removeItem("ecosortReview");
    sessionStorage.removeItem("ecosortAI");
    sessionStorage.removeItem("ecosortAIFor");

    // Validasi format gambar
    if (!ALLOWED_TYPES.includes(file.type)) {
        showError("Format file tidak didukung. Gunakan JPG, JPEG, atau PNG.");
        imageInput.value = "";
        return;
    }

    // Validasi ukuran gambar
    if (file.size > MAX_FILE_SIZE) {
        showError("Ukuran gambar terlalu besar. Maksimal ukuran file adalah 5 MB.");
        imageInput.value = "";
        return;
    }

    // Menghapus preview sebelumnya
    if (previewURL) {
        URL.revokeObjectURL(previewURL);
    }

    selectedFile = file;
    previewURL = URL.createObjectURL(file);

    // Menampilkan gambar
    imagePreview.src = previewURL;

    // Menampilkan nama file
    fileName.textContent = file.name;

    // Menampilkan ukuran file
    fileSize.textContent = formatFileSize(file.size);

    // Mengubah tampilan upload menjadi preview
    uploadContent.hidden = true;
    previewContent.hidden = false;

    // Mengaktifkan tombol klasifikasi
    analyzeButton.disabled = false;

    selectedStatus.textContent = "1 gambar berhasil dipilih";

    // Menyembunyikan pemberitahuan backend
    backendNotice.hidden = true;
}


// =========================================
// FORMAT UKURAN FILE
// =========================================

function formatFileSize(bytes) {

    if (bytes < 1024) {
        return bytes + " B";
    }

    if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(1) + " KB";
    }

    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}


// =========================================
// MENGHAPUS GAMBAR
// =========================================

removeImageButton.addEventListener("click", () => {
    resetImage();
});

function resetImage() {

    if (previewURL) {
        URL.revokeObjectURL(previewURL);
        previewURL = null;
    }

    selectedFile = null;

    imageInput.value = "";
    imagePreview.src = "";

    uploadContent.hidden = false;
    previewContent.hidden = true;

    analyzeButton.disabled = true;

    selectedStatus.textContent = "Belum ada gambar yang dipilih";

    backendNotice.hidden = true;

    clearError();
}


// =========================================
// DRAG AND DROP
// =========================================

dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("ks-dragover");
});

dropzone.addEventListener("dragleave", (event) => {
    if (!dropzone.contains(event.relatedTarget)) {
        dropzone.classList.remove("ks-dragover");
    }
});

dropzone.addEventListener("drop", (event) => {

    event.preventDefault();

    dropzone.classList.remove("ks-dragover");

    const file = event.dataTransfer.files[0];

    if (file) {
        handleImage(file);
    }
});


// =========================================
// PESAN ERROR
// =========================================

function showError(message) {
    errorMessage.textContent = message;
}

function clearError() {
    errorMessage.textContent = "";
}



// =========================================
// TOMBOL MULAI KLASIFIKASI
// =========================================

analyzeButton.addEventListener("click", () => {

    if (!selectedFile) {
        showError("Silakan pilih gambar terlebih dahulu.");
        return;
    }

    // Mengubah gambar menjadi Data URL
    const reader = new FileReader();

    reader.onload = function(event) {

        // Menyimpan gambar sementara di sessionStorage
        sessionStorage.setItem(
            "ecosortImage",
            event.target.result
        );

        sessionStorage.setItem(
            "ecosortFileName",
            selectedFile.name
        );

        // Berpindah ke halaman hasil
        window.location.href = "hasil.html";

    };

    reader.onerror = function() {
        showError("Gambar gagal diproses. Silakan coba lagi.");
    };

    reader.readAsDataURL(selectedFile);

});


// =========================================
// MEMBERSIHKAN PREVIEW SAAT HALAMAN DITUTUP
// =========================================

window.addEventListener("beforeunload", () => {

    if (previewURL) {
        URL.revokeObjectURL(previewURL);
    }

});