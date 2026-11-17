"""
services/mock_ai.py
Prediksi palsu deterministik berdasarkan SHA-256 gambar.
Tidak meng-import torch / ultralytics.
"""
from __future__ import annotations

import hashlib
import struct
from typing import Tuple

LABELS = ["Organik", "Plastik", "Kertas"]
DETECTOR_NAME = "yolov8n-mock"
CLASSIFIER_NAME = "mobilenetv2-mock"


def _seed_from_hash(image_bytes: bytes) -> int:
    """Ambil 8 byte pertama dari SHA-256 sebagai seed integer."""
    digest = hashlib.sha256(image_bytes).digest()
    return struct.unpack(">Q", digest[:8])[0]


def _pseudo_random(seed: int, index: int, modulus: int) -> int:
    """LCG sederhana untuk menghasilkan angka semu dari seed."""
    a, c = 6364136223846793005, 1442695040888963407
    val = (a * (seed + index) + c) & 0xFFFFFFFFFFFFFFFF
    return val % modulus


def _pseudo_float(seed: int, index: int, lo: float = 0.0, hi: float = 1.0) -> float:
    """Float semu dalam rentang [lo, hi)."""
    val = _pseudo_random(seed, index, 10_000)
    return lo + (hi - lo) * val / 10_000


def classify_mock(
    image_bytes: bytes,
    img_width: int = 640,
    img_height: int = 480,
) -> dict:
    """
    Kembalikan hasil klasifikasi mock sesuai skema spec bagian 6.
    Deterministik: gambar sama → hasil sama.
    """
    seed = _seed_from_hash(image_bytes)

    # ── Label utama ───────────────────────────────────────────────────────────
    yolo_label_idx = _pseudo_random(seed, 0, 3)
    yolo_label = LABELS[yolo_label_idx]
    yolo_conf = round(_pseudo_float(seed, 1, 0.55, 0.97), 4)

    cnn_label_idx = _pseudo_random(seed, 2, 3)
    cnn_label = LABELS[cnn_label_idx]
    cnn_conf = round(_pseudo_float(seed, 3, 0.52, 0.95), 4)

    # ── Scores CNN ────────────────────────────────────────────────────────────
    # Bagi sisa confidence antara 2 kelas lain secara deterministik
    rem = round(1.0 - cnn_conf, 4)
    split = round(_pseudo_float(seed, 4, 0.1, 0.9) * rem, 4)
    other_indices = [i for i in range(3) if i != cnn_label_idx]
    scores: dict[str, float] = {}
    scores[cnn_label] = cnn_conf
    scores[LABELS[other_indices[0]]] = round(split, 4)
    scores[LABELS[other_indices[1]]] = round(rem - split, 4)

    # ── Bounding box(es) ──────────────────────────────────────────────────────
    # 1 atau 2 bbox, ukuran masuk akal terhadap gambar
    n_bbox = 1 + _pseudo_random(seed, 5, 2)  # 1 atau 2
    detections = []
    for i in range(n_bbox):
        margin_x = int(_pseudo_float(seed, 10 + i * 4, 0.05, 0.25) * img_width)
        margin_y = int(_pseudo_float(seed, 11 + i * 4, 0.05, 0.25) * img_height)
        x1 = margin_x + i * int(img_width * 0.1)
        y1 = margin_y
        x2 = x1 + int(_pseudo_float(seed, 12 + i * 4, 0.3, 0.6) * img_width)
        y2 = y1 + int(_pseudo_float(seed, 13 + i * 4, 0.3, 0.6) * img_height)
        # clamp
        x2 = min(x2, img_width)
        y2 = min(y2, img_height)
        bbox_conf = round(_pseudo_float(seed, 14 + i * 4, 0.55, 0.97), 4)
        detections.append(
            {
                "label": yolo_label,
                "confidence": bbox_conf if i == 0 else round(bbox_conf * 0.9, 4),
                "bbox": [float(x1), float(y1), float(x2), float(y2)],
            }
        )

    # ── Suggestion (keputusan akhir sesuai spec bagian 5) ─────────────────────
    agreement = yolo_label_idx == cnn_label_idx
    suggestion_category = yolo_label
    suggestion_confidence = yolo_conf

    return {
        "yolo_label": yolo_label,
        "yolo_conf": yolo_conf,
        "cnn_label": cnn_label,
        "cnn_conf": cnn_conf,
        "scores": scores,
        "detections": detections,
        "suggestion_category": suggestion_category,
        "suggestion_confidence": suggestion_confidence,
        "agreement": agreement,
    }

