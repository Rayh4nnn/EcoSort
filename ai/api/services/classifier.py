"""
services/classifier.py — Klasifikasi gambar sampah menggunakan MobileNetV2 (CPU, lazy singleton).
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List, Optional

from PIL import Image

from config import get_settings
from services.decision import ModelNotLoadedError

logger = logging.getLogger(__name__)

_API_DIR = Path(__file__).resolve().parent.parent
_DEFAULT_CLASSES = ["Organik", "Plastik", "Kertas"]
_DEFAULT_IMG_SIZE = 224
_DEFAULT_MEAN = [0.485, 0.456, 0.406]
_DEFAULT_STD = [0.229, 0.224, 0.225]

_classifier_state: Optional[Dict[str, Any]] = None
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


def get_classifier() -> Dict[str, Any]:
    """Muat model CNN MobileNetV2 sekali (lazy singleton) dari CNN_MODEL_PATH."""
    global _classifier_state, _loaded_path
    settings = get_settings()
    resolved = _resolve_model_path(settings.cnn_model_path)
    resolved_str = str(resolved)

    if _classifier_state is not None and _loaded_path == resolved_str:
        return _classifier_state

    if not resolved.exists() or not resolved.is_file():
        raise ModelNotLoadedError(f"Berkas model CNN tidak ditemukan: {resolved_str}")

    try:
        import torch  # noqa: PLC0415
        import torch.nn as nn  # noqa: PLC0415
        from torchvision import transforms  # noqa: PLC0415
        from torchvision.models import mobilenet_v2  # noqa: PLC0415

        try:
            checkpoint = torch.load(resolved_str, map_location="cpu", weights_only=True)
        except Exception:
            checkpoint = torch.load(resolved_str, map_location="cpu", weights_only=False)

        if isinstance(checkpoint, dict) and "state_dict" in checkpoint:
            state_dict = checkpoint["state_dict"]
            classes: List[str] = list(checkpoint.get("classes", _DEFAULT_CLASSES))
            img_size: int = int(checkpoint.get("img_size", _DEFAULT_IMG_SIZE))
            mean = list(checkpoint.get("mean", _DEFAULT_MEAN))
            std = list(checkpoint.get("std", _DEFAULT_STD))
        else:
            state_dict = checkpoint
            classes = list(_DEFAULT_CLASSES)
            img_size = _DEFAULT_IMG_SIZE
            mean = list(_DEFAULT_MEAN)
            std = list(_DEFAULT_STD)

        model = mobilenet_v2(weights=None)
        model.classifier = nn.Sequential(
            nn.Dropout(0.3),
            nn.Linear(1280, len(classes)),
        )
        model.load_state_dict(state_dict)
        model.to("cpu")
        model.eval()

        transform = transforms.Compose(
            [
                transforms.Resize((img_size, img_size)),
                transforms.ToTensor(),
                transforms.Normalize(mean=mean, std=std),
            ]
        )

        _classifier_state = {
            "model": model,
            "classes": classes,
            "img_size": img_size,
            "mean": mean,
            "std": std,
            "transform": transform,
        }
        _loaded_path = resolved_str
        logger.info("CNN model loaded from %s (classes=%s, img_size=%d)", resolved_str, classes, img_size)
        return _classifier_state
    except Exception as exc:
        _classifier_state = None
        _loaded_path = None
        raise ModelNotLoadedError(f"Gagal memuat model CNN ({resolved_str}): {exc}") from exc


def ensure_loaded() -> bool:
    """Coba muat model CNN; kembalikan True jika siap, False jika gagal (tanpa crash)."""
    try:
        get_classifier()
        return True
    except Exception as exc:
        logger.warning("CNN model belum siap: %s", exc)
        return False


def reset_classifier() -> None:
    """Reset singleton (untuk keperluan pengujian)."""
    global _classifier_state, _loaded_path
    _classifier_state = None
    _loaded_path = None


def classify_image(image: Image.Image) -> Dict[str, Any]:
    """
    Jalankan klasifikasi MobileNetV2 pada gambar PIL (CPU, eval, torch.no_grad).
    Praproses: convert RGB, resize langsung ke (img_size, img_size) tanpa crop,
    ToTensor, Normalize(mean, std).
    """
    import torch  # noqa: PLC0415

    state = get_classifier()
    rgb = image.convert("RGB")
    tensor = state["transform"](rgb).unsqueeze(0)

    with torch.no_grad():
        logits = state["model"](tensor)
        probs = torch.softmax(logits, dim=1)[0].cpu().tolist()

    classes: List[str] = state["classes"]
    scores = {cls_name: round(float(prob), 4) for cls_name, prob in zip(classes, probs)}
    best_idx = max(range(len(probs)), key=lambda i: probs[i])

    return {
        "label": classes[best_idx],
        "confidence": round(float(probs[best_idx]), 4),
        "scores": scores,
    }
