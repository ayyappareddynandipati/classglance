import pickle

import numpy as np

from app.services.embeddings import assign_matches, decode_embedding, encode_embedding, is_current_embedding


def _unit(*values):
    v = np.array(values, dtype=np.float32)
    return v / np.linalg.norm(v)


def test_embedding_round_trip_returns_unit_vector():
    decoded = decode_embedding(encode_embedding([3.0, 4.0]))
    assert np.allclose(decoded, [0.6, 0.8])


def test_old_model_embeddings_are_ignored():
    legacy_blob = pickle.dumps([0.1] * 128)  # bare list saved by the old DeepFace/FaceNet version
    assert decode_embedding(legacy_blob) is None
    assert not is_current_embedding(legacy_blob)
    assert decode_embedding(b"") is None


def test_assign_matches_picks_best_student_above_threshold():
    known = np.vstack([_unit(1, 0, 0), _unit(0, 1, 0)])
    faces = [_unit(0.9, 0.1, 0), _unit(0, 0, 1)]

    matches = assign_matches(faces, known, [10, 20], threshold=0.5)

    assert matches[0][0] == 10
    assert matches[0][1] > 0.9
    assert matches[1][0] is None  # unlike everyone enrolled


def test_assign_matches_gives_each_student_to_only_one_face():
    known = np.vstack([_unit(1, 0, 0)])
    faces = [_unit(1, 0.05, 0), _unit(1, 0.4, 0)]

    matches = assign_matches(faces, known, [10], threshold=0.5)

    assert matches[0][0] == 10  # the closer face wins
    assert matches[1][0] is None


def test_assign_matches_uses_best_of_several_enrolled_photos():
    known = np.vstack([_unit(0, 1, 0), _unit(1, 0, 0)])
    matches = assign_matches([_unit(1, 0, 0)], known, [10, 10], threshold=0.5)
    assert matches[0][0] == 10


def test_assign_matches_handles_no_enrolled_students_or_bad_faces():
    assert assign_matches([_unit(1, 0)], None, []) == [(None, 0.0)]
    assert assign_matches([None], np.vstack([_unit(1, 0)]), [1], threshold=0.5) == [(None, 0.0)]


def test_small_faces_need_a_stronger_match():
    from app.services.embeddings import SMALL_FACE_THRESHOLD, threshold_for_face

    known = np.vstack([_unit(1, 0, 0)])
    face = _unit(1, 0.9, 0)  # similarity ~0.74
    assert assign_matches([face], known, [10], face_thresholds=[0.8])[0][0] is None
    assert assign_matches([face], known, [10], face_thresholds=[0.5])[0][0] == 10
    assert threshold_for_face(20) == SMALL_FACE_THRESHOLD
    assert threshold_for_face(200) < SMALL_FACE_THRESHOLD
