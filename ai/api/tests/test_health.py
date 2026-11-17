"""
tests/test_health.py
"""
from __future__ import annotations


def test_health_ok(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert isinstance(data["model_loaded"], bool)
    assert isinstance(data["mock_mode"], bool)


def test_health_mock_mode_true(client):
    """Karena USE_MOCK_AI=true di test env, mock_mode harus True."""
    resp = client.get("/health")
    assert resp.json()["mock_mode"] is True
    assert resp.json()["model_loaded"] is False

