"""
routers/ipfs.py — POST /api/ipfs/upload
"""
from __future__ import annotations

import json
import logging

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse

from services.pinata import IPFSError, upload_to_ipfs

logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg"}
MAX_SIZE_BYTES = 5 * 1024 * 1024


def _error(code: str, message: str, status: int = 400):
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
    )


@router.post("/api/ipfs/upload")
async def ipfs_upload(
    image: UploadFile = File(...),
    metadata: str = Form(...),
):
    # ── Validasi gambar ───────────────────────────────────────────────────────
    ct = (image.content_type or "").lower()
    if ct not in ALLOWED_CONTENT_TYPES:
        return _error("INVALID_IMAGE", "Hanya file JPEG atau PNG yang diizinkan.")

    raw = await image.read()
    if len(raw) > MAX_SIZE_BYTES:
        return _error("IMAGE_TOO_LARGE", "Ukuran gambar melebihi batas 5 MB.", 413)

    # ── Parse metadata ────────────────────────────────────────────────────────
    try:
        metadata_dict = json.loads(metadata)
    except json.JSONDecodeError:
        return _error("INVALID_IMAGE", "Field 'metadata' bukan JSON yang valid.")

    # ── Upload ────────────────────────────────────────────────────────────────
    try:
        result = await upload_to_ipfs(
            raw,
            image.filename or "image.jpg",
            metadata_dict,
        )
    except IPFSError as exc:
        return _error("IPFS_FAILED", str(exc), 502)
    except Exception as exc:  # noqa: BLE001
        logger.exception("IPFS upload gagal tidak terduga: %s", exc)
        return _error("INTERNAL", "Terjadi kesalahan internal.", 500)

    return result

