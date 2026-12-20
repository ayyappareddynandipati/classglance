"""Runs the real YuNet + SFace models on a photo from test/ (conftest stubs them for other tests)."""

import importlib.util
from pathlib import Path

import cv2
import pytest

ROOT = Path(__file__).resolve().parents[2]
SERVICE_FILE = ROOT / "backend" / "app" / "services" / "face_recognition.py"
GROUP_PHOTO = ROOT / "test" / "class-group-photos.jpg"


@pytest.fixture(scope="module")
def service():
    spec = importlib.util.spec_from_file_location("real_face_recognition", SERVICE_FILE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.FaceRecognitionService()


@pytest.fixture(scope="module")
def group_photo():
    img = cv2.imread(str(GROUP_PHOTO))
    assert img is not None, f"missing test image {GROUP_PHOTO}"
    return img


def test_detects_many_faces_in_class_photo(service, group_photo):
    faces = service.preprocess_image(group_photo)
    assert len(faces) >= 20
    assert all(face["face_img"].shape == (112, 112, 3) for face in faces)


def test_same_person_matches_after_flip_and_resize(service, group_photo):
    original = service.preprocess_image(group_photo)
    largest = max(original, key=lambda f: f["box"][2] * f["box"][3])
    enrolled = service.generate_embedding(largest["face_img"])

    smaller = cv2.resize(group_photo, None, fx=0.7, fy=0.7)
    variant_faces = service.preprocess_image(cv2.flip(smaller, 1))
    best = max(service.compute_similarity(enrolled, service.generate_embedding(f["face_img"])) for f in variant_faces)

    assert best > 0.6


def test_different_people_rarely_pass_the_threshold(service):
    # GRP.avif has 8 different people with faces of ~37 px.
    avif_path = ROOT / "test" / "GRP.avif"
    img = cv2.imread(str(avif_path))
    if img is None:
        import numpy as np
        from PIL import Image

        img = cv2.cvtColor(np.array(Image.open(avif_path).convert("RGB")), cv2.COLOR_RGB2BGR)
    vectors = [service.generate_embedding(f["face_img"]) for f in service.preprocess_image(img)]
    cross = [service.compute_similarity(a, b) for i, a in enumerate(vectors) for b in vectors[i + 1 :]]
    assert len(vectors) >= 6
    assert max(cross) < 0.363


def test_empty_input_returns_no_faces(service):
    assert service.preprocess_image(None) == []
