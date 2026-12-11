import hashlib
import json
import os
from pathlib import Path
from threading import Lock
from time import perf_counter

import joblib
import numpy as np
import torch
from torch import nn
from torchvision.models import mobilenet_v3_large
from torchvision.models.video import r2plus1d_18

from .preprocessing import image_tensor, normalize_landmarks
from .schemas import Prediction


class ModelService:
    def __init__(self):
        torch.set_num_threads(int(os.getenv("TORCH_THREADS", "2")))
        self.manifest = json.loads(Path(__file__).parents[1].joinpath("model_manifest.json").read_text())
        configured_dir = os.getenv("MODEL_DIR")
        self.model_dir = (
            Path(configured_dir) if configured_dir
            else Path(__file__).resolve().parent / "../../../models"
        ).expanduser().resolve()
        device = os.getenv("DEVICE", "auto")
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu") if device == "auto" else torch.device(device)
        if self.device.type == "cuda" and not torch.cuda.is_available():
            raise RuntimeError("CUDA requested but unavailable.")
        self.models = {}
        self.gpu_lock = Lock()
        self.svm_lock = Lock()
        for name, spec in self.manifest["models"].items():
            checkpoint = self.model_dir / spec["checkpoint"]
            with checkpoint.open("rb") as handle:
                digest = hashlib.file_digest(handle, "sha256").hexdigest()
            if digest != spec["sha256"]:
                raise RuntimeError(f"Checkpoint hash mismatch: {name}")
            if name == "landmark_svm":
                payload = joblib.load(checkpoint)
                model = payload["model"]
                if list(model.classes_) != list(range(36)) or model.n_features_in_ != 63:
                    raise RuntimeError("Expected a 36-class, 63-feature SVM.")
                mapping = payload["classes"]
            else:
                payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
                if name == "r2plus1d":
                    model = r2plus1d_18(weights=None)
                    model.fc = nn.Linear(model.fc.in_features, 36)
                else:
                    model = mobilenet_v3_large(weights=None)
                    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 36)
                model.load_state_dict(payload[spec["weights_key"]], strict=True)
                model.eval().to(self.device)
                mapping = payload.get("characters", payload.get("classes"))
            if {str(k): v for k, v in mapping.items()} != self.manifest["characters"]:
                raise RuntimeError(f"Class mapping mismatch: {name}")
            self.models[name] = model

    def catalog(self):
        return {"classes": self.manifest["characters"], "models": [
            {"id": name, "name": spec["name"], "input": spec["input"],
             "target_hz": spec["target_hz"],
             "score_type": "decision_score" if name == "landmark_svm" else "softmax"}
            for name, spec in self.manifest["models"].items()
        ]}

    @torch.inference_mode()
    def neural(self, name, tensor):
        # Serialize GPU work; SVM has its own lock and can run independently.
        with self.gpu_lock:
            if self.device.type == "cuda":
                torch.cuda.synchronize(self.device)
            start = perf_counter()
            logits = self.models[name](tensor.to(self.device))
            # Average probabilities across the image batch; video has batch size 1.
            scores = logits.softmax(dim=1).mean(dim=0).cpu().numpy()
            elapsed = (perf_counter() - start) * 1000
        return self.prediction(name, scores, elapsed)

    def images(self, images, names):
        results = []
        for name in names:
            settings = self.manifest["models"][name]["preprocessing"]
            batch = torch.stack([image_tensor(image, settings) for image in images])
            results.append(self.neural(name, batch))
        return results

    def video(self, images):
        settings = self.manifest["models"]["r2plus1d"]["preprocessing"]
        frames = torch.stack([image_tensor(image, settings) for image in images])
        return self.neural("r2plus1d", frames.permute(1, 0, 2, 3).unsqueeze(0))

    def landmarks(self, coordinates):
        x = normalize_landmarks(coordinates)
        with self.svm_lock:
            start = perf_counter()
            scores = self.models["landmark_svm"].decision_function(x)[0]
            elapsed = (perf_counter() - start) * 1000
        return self.prediction("landmark_svm", scores, elapsed)

    def prediction(self, name, scores, elapsed):
        if not np.isfinite(scores).all():
            raise RuntimeError(f"Non-finite scores from {name}.")
        index = int(np.argmax(scores))
        return Prediction(model=name, class_id=index,
                          character=self.manifest["characters"][str(index)],
                          score=float(scores[index]),
                          score_type="decision_score" if name == "landmark_svm" else "softmax",
                          inference_ms=round(elapsed, 3))
