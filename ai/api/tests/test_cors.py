"""
tests/test_cors.py
Uji: header CORS dikirim untuk origin yang diizinkan dan tidak dikirim untuk yang lain.
"""
from __future__ import annotations

import io


def _make_jpeg_bytes():
    from PIL import Image
    img = Image.new("RGB", (10, 10), color=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


ALLOWED_ORIGINS = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
]


def test_cors_allowed_origin_health(client):
    """Origin yang diizinkan harus mendapat Access-Control-Allow-Origin."""
    for origin in ALLOWED_ORIGINS:
        resp = client.get("/health", headers={"Origin": origin})
        assert "access-control-allow-origin" in resp.headers, (
            f"CORS header tidak ada untuk origin: {origin}"
        )
        acao = resp.headers["access-control-allow-origin"]
        assert acao == origin or acao == "*", (
            f"Unexpected ACAO: {acao} untuk origin: {origin}"
        )


def test_cors_preflight_allowed(client):
    """OPTIONS preflight harus mengembalikan 200 untuk origin yang diizinkan."""
    resp = client.options(
        "/api/classify",
        headers={
            "Origin": "http://127.0.0.1:5500",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert resp.status_code in (200, 204)


def test_cors_disallowed_origin_no_header(client):
    """Origin yang tidak diizinkan tidak boleh mendapat ACAO header."""
    resp = client.get(
        "/health",
        headers={"Origin": "http://evil.example.com"},
    )
    # FastAPI CORS middleware tidak menambahkan ACAO untuk origin tak dikenal
    acao = resp.headers.get("access-control-allow-origin", "")
    assert acao != "http://evil.example.com"

