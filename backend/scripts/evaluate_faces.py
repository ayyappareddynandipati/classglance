"""Quick accuracy check of the face pipeline on the group photos in ../test/.

For each photo it:
1. "Enrols" every detected face as a separate person.
2. Makes a harder copy of the photo (smaller, mirrored, brighter, blurred, JPEG-compressed).
3. Runs recognition on that copy with one-face-per-student matching and reports how many
   faces were identified correctly, identified as the wrong person, or left as Unknown.
4. Separately, compares every pair of *different* people in the original photo and reports how
   many pairs score above the match threshold (the raw false-match risk without one-to-one matching).

The enrolment and test faces come from the same photo, so step 3 is optimistic compared with
a real classroom. It is a regression check, not a benchmark.

Run from backend/:  python scripts/evaluate_faces.py
"""

import importlib.util
import sys
from pathlib import Path

import cv2
import numpy as np

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.services.embeddings import MATCH_THRESHOLD, assign_matches, threshold_for_face  # noqa: E402

spec = importlib.util.spec_from_file_location("face_recognition_real", BACKEND / "app/services/face_recognition.py")
face_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(face_module)
service = face_module.FaceRecognitionService()

TEST_DIR = BACKEND.parent / "test"


def harder_copy(img):
    """Return a degraded copy and a function mapping original (x, y) to copy (x, y)."""
    scale = 0.8
    small = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    width = small.shape[1]
    out = cv2.flip(small, 1)
    out = cv2.convertScaleAbs(out, alpha=1.1, beta=20)
    out = cv2.GaussianBlur(out, (3, 3), 0)
    ok, jpg = cv2.imencode(".jpg", out, [cv2.IMWRITE_JPEG_QUALITY, 60])
    out = cv2.imdecode(jpg, cv2.IMREAD_COLOR)
    return out, lambda x, y: (width - x * scale, y * scale)


def centre(box):
    x, y, w, h = box
    return x + w / 2, y + h / 2


def evaluate(path):
    img = cv2.imread(str(path))
    if img is None:
        return None
    gallery = service.preprocess_image(img)
    if len(gallery) < 3:
        return None
    gallery_vectors = [service.generate_embedding(f["face_img"]) for f in gallery]
    keep = [i for i, v in enumerate(gallery_vectors) if v is not None]
    known = np.vstack([gallery_vectors[i] for i in keep])

    # Raw false-match risk: different people scoring above the threshold.
    sims = known @ known.T
    pairs = sims[np.triu_indices(len(keep), 1)]
    impostor_over = int((pairs > MATCH_THRESHOLD).sum())

    probe_img, to_probe = harder_copy(img)
    probes = service.preprocess_image(probe_img)
    probe_vectors = [service.generate_embedding(f["face_img"]) for f in probes]
    matches = assign_matches(probe_vectors, known, keep, face_thresholds=[threshold_for_face(f["box"][2]) for f in probes])

    expected_centres = {i: to_probe(*centre(gallery[i]["box"])) for i in keep}
    correct = wrong = unknown = 0
    for probe, (student, _sim) in zip(probes, matches, strict=True):
        px, py = centre(probe["box"])
        truth = min(expected_centres, key=lambda i: (expected_centres[i][0] - px) ** 2 + (expected_centres[i][1] - py) ** 2)
        if student is None:
            unknown += 1
        elif student == truth:
            correct += 1
        else:
            wrong += 1

    sizes = sorted(f["box"][2] for f in gallery)
    return {
        "photo": path.name,
        "faces": len(keep),
        "median_face_px": sizes[len(sizes) // 2],
        "found_again": len(probes),
        "correct": correct,
        "wrong": wrong,
        "unknown": unknown,
        "impostor_pairs_over": impostor_over,
        "impostor_pairs": len(pairs),
        "max_impostor": float(pairs.max()) if len(pairs) else 0.0,
    }


def main():
    print(f"Match threshold: {MATCH_THRESHOLD}\n")
    header = f"{'photo':42} {'faces':>5} {'px':>4} {'found':>5} {'right':>5} {'wrong':>5} {'unk':>4}  impostor>thr  max-impostor"
    print(header)
    print("-" * len(header))
    totals = np.zeros(6, dtype=int)
    for path in sorted(TEST_DIR.iterdir()):
        r = evaluate(path)
        if r is None:
            continue
        print(
            f"{r['photo'][:42]:42} {r['faces']:5} {r['median_face_px']:4} {r['found_again']:5} {r['correct']:5} "
            f"{r['wrong']:5} {r['unknown']:4}  {r['impostor_pairs_over']:4}/{r['impostor_pairs']:<6}  {r['max_impostor']:.3f}"
        )
        totals += [r["faces"], r["found_again"], r["correct"], r["wrong"], r["unknown"], r["impostor_pairs_over"]]
    faces, found, correct, wrong, unknown, _ = totals
    print("-" * len(header))
    print(f"Detected again in the harder copy: {found}/{faces}")
    print(f"Identified correctly: {correct}/{faces} ({100 * correct / faces:.1f}%)")
    print(f"Identified as the wrong person: {wrong}   Left as Unknown: {unknown}")


if __name__ == "__main__":
    main()
