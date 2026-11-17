"""
tests/test_ipfs.py
Uji: mock IPFS, error IPFS_FAILED saat JWT kosong dan mock dimatikan,
     skema respons imageCid/metadataCid.
"""
from __future__ import annotations

import io
import json
import os


SAMPLE_METADATA = json.dumps({
    "name": "EcoSort - Plastik",
    "description": "Kartu edukasi",
    "image": "",
    "attributes": [{"trait_type": "Waste Category", "value": "Plastik"}],
})


def _post_upload(client, img_bytes, metadata=SAMPLE_METADATA, content_type="image/jpeg"):
    return client.post(
        "/api/ipfs/upload",
        files={"image": ("test.jpg", io.BytesIO(img_bytes), content_type)},
        data={"metadata": metadata},
    )


# ── Mock IPFS (default di test) ───────────────────────────────────────────────

def test_ipfs_mock_returns_cids(client, jpeg_bytes):
    resp = _post_upload(client, jpeg_bytes)
    assert resp.status_code == 200
    data = resp.json()
    assert "imageCid" in data
    assert "metadataCid" in data
    assert data["mock"] is True
    assert data["imageCid"].startswith("Qm")
    assert data["metadataCid"].startswith("Qm")


def test_ipfs_mock_deterministic(client, jpeg_bytes):
    r1 = _post_upload(client, jpeg_bytes).json()
    r2 = _post_upload(client, jpeg_bytes).json()
    assert r1["imageCid"] == r2["imageCid"]
    assert r1["metadataCid"] == r2["metadataCid"]


def test_ipfs_rejects_non_image(client, jpeg_bytes):
    resp = client.post(
        "/api/ipfs/upload",
        files={"image": ("test.txt", io.BytesIO(b"not an image"), "text/plain")},
        data={"metadata": SAMPLE_METADATA},
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_IMAGE"


def test_ipfs_rejects_too_large(client, large_jpeg_bytes):
    resp = _post_upload(client, large_jpeg_bytes)
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "IMAGE_TOO_LARGE"


def test_ipfs_rejects_invalid_metadata_json(client, jpeg_bytes):
    resp = _post_upload(client, jpeg_bytes, metadata="not json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_IMAGE"


def test_ipfs_failed_without_jwt_and_no_mock(client, jpeg_bytes, monkeypatch):
    """
    Saat USE_MOCK_IPFS=false dan PINATA_JWT kosong, harus mengembalikan
    error IPFS_FAILED.
    """
    import config as cfg  # noqa: PLC0415

    # Reset lru_cache agar Settings dibaca ulang
    cfg.get_settings.cache_clear()

    monkeypatch.setenv("USE_MOCK_IPFS", "false")
    monkeypatch.setenv("PINATA_JWT", "")

    # Buat instance Settings baru
    cfg.get_settings.cache_clear()

    # Panggil endpoint; pinata.py harus raise IPFSError
    resp = _post_upload(client, jpeg_bytes)

    # Kembalikan ke default setelah test
    cfg.get_settings.cache_clear()
    monkeypatch.setenv("USE_MOCK_IPFS", "true")

    assert resp.status_code == 502
    assert resp.json()["error"]["code"] == "IPFS_FAILED"

