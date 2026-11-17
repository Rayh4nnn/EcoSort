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
    return HealthResponse(
        status="ok",
        model_loaded=not settings.use_mock_ai,
        mock_mode=settings.use_mock_ai,
    )

