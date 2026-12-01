"""
schemas.py — Pydantic models untuk request / response.
Nama field harus persis sesuai spec bagian 6.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel


# ── /api/classify ──────────────────────────────────────────────────────────────

class BBox(BaseModel):
    label: str
    confidence: float
    bbox: List[float]  # [x1, y1, x2, y2] piksel gambar asli


class ClassifierResult(BaseModel):
    label: str
    confidence: float
    scores: Dict[str, float]  # {"Organik": ..., "Plastik": ..., "Kertas": ...}


class Suggestion(BaseModel):
    category: str
    confidence: float
    agreement: Optional[bool] = None


class Explanation(BaseModel):
    source: str          # "llm" | "fallback"
    description: str
    sorting_guide: str
    impact: str


class Models(BaseModel):
    detector: str
    classifier: str


class ClassifyResponse(BaseModel):
    mock: bool
    image_hash: str
    detections: List[BBox]
    classifier: ClassifierResult
    suggestion: Suggestion
    explanation: Explanation
    models: Models


# ── /api/ipfs/upload ──────────────────────────────────────────────────────────

class IPFSUploadResponse(BaseModel):
    imageCid: str
    metadataCid: str
    mock: Optional[bool] = None   # hanya ada jika USE_MOCK_IPFS=true


# ── /health ───────────────────────────────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    mock_mode: bool


# ── Error ─────────────────────────────────────────────────────────────────────

class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail

