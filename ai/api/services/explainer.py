"""
services/explainer.py
Hasilkan penjelasan via Gemini LLM.
Fallback ke template statis jika key kosong, timeout, atau error.
"""
from __future__ import annotations

import asyncio
import json
import logging

import httpx

from config import get_settings

logger = logging.getLogger(__name__)

# ── Template statis per kategori ──────────────────────────────────────────────
_FALLBACK: dict[str, dict[str, str]] = {
    "Organik": {
        "description": (
            "Sampah organik berasal dari sisa makanan, daun, dan bahan alami lain "
            "yang dapat terurai secara biologis."
        ),
        "sorting_guide": (
            "Masukkan ke tempat sampah hijau atau komposter. Hindari mencampur "
            "dengan plastik atau bahan non-organik."
        ),
        "impact": (
            "Sampah organik yang dikelola dengan baik menghasilkan kompos "
            "yang menyuburkan tanah dan mengurangi emisi gas rumah kaca."
        ),
    },
    "Plastik": {
        "description": (
            "Sampah plastik mencakup botol, kantong, sedotan, dan kemasan plastik "
            "lain yang sulit terurai di alam."
        ),
        "sorting_guide": (
            "Bersihkan sisa makanan/minuman, lalu masukkan ke tempat sampah kuning. "
            "Cek simbol daur ulang di bawah kemasan."
        ),
        "impact": (
            "Plastik yang didaur ulang mengurangi polusi laut dan menghemat "
            "energi dibanding memproduksi plastik baru."
        ),
    },
    "Kertas": {
        "description": (
            "Sampah kertas meliputi koran, kardus, buku, dan kemasan kertas "
            "yang dapat didaur ulang menjadi produk baru."
        ),
        "sorting_guide": (
            "Pastikan kertas kering dan tidak berminyak, lalu masukkan ke tempat "
            "sampah biru. Lipat kardus agar hemat ruang."
        ),
        "impact": (
            "Mendaur ulang kertas menghemat pohon, air, dan energi listrik "
            "secara signifikan."
        ),
    },
    "Tidak dikenali": {
        "description": (
            "Jenis sampah pada gambar ini tidak dapat dipastikan secara otomatis "
            "oleh sistem karena tingkat keyakinan model belum mencukupi."
        ),
        "sorting_guide": (
            "Kurator perlu memeriksa foto dan menentukan kategori sampah "
            "(Organik, Plastik, atau Kertas) serta panduan pemilahannya secara manual."
        ),
        "impact": (
            "Verifikasi manual oleh kurator memastikan kartu edukasi yang diterbitkan "
            "tetap akurat dan membantu pemilahan sampah yang tepat."
        ),
    },
}


def _fallback(category: str) -> dict:
    tmpl = _FALLBACK.get(category, _FALLBACK["Tidak dikenali"])
    return {"source": "fallback", **tmpl}


async def get_explanation(category: str) -> dict:
    """
    Panggil Gemini API untuk mendapat penjelasan JSON.
    Timeout 8 detik. Jika gagal/key kosong → fallback statis.
    Untuk kategori "Tidak dikenali", selalu gunakan template umum tanpa memanggil LLM.
    """
    if category == "Tidak dikenali":
        return _fallback(category)

    settings = get_settings()
    if not settings.gemini_api_key:
        return _fallback(category)

    prompt = (
        f"Kamu adalah asisten edukasi lingkungan untuk pelajar Indonesia. "
        f"Berikan penjelasan singkat tentang sampah kategori '{category}' dalam Bahasa Indonesia, "
        f"maksimal 120 kata total. Balas HANYA dengan JSON valid (tanpa markdown fence) dengan field: "
        f'"description" (apa itu), "sorting_guide" (cara memilah), "impact" (dampak daur ulang).'
    )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.llm_model}:generateContent?key={settings.gemini_api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 300},
    }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            text = (
                data["candidates"][0]["content"]["parts"][0]["text"]
                .strip()
                .lstrip("```json")
                .lstrip("```")
                .rstrip("```")
                .strip()
            )
            parsed = json.loads(text)
            return {
                "source": "llm",
                "description": parsed.get("description", ""),
                "sorting_guide": parsed.get("sorting_guide", ""),
                "impact": parsed.get("impact", ""),
            }
    except Exception as exc:  # noqa: BLE001
        logger.warning("Gemini explanation failed (%s), using fallback.", exc)
        return _fallback(category)

