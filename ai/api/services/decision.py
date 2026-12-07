"""
services/decision.py — Aturan keputusan akhir (murni, tanpa dependensi model) & error model.
"""
from __future__ import annotations

from typing import Dict, List, Optional


class ModelNotLoadedError(RuntimeError):
    """Dilempar ketika berkas model tidak ditemukan atau gagal dimuat."""


def decide_suggestion(
    detections: List[Dict],
    classifier_result: Dict,
    yolo_threshold: float = 0.5,
    cnn_threshold: float = 0.8,
) -> Dict:
    """
    Aturan suggestion ("CNN dulu"):
    - Confidence CNN >= cnn_threshold -> pakai kelas CNN.
    - Jika tidak, confidence YOLO teratas >= yolo_threshold -> pakai kelas YOLO.
    - Selain itu -> category "Tidak dikenali" (confidence = nilai tertinggi yang ada).
    - agreement = (kelas YOLO teratas == kelas CNN) bila YOLO punya deteksi, selain itu None.
    """
    top_det: Optional[Dict] = None
    if detections:
        top_det = max(detections, key=lambda d: float(d.get("confidence", 0.0)))

    cnn_label = str(classifier_result.get("label", ""))
    cnn_conf = float(classifier_result.get("confidence", 0.0))

    if top_det is not None:
        yolo_label = str(top_det.get("label", ""))
        yolo_conf = float(top_det.get("confidence", 0.0))
        agreement: Optional[bool] = yolo_label == cnn_label
    else:
        yolo_label = ""
        yolo_conf = 0.0
        agreement = None

    if cnn_conf >= cnn_threshold:
        category = cnn_label
        confidence = cnn_conf
    elif top_det is not None and yolo_conf >= yolo_threshold:
        category = yolo_label
        confidence = yolo_conf
    else:
        category = "Tidak dikenali"
        confidence = max(yolo_conf, cnn_conf)

    return {
        "category": category,
        "confidence": round(confidence, 4),
        "agreement": agreement,
    }
