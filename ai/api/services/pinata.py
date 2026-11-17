"""
services/pinata.py
Upload gambar dan metadata ke Pinata IPFS.
"""
from __future__ import annotations

import json
import logging

import httpx

from config import get_settings

logger = logging.getLogger(__name__)

PINATA_PIN_FILE_URL = "https://api.pinata.cloud/pinning/pinFileToIPFS"
PINATA_PIN_JSON_URL = "https://api.pinata.cloud/pinning/pinJSONToIPFS"


async def upload_to_ipfs(
    image_bytes: bytes,
    image_filename: str,
    metadata_dict: dict,
) -> dict:
    """
    1. Upload gambar → imageCid
    2. Isi field "image" di metadata menjadi "ipfs://<imageCid>"
    3. Upload metadata JSON → metadataCid
    Kembalikan {"imageCid": ..., "metadataCid": ...}
    """
    settings = get_settings()

    # ── Mock IPFS ─────────────────────────────────────────────────────────────
    if settings.use_mock_ipfs:
        import hashlib

        fake_cid_image = "Qm" + hashlib.sha256(image_bytes).hexdigest()[:44]
        meta_bytes = json.dumps(metadata_dict).encode()
        fake_cid_meta = "Qm" + hashlib.sha256(meta_bytes).hexdigest()[:44]
        return {"imageCid": fake_cid_image, "metadataCid": fake_cid_meta, "mock": True}

    # ── Real Pinata ───────────────────────────────────────────────────────────
    if not settings.pinata_jwt:
        raise IPFSError("PINATA_JWT tidak diatur. Set USE_MOCK_IPFS=true untuk pengujian.")

    headers = {"Authorization": f"Bearer {settings.pinata_jwt}"}

    async with httpx.AsyncClient(timeout=30.0) as client:
        # 1. Upload gambar
        try:
            img_resp = await client.post(
                PINATA_PIN_FILE_URL,
                headers=headers,
                files={"file": (image_filename, image_bytes)},
            )
            img_resp.raise_for_status()
            image_cid = img_resp.json()["IpfsHash"]
        except Exception as exc:
            raise IPFSError(f"Gagal upload gambar ke Pinata: {exc}") from exc

        # 2. Isi field image di metadata
        metadata_dict = dict(metadata_dict)
        metadata_dict["image"] = f"ipfs://{image_cid}"

        # 3. Upload metadata
        try:
            meta_resp = await client.post(
                PINATA_PIN_JSON_URL,
                headers={**headers, "Content-Type": "application/json"},
                content=json.dumps({"pinataContent": metadata_dict}),
            )
            meta_resp.raise_for_status()
            meta_cid = meta_resp.json()["IpfsHash"]
        except Exception as exc:
            raise IPFSError(f"Gagal upload metadata ke Pinata: {exc}") from exc

    return {"imageCid": image_cid, "metadataCid": meta_cid}


class IPFSError(Exception):
    """Dilempar saat upload IPFS gagal."""

