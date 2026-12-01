"""
routers/classify.py — POST /api/classify
"""
from __future__ import annotations

import hashlib
import io
import logging
from pathlib import Path

from fastapi import APIRouter, File, UploadFile
from fastapi.responses import JSONResponse
from PIL import Image

from config import get_settings
from schemas import (
    BBox,
    ClassifierResult,
    ClassifyResponse,
    Explanation,
    Models,
    Suggestion,
)
from services.decision import ModelNotLoadedError, decide_suggestion
from services.explainer import get_explanation
from services.mock_ai import CLASSIFIER_NAME, DETECTOR_NAME, classify_mock

logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg"}
MAX_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_INFERENCE_SIDE = 1280


def _error(code: str, message: str, status: int = 400):
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
    )


def _resize_for_inference(pil_img: Image.Image) -> tuple[Image.Image, float, float]:
    """
    Perkecil gambar (sisi terpanjang maksimal 1280) hanya untuk inferensi.
    Mengembalikan (gambar_inferensi, scale_x, scale_y) untuk mengembalikan bbox ke piksel asli.
    """
    orig_w, orig_h = pil_img.size
    max_side = max(orig_w, orig_h)
    if max_side <= MAX_INFERENCE_SIDE:
        return pil_img, 1.0, 1.0

    ratio = MAX_INFERENCE_SIDE / float(max_side)
    inf_w = max(1, int(round(orig_w * ratio)))
    inf_h = max(1, int(round(orig_h * ratio)))
    resized = pil_img.resize((inf_w, inf_h), Image.Resampling.BILINEAR)
    return resized, orig_w / float(inf_w), orig_h / float(inf_h)


def _scale_detections(
    detections: list[dict],
    scale_x: float,
    scale_y: float,
    orig_w: int,
    orig_h: int,
) -> list[dict]:
    """Skalakan bbox hasil deteksi kembali ke koordinat piksel gambar asli."""
    if scale_x == 1.0 and scale_y == 1.0:
        return detections

    scaled = []
    for det in detections:
        x1, y1, x2, y2 = det["bbox"]
        sx1 = max(0.0, min(float(orig_w), round(x1 * scale_x, 2)))
        sy1 = max(0.0, min(float(orig_h), round(y1 * scale_y, 2)))
        sx2 = max(0.0, min(float(orig_w), round(x2 * scale_x, 2)))
        sy2 = max(0.0, min(float(orig_h), round(y2 * scale_y, 2)))
        scaled.append(
            {
                "label": det["label"],
                "confidence": det["confidence"],
                "bbox": [sx1, sy1, sx2, sy2],
            }
        )
    return scaled


@router.post("/api/classify")
async def classify(image: UploadFile = File(...)):
    settings = get_settings()

    # ── Validasi content-type ──────────────────────────────────────────────────
    ct = (image.content_type or "").lower()
    if ct not in ALLOWED_CONTENT_TYPES:
        return _error("INVALID_IMAGE", "Hanya file JPEG atau PNG yang diizinkan.")

    # ── Baca bytes ─────────────────────────────────────────────────────────────
    raw = await image.read()

    # ── Validasi ukuran ───────────────────────────────────────────────────────
    if len(raw) > MAX_SIZE_BYTES:
        return _error("IMAGE_TOO_LARGE", "Ukuran gambar melebihi batas 5 MB.", 413)

    # ── Validasi konten gambar ─────────────────────────────────────────────────
    try:
        pil_img = Image.open(io.BytesIO(raw))
        pil_img.verify()
        pil_img = Image.open(io.BytesIO(raw))  # re-open setelah verify
        img_width, img_height = pil_img.size
    except Exception:
        return _error("INVALID_IMAGE", "File bukan gambar yang valid.")

    # ── Hash ──────────────────────────────────────────────────────────────────
    image_hash = "0x" + hashlib.sha256(raw).hexdigest()

    # ── Klasifikasi ───────────────────────────────────────────────────────────
    if settings.use_mock_ai:
        result = classify_mock(raw, img_width, img_height)
        is_mock = True
        detector_name = DETECTOR_NAME
        classifier_name = CLASSIFIER_NAME
        detections = result["detections"]
        cnn_label = result["cnn_label"]
        cnn_conf = result["cnn_conf"]
        scores = result["scores"]
        suggestion_dict = {
            "category": result["suggestion_category"],
            "confidence": result["suggestion_confidence"],
            "agreement": result["agreement"],
        }
    else:
        try:
            from services.classifier import classify_image  # noqa: PLC0415
            from services.detector import detect  # noqa: PLC0415

            inf_img, scale_x, scale_y = _resize_for_inference(pil_img)
            raw_detections = detect(inf_img)
            detections = _scale_detections(
                raw_detections, scale_x, scale_y, img_width, img_height
            )
            clf_res = classify_image(inf_img)
            suggestion_dict = decide_suggestion(
                detections,
                clf_res,
                yolo_threshold=settings.yolo_threshold,
                cnn_threshold=settings.cnn_threshold,
            )

            is_mock = False
            detector_name = Path(settings.yolo_model_path).name
            classifier_name = "mobilenetv2"
            cnn_label = clf_res["label"]
            cnn_conf = clf_res["confidence"]
            scores = clf_res["scores"]
        except ModelNotLoadedError as exc:
            logger.error("Model gagal dimuat: %s", exc)
            return _error(
                "MODEL_NOT_LOADED",
                "Model AI belum tersedia atau gagal dimuat.",
                503,
            )
        except Exception as exc:
            logger.exception("Kesalahan inferensi AI: %s", exc)
            return _error("INTERNAL", "Terjadi kesalahan saat memproses gambar.", 500)

    # ── Penjelasan ────────────────────────────────────────────────────────────
    explanation_dict = await get_explanation(suggestion_dict["category"])

    # ── Susun respons ─────────────────────────────────────────────────────────
    response = ClassifyResponse(
        mock=is_mock,
        image_hash=image_hash,
        detections=[BBox(**d) for d in detections],
        classifier=ClassifierResult(
            label=cnn_label,
            confidence=cnn_conf,
            scores=scores,
        ),
        suggestion=Suggestion(**suggestion_dict),
        explanation=Explanation(**explanation_dict),
        models=Models(detector=detector_name, classifier=classifier_name),
    )
    return response
