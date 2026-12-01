"""
routers/health.py — GET /health
"""
from __future__ import annotations

from fastapi import APIRouter

from config import get_settings
from schemas import HealthResponse

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health():
    settings = get_settings()
    if settings.use_mock_ai:
        model_loaded = False
    else:
        from services.classifier import ensure_loaded as cnn_ready  # noqa: PLC0415
        from services.detector import ensure_loaded as yolo_ready  # noqa: PLC0415

        model_loaded = bool(yolo_ready() and cnn_ready())

    return HealthResponse(
        status="ok",
        model_loaded=model_loaded,
        mock_mode=settings.use_mock_ai,
    )
