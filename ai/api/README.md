# EcoSort AI API (FastAPI)

Backend klasifikasi gambar sampah (YOLOv8 + MobileNetV2 + Gemini LLM) dan upload IPFS (Pinata).

## Instalasi

### 1. Dependensi Dasar (Mode Mock)

```powershell
cd ai\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. Dependensi Model AI Nyata (Tahap 6)

Di Windows, instal PyTorch dan TorchVision versi CPU terlebih dahulu agar tidak mengunduh paket CUDA besar:

```powershell
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements-ai.txt
```

## Konfigurasi `.env`

Salin `.env.example` menjadi `.env`:

```powershell
Copy-Item .env.example .env
```

Variabel penting:
- `USE_MOCK_AI=true` (bawaan) atau `false` untuk memakai model nyata di `ai/models/`.
- `YOLO_MODEL_PATH=../models/yolo_waste.pt`
- `CNN_MODEL_PATH=../models/cnn_waste.pt`
- `YOLO_THRESHOLD=0.5`
- `CNN_THRESHOLD=0.8`

## Menjalankan Server & Test

```powershell
uvicorn main:app --reload --port 8000
```

Menjalankan unit test:

```powershell
pytest -v
```
