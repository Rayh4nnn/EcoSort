"""
main.py — Entry point FastAPI EcoSort AI backend.
"""
from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from routers import classify, health, ipfs

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

settings = get_settings()

app = FastAPI(
    title="EcoSort AI API",
    description="Backend klasifikasi sampah (YOLO + CNN + LLM) untuk EcoSort.",
    version="1.0.0",
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(classify.router)
app.include_router(ipfs.router)
app.include_router(health.router)

logger.info(
    "EcoSort API started | mock_ai=%s | origins=%s",
    settings.use_mock_ai,
    settings.frontend_origins,
)

