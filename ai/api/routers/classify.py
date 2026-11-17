"""
routers/classify.py — POST /api/classify
"""
from __future__ import annotations

import hashlib
import io
import logging

from fastapi import APIRouter, File, HTTPException, UploadFile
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
from services.explainer import get_explanation
from services.mock_ai import CLASSIFIER_NAME, DETECTOR_NAME, classify_mock

logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg"}
MAX_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB


def _error(code: str, message: str, status: int = 400):
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
    )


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
    else:
        # Placeholder untuk model asli (Tahap 6)
        try:
            from services.detector import detect  # noqa: PLC0415
            from services.classifier import classify_image  # noqa: PLC0415

            result = {**detect(raw, img_width, img_height), **classify_image(raw)}
            is_mock = False
            detector_name = "yolov8n"
            classifier_name = "mobilenetv2"
        except ImportError:
            logger.error("Model tidak tersedia. Set USE_MOCK_AI=true.")
            return _error("INTERNAL", "Model belum dimuat. Set USE_MOCK_AI=true.", 500)

    # ── Penjelasan ────────────────────────────────────────────────────────────
    explanation_dict = await get_explanation(result["suggestion_category"])

    # ── Susun respons ─────────────────────────────────────────────────────────
    response = ClassifyResponse(
        mock=is_mock,
        image_hash=image_hash,
        detections=[BBox(**d) for d in result["detections"]],
        classifier=ClassifierResult(
            label=result["cnn_label"],
            confidence=result["cnn_conf"],
            scores=result["scores"],
        ),
        suggestion=Suggestion(
            category=result["suggestion_category"],
            confidence=result["suggestion_confidence"],
            agreement=result["agreement"],
        ),
        explanation=Explanation(**explanation_dict),
        models=Models(detector=detector_name, classifier=classifier_name),
    )
    return response

