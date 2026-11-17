"""
tests/conftest.py — Fixtures dan setup untuk pytest.
"""
from __future__ import annotations

import io
import os

import pytest
from fastapi.testclient import TestClient
from PIL import Image

# Pastikan mode mock aktif saat test
os.environ.setdefault("USE_MOCK_AI", "true")
os.environ.setdefault("USE_MOCK_IPFS", "true")
os.environ.setdefault("PINATA_JWT", "")
os.environ.setdefault("GEMINI_API_KEY", "")


@pytest.fixture(scope="session")
def client():
    # Import setelah env diset
    from main import app  # noqa: PLC0415

    return TestClient(app)


def _make_image(fmt: str = "JPEG", size: tuple = (200, 200)) -> bytes:
    """Buat gambar valid dalam memori."""
    img = Image.new("RGB", size, color=(100, 150, 200))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture
def jpeg_bytes():
    return _make_image("JPEG")


@pytest.fixture
def png_bytes():
    return _make_image("PNG")


@pytest.fixture
def large_jpeg_bytes():
    """Gambar JPEG > 5 MB."""
    # Buat raw bytes besar langsung (bukan dari Pillow, agar pasti > 5 MB)
    header = _make_image("JPEG", (10, 10))
    # Tambah padding agar total > 5 MB
    return header + b"\x00" * (5 * 1024 * 1024 + 1)

