"""
services/explainer.py
Hasilkan penjelasan via Gemini LLM.
Fallback ke template statis jika key kosong, timeout, atau error.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os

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
    Timeout diatur lewat GEMINI_TIMEOUT (bawaan 25 detik).
    Jika status 429/503, coba ulang 1 kali setelah jeda 1,5 detik.
    Jika gagal/key kosong → fallback statis.
    Untuk kategori "Tidak dikenali", selalu gunakan template umum tanpa memanggil LLM.
    """
    if category == "Tidak dikenali":
        return _fallback(category)

    settings = get_settings()
    if not settings.gemini_api_key:
        return _fallback(category)

    timeout = float(
        getattr(settings, "gemini_timeout", os.getenv("GEMINI_TIMEOUT", "25"))
    )

    prompt = (
        f"Kamu adalah asisten edukasi lingkungan untuk pelajar Indonesia. "
        f"Berikan penjelasan singkat tentang sampah kategori '{category}' dalam Bahasa Indonesia, "
        f"maksimal 120 kata total. Balas HANYA dengan JSON valid dengan field: "
        f'"description" (apa itu), "sorting_guide" (cara memilah), "impact" (dampak daur ulang).'
    )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.llm_model}:generateContent"
    )
    headers = {
        "x-goog-api-key": settings.gemini_api_key,
        "Content-Type": "application/json",
    }
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.3,
            "maxOutputTokens": 450,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            for attempt in range(2):
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code in (429, 503) and attempt == 0:
                    logger.warning(
                        "Gemini HTTP %s, mencoba ulang sekali setelah 1.5 detik.",
                        resp.status_code,
                    )
                    await asyncio.sleep(1.5)
                    continue
                resp.raise_for_status()
                break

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
                "description": str(parsed.get("description", "")),
                "sorting_guide": str(parsed.get("sorting_guide", "")),
                "impact": str(parsed.get("impact", "")),
            }
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code if exc.response is not None else "?"
        body_snippet = (
            (exc.response.text or "")[:300] if exc.response is not None else ""
        )
        logger.warning(
            "Gemini gagal: %s: HTTP %s - %s",
            type(exc).__name__,
            status_code,
            body_snippet,
        )
        return _fallback(category)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Gemini gagal: %s: %s", type(exc).__name__, exc)
        return _fallback(category)
