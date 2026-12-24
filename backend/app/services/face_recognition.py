"""Face detection and recognition with OpenCV's built-in DNN models.

- Detection: YuNet (face_detection_yunet_2023mar.onnx, ~230 KB)
- Recognition: SFace (face_recognition_sface_2021dec.onnx, ~39 MB, 128-d embeddings)

Both run on CPU through cv2 alone, so no TensorFlow is needed and the backend
fits in a 512 MB free hosting instance. Model files live in app/ml_models/.
See docs/HOW_IT_WORKS.md for the full pipeline.
"""

import logging
import os
import threading
from pathlib import Path

import cv2
import numpy as np

logger = logging.getLogger(__name__)

MODELS_DIR = Path(__file__).resolve().parents[1] / "ml_models"
DETECTOR_MODEL = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
RECOGNIZER_MODEL = MODELS_DIR / "face_recognition_sface_2021dec.onnx"

# YuNet keeps detections scoring above this value.
DETECTION_SCORE_THRESHOLD = float(os.getenv("FACE_DETECTION_THRESHOLD") or "0.7")
# Faces smaller than this many pixels (width or height) are too blurry to recognise reliably.
MIN_FACE_SIZE = int(os.getenv("FACE_MIN_SIZE") or "24")
# Large photos are scaled down to this longest side before detection to keep CPU time low.
MAX_DETECTION_SIDE = int(os.getenv("FACE_MAX_DETECTION_SIDE") or "1600")


def head_turn(row) -> float:
    """How far the nose sits from the middle of the eyes, in eye distances.

    About 0 when the person looks straight at the camera; the sign tells the two sides apart.
    """
    eye_a, eye_b, nose = np.array(row[4:6]), np.array(row[6:8]), np.array(row[8:10])
    eye_distance = float(np.linalg.norm(eye_b - eye_a))
    return float((nose[0] - (eye_a[0] + eye_b[0]) / 2) / eye_distance) if eye_distance else 0.0


class FaceRecognitionService:
    def __init__(self):
        self._detector = None
        self._recognizer = None
        # cv2 DNN networks are not thread-safe; FastAPI may call us from a thread pool.
        self._lock = threading.Lock()

    def _load(self):
        if self._detector is None:
            self._detector = cv2.FaceDetectorYN.create(
                str(DETECTOR_MODEL), "", (320, 320), DETECTION_SCORE_THRESHOLD, 0.3, 5000
            )
            self._recognizer = cv2.FaceRecognizerSF.create(str(RECOGNIZER_MODEL), "")
            logger.info("FaceRecognitionService: loaded YuNet + SFace models")

    def preprocess_image(self, image_np):
        """Detect every face in a BGR image.

        Returns a list of {"face_img": aligned 112x112 crop, "box": (x, y, w, h), "score": float, "turn": float}.
        """
        if image_np is None or image_np.size == 0:
            return []

        with self._lock:
            self._load()

            height, width = image_np.shape[:2]
            scale = min(1.0, MAX_DETECTION_SIDE / max(height, width))
            detect_img = image_np
            if scale < 1.0:
                detect_img = cv2.resize(image_np, (round(width * scale), round(height * scale)))

            self._detector.setInputSize((detect_img.shape[1], detect_img.shape[0]))
            _, detections = self._detector.detect(detect_img)
            if detections is None:
                return []

            faces = []
            for row in detections:
                row = row.copy()
                # Columns 0-13 are the box and 5 landmarks; map them back to full resolution.
                row[:14] /= scale
                x, y, w, h = (int(round(v)) for v in row[:4])
                if w < MIN_FACE_SIZE or h < MIN_FACE_SIZE:
                    continue
                # alignCrop uses the eye/nose/mouth landmarks to rotate and crop the face to 112x112.
                aligned = self._recognizer.alignCrop(image_np, row)
                faces.append(
                    {"face_img": aligned, "box": (x, y, w, h), "score": float(row[14]), "turn": head_turn(row)}
                )
            return faces

    def generate_embedding(self, face_img):
        """Turn an aligned face crop into a unit-length 128-d float32 vector."""
        if face_img is None:
            return None
        try:
            with self._lock:
                self._load()
                feature = self._recognizer.feature(face_img)
        except cv2.error as e:
            logger.warning("Embedding generation error: %s", e)
            return None
        vector = np.asarray(feature, dtype=np.float32).flatten()
        norm = np.linalg.norm(vector)
        if norm == 0:
            return None
        return vector / norm

    def compute_similarity(self, embed1, embed2):
        """Cosine similarity between two embeddings (1.0 = identical)."""
        if embed1 is None or embed2 is None:
            return 0.0
        e1 = np.asarray(embed1, dtype=np.float32).flatten()
        e2 = np.asarray(embed2, dtype=np.float32).flatten()
        if e1.size == 0 or e1.shape != e2.shape:
            return 0.0
        denom = np.linalg.norm(e1) * np.linalg.norm(e2)
        return float(np.dot(e1, e2) / denom) if denom else 0.0


face_service = FaceRecognitionService()
