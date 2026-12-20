"""Lightweight CPU-only multi-frame liveness verifier for live webcam sessions."""

import threading
import time
from typing import List, Tuple

import cv2
import numpy as np


class LivenessVerifier:
    """Requires natural inter-frame variation across consecutive frames before accepting a live match."""

    def __init__(self, ttl_seconds: int = 300, min_pixel_diff: float = 1.8, min_shift_px: float = 2.0):
        self._ttl_seconds = ttl_seconds
        self._min_pixel_diff = min_pixel_diff
        self._min_shift_px = min_shift_px
        self._lock = threading.Lock()
        self._state: dict[str, dict] = {}

    @staticmethod
    def _to_patch(face_img: np.ndarray) -> np.ndarray:
        gray = cv2.cvtColor(face_img, cv2.COLOR_BGR2GRAY) if face_img.ndim == 3 else face_img
        return cv2.resize(gray, (48, 48)).astype(np.float32)

    def _cleanup_expired(self, now: float) -> None:
        expired = [k for k, v in self._state.items() if now - v["updated_at"] > self._ttl_seconds]
        for key in expired:
            del self._state[key]

    def check_liveness(
        self,
        session_id: str,
        face_imgs: List[np.ndarray],
        boxes: List[Tuple[int, int, int, int]],
    ) -> List[bool]:
        """Return a boolean per face indicating whether frame-to-frame motion was observed."""
        if not face_imgs:
            return []

        now = time.monotonic()
        current_patches = [self._to_patch(img) if img is not None else None for img in face_imgs]
        current_centers = [(bx + bw / 2.0, by + bh / 2.0) for (bx, by, bw, bh) in boxes]

        with self._lock:
            self._cleanup_expired(now)
            prev = self._state.get(session_id)
            if prev is None:
                self._state[session_id] = {
                    "patches": current_patches,
                    "centers": current_centers,
                    "verified": False,
                    "updated_at": now,
                }
                return [False for _ in face_imgs]

            if prev["verified"]:
                prev["updated_at"] = now
                return [True for _ in face_imgs]

            results: List[bool] = []
            prev_patches = prev["patches"]
            prev_centers = prev["centers"]

            for idx, patch in enumerate(current_patches):
                if patch is None or not prev_patches:
                    results.append(False)
                    continue

                best_diff = 0.0
                for prev_patch in prev_patches:
                    if prev_patch is not None:
                        diff = float(np.mean(np.abs(patch - prev_patch)))
                        if diff > best_diff:
                            best_diff = diff

                cx, cy = current_centers[idx]
                min_shift = min(
                    (float(np.hypot(cx - px, cy - py)) for (px, py) in prev_centers),
                    default=0.0,
                )

                is_live = best_diff >= self._min_pixel_diff or min_shift >= self._min_shift_px
                results.append(is_live)

            any_live = any(results)
            self._state[session_id] = {
                "patches": current_patches,
                "centers": current_centers,
                "verified": any_live,
                "updated_at": now,
            }
            return results

    def reset_session(self, session_id: str) -> None:
        with self._lock:
            self._state.pop(session_id, None)


liveness_verifier = LivenessVerifier()
