"""
tests/test_classify.py
Uji: validasi gambar, determinisme mock, skema respons, fallback penjelasan.
"""
from __future__ import annotations

import hashlib
import io

import pytest
from PIL import Image


# ── Helper ────────────────────────────────────────────────────────────────────

def _post_classify(client, img_bytes, content_type="image/jpeg"):
    return client.post(
        "/api/classify",
        files={"image": ("test.jpg", io.BytesIO(img_bytes), content_type)},
    )


# ── Validasi gambar ───────────────────────────────────────────────────────────

def test_classify_rejects_non_image(client):
    resp = client.post(
        "/api/classify",
        files={"image": ("test.txt", io.BytesIO(b"not an image"), "text/plain")},
    )
    assert resp.status_code == 400
    err = resp.json()["error"]
    assert err["code"] == "INVALID_IMAGE"


def test_classify_rejects_too_large(client, large_jpeg_bytes):
    resp = _post_classify(client, large_jpeg_bytes)
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "IMAGE_TOO_LARGE"


def test_classify_accepts_jpeg(client, jpeg_bytes):
    resp = _post_classify(client, jpeg_bytes, "image/jpeg")
    assert resp.status_code == 200


def test_classify_accepts_png(client, png_bytes):
    resp = _post_classify(client, png_bytes, "image/png")
    assert resp.status_code == 200


def test_classify_rejects_corrupt_image(client):
    resp = _post_classify(client, b"\xff\xd8\xff" + b"\x00" * 50, "image/jpeg")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_IMAGE"


# ── Skema respons ─────────────────────────────────────────────────────────────

def test_classify_response_schema(client, jpeg_bytes):
    resp = _post_classify(client, jpeg_bytes)
    assert resp.status_code == 200
    data = resp.json()

    # Field wajib sesuai spec
    assert "mock" in data
    assert "image_hash" in data
    assert "detections" in data
    assert "classifier" in data
    assert "suggestion" in data
    assert "explanation" in data
    assert "models" in data

    # image_hash format
    assert data["image_hash"].startswith("0x")
    assert len(data["image_hash"]) == 66  # "0x" + 64 hex chars

    # detections
    assert isinstance(data["detections"], list)
    assert len(data["detections"]) >= 1
    det = data["detections"][0]
    assert "label" in det
    assert "confidence" in det
    assert "bbox" in det
    assert len(det["bbox"]) == 4

    # classifier
    clf = data["classifier"]
    assert "label" in clf
    assert "confidence" in clf
    assert "scores" in clf
    assert set(clf["scores"].keys()) == {"Organik", "Plastik", "Kertas"}

    # suggestion
    sug = data["suggestion"]
    assert "category" in sug
    assert "confidence" in sug
    assert "agreement" in sug
    assert isinstance(sug["agreement"], bool)
    assert sug["category"] in {"Organik", "Plastik", "Kertas"}

    # explanation
    exp = data["explanation"]
    assert exp["source"] in {"llm", "fallback"}
    assert "description" in exp
    assert "sorting_guide" in exp
    assert "impact" in exp

    # models
    mdl = data["models"]
    assert "detector" in mdl
    assert "classifier" in mdl

    # mock=True karena USE_MOCK_AI=true
    assert data["mock"] is True


# ── Determinisme mock ─────────────────────────────────────────────────────────

def test_classify_mock_deterministic(client, jpeg_bytes):
    """Gambar yang sama harus menghasilkan prediksi identik."""
    r1 = _post_classify(client, jpeg_bytes).json()
    r2 = _post_classify(client, jpeg_bytes).json()
    assert r1["suggestion"]["category"] == r2["suggestion"]["category"]
    assert r1["suggestion"]["confidence"] == r2["suggestion"]["confidence"]
    assert r1["detections"] == r2["detections"]
    assert r1["classifier"]["scores"] == r2["classifier"]["scores"]


def test_classify_different_images_may_differ(client, jpeg_bytes, png_bytes):
    """
    Dua gambar berbeda (konten berbeda) tidak harus selalu menghasilkan
    kategori yang sama — cukup membuktikan hash berbeda.
    """
    h1 = _post_classify(client, jpeg_bytes).json()["image_hash"]
    h2 = _post_classify(client, png_bytes).json()["image_hash"]
    assert h1 != h2


def test_classify_image_hash_matches_sha256(client, jpeg_bytes):
    """image_hash harus merupakan SHA-256 dari bytes gambar asli."""
    expected = "0x" + hashlib.sha256(jpeg_bytes).hexdigest()
    data = _post_classify(client, jpeg_bytes).json()
    assert data["image_hash"] == expected


# ── Fallback penjelasan ───────────────────────────────────────────────────────

def test_explanation_uses_fallback_without_api_key(client, jpeg_bytes):
    """Tanpa GEMINI_API_KEY, source harus 'fallback'."""
    data = _post_classify(client, jpeg_bytes).json()
    # Env GEMINI_API_KEY kosong di conftest
    assert data["explanation"]["source"] == "fallback"
    assert len(data["explanation"]["description"]) > 0
    assert len(data["explanation"]["sorting_guide"]) > 0
    assert len(data["explanation"]["impact"]) > 0


# ── Label valid ───────────────────────────────────────────────────────────────

def test_classify_labels_valid(client, jpeg_bytes):
    data = _post_classify(client, jpeg_bytes).json()
    valid = {"Organik", "Plastik", "Kertas"}
    assert data["classifier"]["label"] in valid
    for det in data["detections"]:
        assert det["label"] in valid

