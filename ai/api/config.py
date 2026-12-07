"""
config.py — Konfigurasi terpusat dari environment variables.
"""
from __future__ import annotations

import os
from functools import lru_cache
from typing import List

from dotenv import load_dotenv

load_dotenv()


class Settings:
    def __init__(self) -> None:
        # AI
        self.use_mock_ai: bool = os.getenv("USE_MOCK_AI", "true").lower() == "true"
        self.yolo_model_path: str = os.getenv("YOLO_MODEL_PATH", "../models/yolo_waste.pt")
        self.cnn_model_path: str = os.getenv("CNN_MODEL_PATH", "../models/cnn_waste.pt")
        self.yolo_threshold: float = float(os.getenv("YOLO_THRESHOLD", "0.5"))
        self.cnn_threshold: float = float(os.getenv("CNN_THRESHOLD", "0.8"))

        # LLM
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
        self.llm_model: str = os.getenv("LLM_MODEL", "gemini-1.5-flash")
        self.gemini_timeout: float = float(os.getenv("GEMINI_TIMEOUT", "25"))

        # IPFS
        self.pinata_jwt: str = os.getenv("PINATA_JWT", "")
        self.use_mock_ipfs: bool = os.getenv("USE_MOCK_IPFS", "false").lower() == "true"

    # CORS — daftar origin dipisah koma
    @property
    def frontend_origins(self) -> List[str]:
        raw = os.getenv(
            "FRONTEND_ORIGIN",
            "http://127.0.0.1:5500,http://localhost:5500",
        )
        return [o.strip() for o in raw.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
