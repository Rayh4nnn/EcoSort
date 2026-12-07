"""
tests/test_explainer.py
Uji layanan explainer Gemini dengan httpx dimock:
sukses, timeout, HTTP 429, dan JSON rusak.
"""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from config import get_settings
from services.explainer import get_explanation


def _make_gemini_response(status_code: int, json_body=None, text_body: str = ""):
    req = httpx.Request("POST", "https://generativelanguage.googleapis.com/v1beta/models/test:generateContent")
    if json_body is not None:
        return httpx.Response(status_code=status_code, json=json_body, request=req)
    return httpx.Response(status_code=status_code, text=text_body, request=req)


@pytest.mark.asyncio
async def test_explainer_gemini_success(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    monkeypatch.setenv("LLM_MODEL", "gemini-flash-lite-latest")
    monkeypatch.setenv("GEMINI_TIMEOUT", "25")
    get_settings.cache_clear()

    valid_payload = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {
                            "text": json.dumps(
                                {
                                    "description": "Sampah organik adalah sisa makhluk hidup.",
                                    "sorting_guide": "Buang ke tempat sampah hijau.",
                                    "impact": "Dapat dijadikan kompos.",
                                }
                            )
                        }
                    ]
                }
            }
        ]
    }
    mock_post = AsyncMock(return_value=_make_gemini_response(200, json_body=valid_payload))

    mock_client_instance = MagicMock()
    mock_client_instance.post = mock_post
    mock_client_cm = MagicMock()
    mock_client_cm.__aenter__ = AsyncMock(return_value=mock_client_instance)
    mock_client_cm.__aexit__ = AsyncMock(return_value=False)

    try:
        with patch("services.explainer.httpx.AsyncClient", return_value=mock_client_cm) as cls_mock:
            res = await get_explanation("Organik")

        assert res["source"] == "llm"
        assert "organik" in res["description"].lower()
        assert res["sorting_guide"] == "Buang ke tempat sampah hijau."
        assert res["impact"] == "Dapat dijadikan kompos."

        # Pastikan timeout dan header x-goog-api-key dipakai (bukan query param)
        assert cls_mock.call_args.kwargs["timeout"] == 25.0
        call_args = mock_post.call_args
        assert "key=" not in call_args.args[0]
        assert call_args.kwargs["headers"]["x-goog-api-key"] == "test-secret-key"
        gen_cfg = call_args.kwargs["json"]["generationConfig"]
        assert gen_cfg["responseMimeType"] == "application/json"
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_explainer_gemini_timeout_falls_back(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    monkeypatch.setenv("LLM_MODEL", "gemini-flash-lite-latest")
    get_settings.cache_clear()

    mock_post = AsyncMock(side_effect=httpx.ReadTimeout("timed out"))
    mock_client_instance = MagicMock()
    mock_client_instance.post = mock_post
    mock_client_cm = MagicMock()
    mock_client_cm.__aenter__ = AsyncMock(return_value=mock_client_instance)
    mock_client_cm.__aexit__ = AsyncMock(return_value=False)

    try:
        with patch("services.explainer.httpx.AsyncClient", return_value=mock_client_cm):
            res = await get_explanation("Plastik")

        assert res["source"] == "fallback"
        assert len(res["description"]) > 0
        assert len(res["sorting_guide"]) > 0
        assert len(res["impact"]) > 0
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_explainer_gemini_429_retries_then_falls_back(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    monkeypatch.setenv("LLM_MODEL", "gemini-flash-lite-latest")
    get_settings.cache_clear()

    resp_429 = _make_gemini_response(429, text_body='{"error": "rate limit exceeded"}')
    mock_post = AsyncMock(side_effect=[resp_429, resp_429])

    mock_client_instance = MagicMock()
    mock_client_instance.post = mock_post
    mock_client_cm = MagicMock()
    mock_client_cm.__aenter__ = AsyncMock(return_value=mock_client_instance)
    mock_client_cm.__aexit__ = AsyncMock(return_value=False)

    try:
        with (
            patch("services.explainer.httpx.AsyncClient", return_value=mock_client_cm),
            patch("services.explainer.asyncio.sleep", new_callable=AsyncMock) as sleep_mock,
        ):
            res = await get_explanation("Kertas")

        assert mock_post.await_count == 2
        sleep_mock.assert_awaited_once_with(1.5)
        assert res["source"] == "fallback"
        assert len(res["description"]) > 0
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_explainer_gemini_corrupt_json_falls_back(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-secret-key")
    monkeypatch.setenv("LLM_MODEL", "gemini-flash-lite-latest")
    get_settings.cache_clear()

    bad_payload = {
        "candidates": [
            {
                "content": {
                    "parts": [{"text": "{ini bukan json valid"}]
                }
            }
        ]
    }
    mock_post = AsyncMock(return_value=_make_gemini_response(200, json_body=bad_payload))

    mock_client_instance = MagicMock()
    mock_client_instance.post = mock_post
    mock_client_cm = MagicMock()
    mock_client_cm.__aenter__ = AsyncMock(return_value=mock_client_instance)
    mock_client_cm.__aexit__ = AsyncMock(return_value=False)

    try:
        with patch("services.explainer.httpx.AsyncClient", return_value=mock_client_cm):
            res = await get_explanation("Organik")

        assert res["source"] == "fallback"
        assert len(res["description"]) > 0
    finally:
        get_settings.cache_clear()
