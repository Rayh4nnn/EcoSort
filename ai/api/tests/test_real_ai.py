"""
tests/test_real_ai.py
Uji aturan keputusan (murni), penanganan model hilang (503),
skema respons dengan detector & classifier di-mock, dan uji model nyata (skip jika berkas tidak ada).
"""
from __future__ import annotations

import io
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from PIL import Image

from config import get_settings
from services.decision import ModelNotLoadedError, decide_suggestion
from services.explainer import get_explanation

_MODELS_DIR = Path(__file__).resolve().parent.parent.parent / "models"
_YOLO_PATH = _MODELS_DIR / "yolo_waste.pt"
_CNN_PATH = _MODELS_DIR / "cnn_waste.pt"
_REAL_MODELS_EXIST = _YOLO_PATH.exists() and _CNN_PATH.exists()


def _make_jpeg(size=(200, 200)) -> bytes:
    img = Image.new("RGB", size, color=(120, 180, 90))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


# ── 1. Aturan keputusan (murni, tanpa model — "CNN dulu") ─────────────────────

def test_decision_cnn_above_threshold_wins_over_yolo_disagreement():
    dets = [{"label": "Kertas", "confidence": 0.55, "bbox": [10, 10, 100, 100]}]
    clf = {"label": "Organik", "confidence": 0.97, "scores": {"Organik": 0.97, "Plastik": 0.0, "Kertas": 0.03}}
    sug = decide_suggestion(dets, clf, yolo_threshold=0.5, cnn_threshold=0.8)
    assert sug == {"category": "Organik", "confidence": 0.97, "agreement": False}


def test_decision_cnn_above_threshold_agrees_with_yolo():
    dets = [{"label": "Plastik", "confidence": 0.72, "bbox": [10, 10, 100, 100]}]
    clf = {"label": "Plastik", "confidence": 0.85, "scores": {"Organik": 0.1, "Plastik": 0.85, "Kertas": 0.05}}
    sug = decide_suggestion(dets, clf, yolo_threshold=0.5, cnn_threshold=0.8)
    assert sug == {"category": "Plastik", "confidence": 0.85, "agreement": True}


def test_decision_cnn_below_threshold_falls_back_to_yolo():
    dets = [{"label": "Plastik", "confidence": 0.72, "bbox": [10, 10, 100, 100]}]
    clf = {"label": "Organik", "confidence": 0.65, "scores": {"Organik": 0.65, "Plastik": 0.25, "Kertas": 0.10}}
    sug = decide_suggestion(dets, clf, yolo_threshold=0.5, cnn_threshold=0.8)
    assert sug == {"category": "Plastik", "confidence": 0.72, "agreement": False}


def test_decision_no_yolo_detections_cnn_above_threshold():
    clf = {"label": "Organik", "confidence": 0.88, "scores": {"Organik": 0.88, "Plastik": 0.07, "Kertas": 0.05}}
    sug = decide_suggestion([], clf, yolo_threshold=0.5, cnn_threshold=0.8)
    assert sug == {"category": "Organik", "confidence": 0.88, "agreement": None}


def test_decision_unknown_when_both_below_threshold():
    dets = [{"label": "Organik", "confidence": 0.45, "bbox": [10, 10, 50, 50]}]
    clf = {"label": "Plastik", "confidence": 0.70, "scores": {"Organik": 0.2, "Plastik": 0.70, "Kertas": 0.1}}
    sug = decide_suggestion(dets, clf, yolo_threshold=0.5, cnn_threshold=0.8)
    assert sug == {"category": "Tidak dikenali", "confidence": 0.70, "agreement": False}


def test_decision_unknown_no_yolo_and_low_cnn():
    clf = {"label": "Kertas", "confidence": 0.61, "scores": {"Organik": 0.2, "Plastik": 0.19, "Kertas": 0.61}}
    sug = decide_suggestion([], clf, yolo_threshold=0.5, cnn_threshold=0.8)
    assert sug == {"category": "Tidak dikenali", "confidence": 0.61, "agreement": None}


# ── 2. Penanganan model hilang (503 & health) ─────────────────────────────────

def test_missing_model_returns_503_and_health_false(client, monkeypatch, jpeg_bytes):
    monkeypatch.setenv("USE_MOCK_AI", "false")
    monkeypatch.setenv("YOLO_MODEL_PATH", "/path/tidak_ada/yolo.pt")
    monkeypatch.setenv("CNN_MODEL_PATH", "/path/tidak_ada/cnn.pt")
    get_settings.cache_clear()

    from services import classifier, detector

    detector.reset_detector()
    classifier.reset_classifier()

    try:
        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        hdata = health_resp.json()
        assert hdata["mock_mode"] is False
        assert hdata["model_loaded"] is False

        cls_resp = client.post(
            "/api/classify",
            files={"image": ("test.jpg", io.BytesIO(jpeg_bytes), "image/jpeg")},
        )
        assert cls_resp.status_code == 503
        assert cls_resp.json()["error"]["code"] == "MODEL_NOT_LOADED"
    finally:
        detector.reset_detector()
        classifier.reset_classifier()
        get_settings.cache_clear()


# ── 3. Skema respons dengan detector & classifier di-mock ─────────────────────

def test_classify_real_mode_with_mocked_models_and_bbox_scaling(client, monkeypatch):
    monkeypatch.setenv("USE_MOCK_AI", "false")
    monkeypatch.setenv("YOLO_MODEL_PATH", "../models/yolo_waste.pt")
    get_settings.cache_clear()

    # Gambar besar 2560x1280 -> diperkecil jadi 1280x640 (scale 2.0)
    large_img_bytes = _make_jpeg((2560, 1280))

    mock_dets = [{"label": "Plastik", "confidence": 0.91, "bbox": [100.0, 50.0, 300.0, 250.0]}]
    mock_clf = {
        "label": "Plastik",
        "confidence": 0.88,
        "scores": {"Organik": 0.03, "Plastik": 0.88, "Kertas": 0.09},
    }

    try:
        with (
            patch("services.detector.detect", return_value=mock_dets) as m_det,
            patch("services.classifier.classify_image", return_value=mock_clf),
        ):
            resp = client.post(
                "/api/classify",
                files={"image": ("big.jpg", io.BytesIO(large_img_bytes), "image/jpeg")},
            )

        assert resp.status_code == 200
        data = resp.json()
        assert data["mock"] is False
        assert data["models"]["detector"] == "yolo_waste.pt"
        assert data["models"]["classifier"] == "mobilenetv2"
        assert data["suggestion"] == {"category": "Plastik", "confidence": 0.88, "agreement": True}
        # Pastikan gambar inferensi diperkecil maksimal sisi 1280
        inf_img_arg = m_det.call_args[0][0]
        assert max(inf_img_arg.size) == 1280
        # Pastikan bbox dikembalikan dalam piksel asli (2x lipat)
        assert data["detections"][0]["bbox"] == [200.0, 100.0, 600.0, 500.0]
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_explainer_never_calls_llm_for_unknown(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "dummy-key-should-not-be-used")
    get_settings.cache_clear()
    try:
        with patch("services.explainer.httpx.AsyncClient") as mock_client:
            exp = await get_explanation("Tidak dikenali")
            mock_client.assert_not_called()
            assert exp["source"] == "fallback"
            assert "kurator" in exp["sorting_guide"].lower()
    finally:
        get_settings.cache_clear()


# ── 4. Uji model nyata (skip bila berkas model tidak ada) ─────────────────────

@pytest.mark.skipif(not _REAL_MODELS_EXIST, reason="Berkas model nyata di ai/models/ tidak ditemukan")
def test_real_models_load_and_infer(monkeypatch):
    monkeypatch.setenv("USE_MOCK_AI", "false")
    monkeypatch.setenv("YOLO_MODEL_PATH", str(_YOLO_PATH))
    monkeypatch.setenv("CNN_MODEL_PATH", str(_CNN_PATH))
    get_settings.cache_clear()

    from services import classifier, detector

    detector.reset_detector()
    classifier.reset_classifier()

    try:
        img = Image.new("RGB", (640, 480), color=(150, 120, 90))
        dets = detector.detect(img)
        clf = classifier.classify_image(img)

        assert isinstance(dets, list)
        assert len(dets) <= 10
        assert clf["label"] in {"Organik", "Plastik", "Kertas"}
        assert set(clf["scores"].keys()) == {"Organik", "Plastik", "Kertas"}
        assert abs(sum(clf["scores"].values()) - 1.0) < 0.02
    finally:
        detector.reset_detector()
        classifier.reset_classifier()
        get_settings.cache_clear()
