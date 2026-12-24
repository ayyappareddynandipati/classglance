"""Storing, loading and matching face embeddings.

Kept separate from face_recognition.py so it has no model dependencies and can be
used (and tested) without loading the ONNX models.
"""

import os

import numpy as np

# Tag saved with every embedding. Vectors made by an older model (the earlier DeepFace/FaceNet
# version stored bare lists) are not comparable with SFace vectors, so they are ignored and the
# student must be re-enrolled.
EMBEDDING_MODEL = "sface-2021dec"

# Stored as the model tag, a zero byte, then the vector as little-endian 32-bit floats.
# (It used to be pickle, which can run code hidden in the data when it is loaded.)
_PREFIX = f"{EMBEDDING_MODEL}\0".encode()

# Cosine similarity above which a face counts as a match. 0.363 is the value OpenCV
# recommends for SFace on the LFW benchmark; raise it to cut false matches.
MATCH_THRESHOLD = float(os.getenv("FACE_MATCH_THRESHOLD") or "0.363")

# Faces narrower than SMALL_FACE_PX carry too little detail: in testing, different people at
# ~33 px scored as high as 0.66. They need a stricter score, so a tiny blurry face is left as
# Unknown (and can be re-captured closer) rather than marked as the wrong student.
SMALL_FACE_PX = int(os.getenv("FACE_SMALL_FACE_PX") or "48")
SMALL_FACE_THRESHOLD = float(os.getenv("FACE_SMALL_FACE_THRESHOLD") or "0.5")

# Scores from here up to the match limit are "not sure": the teacher is asked, nobody is marked.
# On the test photos strangers also score in this range, so it must never mark anyone by itself.
# Set it to 1 to turn the questions off.
REVIEW_THRESHOLD = float(os.getenv("FACE_REVIEW_THRESHOLD") or "0.30")


def threshold_for_face(face_width: int) -> float:
    return SMALL_FACE_THRESHOLD if face_width < SMALL_FACE_PX else MATCH_THRESHOLD


def encode_embedding(vector) -> bytes:
    return _PREFIX + np.asarray(vector, dtype="<f4").tobytes()


def decode_embedding(blob):
    """Return the stored vector as a unit-length float32 array, or None if it is from another
    model or damaged."""
    if not blob or not blob.startswith(_PREFIX):
        return None
    data = blob[len(_PREFIX) :]
    if len(data) % 4:
        return None
    vector = np.frombuffer(data, dtype="<f4").astype(np.float32)
    norm = np.linalg.norm(vector)
    return vector / norm if np.isfinite(norm) and norm > 0 else None


def is_current_embedding(blob) -> bool:
    return decode_embedding(blob) is not None


def _student_scores(face_vectors, known_vectors, known_owner_ids):
    """Best similarity of each face to each student, over all of that student's enrolled vectors.

    Returns (student ids, scores), where scores has one row per face and one column per student.
    """
    owner_ids = list(dict.fromkeys(known_owner_ids))  # unique, keeps order
    owner_index = {sid: i for i, sid in enumerate(owner_ids)}
    known_owner_idx = np.array([owner_index[sid] for sid in known_owner_ids])
    scores = np.zeros((len(face_vectors), len(owner_ids)), dtype=np.float32)
    for f, vec in enumerate(face_vectors):
        if vec is not None:
            np.maximum.at(scores[f], known_owner_idx, known_vectors @ vec)
    return owner_ids, scores


def suggest_matches(face_vectors, known_vectors, known_owner_ids, matches, lowest=REVIEW_THRESHOLD):
    """For each face that assign_matches left unmatched, the student it might be, or None.

    Only a face's closest student is suggested, and only if no other face was matched to them.
    Each student is suggested for one face at most: the closest one.
    """
    suggestions = [None] * len(face_vectors)
    if not face_vectors or known_vectors is None or len(known_vectors) == 0:
        return suggestions
    owner_ids, scores = _student_scores(face_vectors, known_vectors, known_owner_ids)
    taken = {student_id for student_id, _ in matches if student_id is not None}
    for f in np.argsort(scores.max(axis=1))[::-1]:
        student_id = owner_ids[int(scores[f].argmax())]
        if matches[f][0] is None and scores[f].max() >= lowest and student_id not in taken:
            suggestions[f] = student_id
            taken.add(student_id)
    return suggestions


def assign_matches(face_vectors, known_vectors, known_owner_ids, threshold=MATCH_THRESHOLD, face_thresholds=None):
    """Match each detected face to at most one student, and each student to at most one face.

    face_vectors: list of unit vectors (or None) for faces found in the frame.
    known_vectors: (N, 128) array of enrolled unit vectors.
    known_owner_ids: length-N list of student ids, one per row of known_vectors.
    face_thresholds: optional per-face thresholds (see threshold_for_face); defaults to `threshold`.

    Returns a list, one entry per face, of (student_id or None, best_similarity).
    Pairs are taken greedily from the highest similarity down, so if two faces both look like
    the same student, only the closer one gets that student.
    """
    results = [(None, 0.0) for _ in face_vectors]
    if not face_vectors or known_vectors is None or len(known_vectors) == 0:
        return results

    owner_ids, scores = _student_scores(face_vectors, known_vectors, known_owner_ids)
    results = [(None, float(row.max())) for row in scores]

    limits = list(face_thresholds) if face_thresholds is not None else [threshold] * len(face_vectors)
    lowest_limit = min(limits)

    taken_faces, taken_students = set(), set()
    for flat in np.argsort(scores, axis=None)[::-1]:
        f, s = np.unravel_index(flat, scores.shape)
        sim = float(scores[f, s])
        if sim <= lowest_limit:
            break
        if sim <= limits[f] or f in taken_faces or s in taken_students or face_vectors[f] is None:
            continue
        taken_faces.add(f)
        taken_students.add(s)
        results[f] = (owner_ids[s], sim)
    return results
