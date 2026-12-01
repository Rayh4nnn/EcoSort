"""
services/detector.py — Deteksi objek sampah menggunakan Ultralytics YOLO (CPU, lazy singleton).
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Dict, List, Optional

from PIL import Image

from config import get_settings
from services.decision import ModelNotLoadedError

logger = logging.getLogger(__name__)

_API_DIR = Path(__file__).resolve().parent.parent
_model = None
_loaded_path: Optional[str] = None


def _resolve_model_path(raw_path: str) -> Path:
    p = Path(raw_path)
    if p.exists():
        return p
    if not p.is_absolute():
        rel = _API_DIR / p
        if rel.exists():
            return rel
    return p


def get_detector():
    """Muat model YOLO sekali (lazy singleton) dari YOLO_MODEL_PATH."""
    global _model, _loaded_path
    settings = get_settings()
    resolved = _resolve_model_path(settings.yolo_model_path)
    resolved_str = str(resolved)

    if _model is not None and _loaded_path == resolved_str:
        return _model

    if not resolved.exists() or not resolved.is_file():
        raise ModelNotLoadedError(f"Berkas model YOLO tidak ditemukan: {resolved_str}")

    try:
        from ultralytics import YOLO  # noqa: PLC0415

        model = YOLO(resolved_str)
        _model = model
        _loaded_path = resolved_str
        logger.info("YOLO model loaded from %s", resolved_str)
        return _model
    except Exception as exc:
        _model = None
        _loaded_path = None
        raise ModelNotLoadedError(f"Gagal memuat model YOLO ({resolved_str}): {exc}") from exc


def ensure_loaded() -> bool:
    """Coba muat model YOLO; kembalikan True jika siap, False jika gagal (tanpa crash)."""
    try:
        get_detector()
        return True
    except Exception as exc:
        logger.warning("YOLO model belum siap: %s", exc)
        return False


def reset_detector() -> None:
    """Reset singleton (untuk keperluan pengujian)."""
    global _model, _loaded_path
    _model = None
    _loaded_path = None


def detect(image: Image.Image) -> List[Dict]:
    """
    Jalankan deteksi YOLO pada gambar PIL.
    Mengembalikan list {label, confidence, bbox [x1, y1, x2, y2]} dalam piksel gambar input,
    dengan conf >= 0.05, urut menurun, maksimal 10 deteksi.
    """
    model = get_detector()
    rgb_image = image.convert("RGB") if image.mode != "RGB" else image
    results = model.predict(source=rgb_image, conf=0.05, verbose=False, device="cpu")

    if not results:
        return []

    res = results[0]
    names = res.names or {}
    boxes = res.boxes
    if boxes is None or len(boxes) == 0:
        return []

    detections: List[Dict] = []
    for box in boxes:
        conf = float(box.conf[0].item() if hasattr(box.conf[0], "item") else box.conf[0])
        if conf < 0.05:
            continue
        cls_id = int(box.cls[0].item() if hasattr(box.cls[0], "item") else box.cls[0])
        label = str(names.get(cls_id, cls_id))
        xyxy = box.xyxy[0].tolist()
        detections.append(
            {
                "label": label,
                "confidence": round(conf, 4),
                "bbox": [round(float(v), 2) for v in xyxy],
            }
        )

    detections.sort(key=lambda d: d["confidence"], reverse=True)
    return detections[:10]
