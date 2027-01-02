import io
import json

import numpy as np
from PIL import Image
import pytest
from fastapi.testclient import TestClient

from app import main
from app.preprocessing import MAX_IMAGE_BYTES, normalize_landmarks
from app.schemas import Prediction


class FakeModels:
    device = "cpu"
    models = dict.fromkeys(["mobilenet_stage1", "mobilenet_stage2", "landmark_svm", "r2plus1d"])

    @staticmethod
    def prediction(name):
        return Prediction(
            model=name, class_id=0, character="क", score=0.9,
            score_type="decision_score" if name == "landmark_svm" else "softmax",
            inference_ms=1.0,
        )

    def images(self, images, names):
        assert len(images) == 4 and all(image.mode == "RGB" for image in images)
        return [self.prediction(name) for name in names]

    def landmarks(self, points):
        normalize_landmarks(points)
        return self.prediction("landmark_svm")

    def video(self, images):
        assert len(images) == 16
        return self.prediction("r2plus1d")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "ModelService", FakeModels)
    with TestClient(main.app) as client:
        yield client


@pytest.fixture
def jpeg():
    buffer = io.BytesIO()
    Image.new("RGB", (32, 32), "white").save(buffer, "JPEG")
    return buffer.getvalue()


@pytest.fixture
def points():
    return [[i * 0.01, i * 0.02, i * -0.005] for i in range(21)]


def frames(jpeg, count):
    return [("frames", (f"{i}.jpg", jpeg, "image/jpeg")) for i in range(count)]


def test_health(client):
    assert client.get("/health").json() == {
        "status": "ready", "device": "cpu", "models_loaded": 4,
    }


@pytest.mark.parametrize("route,names", [
    ("image", ["mobilenet_stage1", "mobilenet_stage2"]),
    ("landmarks", ["landmark_svm"]),
    ("video", ["r2plus1d"]),
])
def test_predictions(client, jpeg, points, route, names):
    request_id = f"test-{route}"
    if route == "landmarks":
        result = client.post(f"/predict/{route}", json={
            "landmarks": points, "request_id": request_id,
        })
    else:
        data = {"request_id": request_id}
        if route == "video":
            data["timestamps_ms"] = json.dumps(list(range(16)))
        result = client.post(f"/predict/{route}", data=data,
                             files=frames(jpeg, 16 if route == "video" else 4))
    assert result.status_code == 200
    body = result.json()
    assert set(body) == {"request_id", "results", "processing_ms"}
    assert body["request_id"] == request_id
    assert body["processing_ms"] >= 0
    assert [p["model"] for p in body["results"]] == names
    for prediction in body["results"]:
        assert prediction == FakeModels.prediction(prediction["model"]).model_dump()


@pytest.mark.parametrize("count", [1, 3, 5])
def test_image_frame_count(client, jpeg, count):
    assert client.post("/predict/image", files=frames(jpeg, count)).status_code == 422


def test_duplicate_models(client, jpeg):
    result = client.post("/predict/image", files=frames(jpeg, 4),
                         data={"models": ["mobilenet_stage1", "mobilenet_stage1"]})
    assert result.status_code == 422


@pytest.mark.parametrize("image", [b"not an image", b"x" * (MAX_IMAGE_BYTES + 1)],
                         ids=["invalid-bytes", "oversized"])
def test_invalid_image(client, image):
    assert client.post("/predict/image", files=frames(image, 4)).status_code == 422


@pytest.mark.parametrize("count", [20, 22])
def test_landmark_count(client, count):
    assert client.post("/predict/landmarks", json={
        "landmarks": [[0, 0, 0]] * count,
    }).status_code == 422


def test_degenerate_landmarks(client):
    assert client.post("/predict/landmarks", json={
        "landmarks": [[1, 1, 1]] * 21,
    }).status_code == 422


@pytest.mark.parametrize("count", [15, 17])
def test_video_frame_count(client, jpeg, count):
    result = client.post("/predict/video", files=frames(jpeg, count),
                         data={"timestamps_ms": json.dumps(list(range(count)))})
    assert result.status_code == 422


@pytest.mark.parametrize("times", [[0] * 16, list(reversed(range(16)))])
def test_video_timestamps(client, jpeg, times):
    result = client.post("/predict/video", files=frames(jpeg, 16),
                         data={"timestamps_ms": json.dumps(times)})
    assert result.status_code == 422


def test_landmark_normalization(points):
    hand = np.asarray(points)
    normalized = normalize_landmarks(points).reshape(21, 3)
    np.testing.assert_array_equal(normalized[0], [0, 0, 0])
    assert np.linalg.norm(normalized, axis=1).max() == pytest.approx(1)
    np.testing.assert_allclose(
        normalize_landmarks(hand * 3 + [2, -1, 0.5]),
        normalize_landmarks(hand), atol=1e-6,
    )
