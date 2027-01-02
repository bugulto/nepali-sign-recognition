# Backend

FastAPI service for the four models, deployed on Modal. The API is in `app/` and the Modal configuration is in `modal_app.py`.

## Local setup

Use Python 3.14 on Linux. From `backend/`:

```bash
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt -r requirements-test.txt
```

This installs the CUDA 12.6 build of PyTorch. For a CPU-only machine, use the same versions as CI instead:

```bash
sed 's/cu126/cpu/g' requirements.txt > /tmp/requirements-cpu.txt
python -m pip install -r /tmp/requirements-cpu.txt -r requirements-test.txt
```

The model files are not in this repository. Place them like this, with the SHA-256 hashes listed in [model_manifest.json](./model_manifest.json):

```text
models/
├── mobilenetv3_large_stage1_images36/best.pt
├── mobilenetv3_large_stage2_images35_to_video36/mobilenet_stage2_best.pth
├── r2plus1d_18/r2plus1d_consonants_best.pth
└── landmark_svm/landmark_svm_rbf.joblib
```

Then start the API:

```bash
export MODEL_DIR=/absolute/path/to/models
export DEVICE=cpu
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open <http://127.0.0.1:8000/docs> for the full request schemas.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `MODEL_DIR` | `models/` next to the repository folder | Folder with the four model subfolders |
| `DEVICE` | `auto` | `cpu`, `cuda`, or `auto` to use CUDA when available |
| `ALLOWED_ORIGINS` | Port 5173 on localhost and 127.0.0.1 | Allowed frontend addresses, separated by commas |
| `TORCH_THREADS` | `2` | PyTorch CPU threads |

Set these in your shell. `.env.example` is not loaded automatically.

## API

| Method | Endpoint | Input |
| :--- | :--- | :--- |
| GET | `/health` | None. Returns the status, device and number of loaded models. |
| GET | `/models` | None. Returns the classes and model details. |
| POST | `/predict/image` | Form data with four `frames`, and optional `models` to pick `mobilenet_stage1` or `mobilenet_stage2`. |
| POST | `/predict/landmarks` | JSON with 21 `landmarks`, each `[x, y, z]`. |
| POST | `/predict/video` | Form data with 16 `frames` in order, and `timestamps_ms` as a JSON list of 16 increasing numbers. |

Frames are JPEG or PNG hand crops, up to 512 KB and 2048 pixels per side. Landmarks are MediaPipe's normalized image coordinates, and the API applies the wrist scaling. Invalid input returns 422.

Example response, with made-up values:

```json
{
  "request_id": "image-1",
  "results": [
    {
      "model": "mobilenet_stage2",
      "class_id": 0,
      "character": "क",
      "score": 0.86,
      "score_type": "softmax",
      "inference_ms": 12.4
    }
  ],
  "processing_ms": 14.2
}
```

The SVM returns a `decision_score`, which is not a probability.

## Testing

```bash
ruff check .
python -m pytest -q
```

## Deployment

Log in to Modal, then create the volume and upload the models once:

```bash
modal setup
modal volume create nepali-sign-models
modal volume put nepali-sign-models "$MODEL_DIR" /models
```

Deploy with the address of your frontend:

```bash
export ALLOWED_ORIGINS='http://localhost:5173,http://127.0.0.1:5173,https://your-frontend.example'
modal deploy modal_app.py
```

After deploying, check that the models load and recognize a sample image:

```bash
python scripts/smoke_test.py https://your-api.modal.run
```

The service uses one T4 GPU and stops after five idle minutes. The API is public and has no login.
