# Backend

FastAPI code lives in `app/`; Modal infrastructure lives in `modal_app.py`.
Four selected checkpoints load once during startup, with strict state-dict,
class-mapping and SHA-256 verification. No training or model downloads occur
at runtime. Uploaded hand crops are processed transiently and not saved by
application code. There is no database, history or text builder.

## Local setup

Run from `cv_final/web_app/backend`. Use Python 3.14 on Linux to match the
existing model environment, including scikit-learn 1.10.0 for the saved SVM.

```bash
python3.14 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The default model directory is `cv_final/models`, resolved from the source
location rather than the working directory. Elsewhere, set `MODEL_DIR` to the
directory containing the four named model subfolders. Set `DEVICE=cpu` or
`DEVICE=cuda` to choose explicitly; `auto` uses CUDA if available. Requesting
unavailable CUDA fails at startup. `.env.example` documents environment
variables; export them in your shell, it is not automatically loaded.

Open `http://127.0.0.1:8000/docs` for interactive API documentation.

## API and frontend contract

| Route | Input | Result / initial client schedule |
| --- | --- | --- |
| `GET /health` | None | Ready status, device and loaded model count |
| `GET /models` | None | Model IDs, labels, score types, target rates |
| `POST /predict/image` | Multipart: 4 repeated `frames` fields; optional repeated `models` fields | Both MobileNets by default, target 5 requests/sec |
| `POST /predict/landmarks` | JSON `landmarks`: 21 arrays of xyz | SVM, target 10 requests/sec |
| `POST /predict/video` | Multipart: 16 repeated `frames` fields and JSON-string `timestamps_ms` | R(2+1)D, target 1 request/sec |

All prediction requests accept an optional `request_id`, echoed in the response.
Image model IDs are `mobilenet_stage1` and `mobilenet_stage2`; repeat `models`
to select both, or send just one to honor a disabled frontend toggle.
The other IDs are `landmark_svm` and `r2plus1d`.

```bash
curl http://127.0.0.1:8000/health
curl -X POST http://127.0.0.1:8000/predict/image \
  -F 'frames=@/absolute/path/to/hand1.jpg' \
  -F 'frames=@/absolute/path/to/hand2.jpg' \
  -F 'frames=@/absolute/path/to/hand3.jpg' \
  -F 'frames=@/absolute/path/to/hand4.jpg' \
  -F 'models=mobilenet_stage2' -F 'request_id=image-1'
```

Responses have this shape:

```json
{
  "request_id": "image-1",
  "results": [{
    "model": "mobilenet_stage2",
    "class_id": 0,
    "character": "क",
    "score": 0.86,
    "score_type": "softmax",
    "inference_ms": 12.4
  }],
  "processing_ms": 14.2
}
```

This is an illustrative response, not a measured prediction. Softmax scores
are uncalibrated. SVM returns `decision_score`, which must not be displayed as
a confidence percentage. `inference_ms` measures transfer/forward/score
extraction (SVM: decision_function), excluding preprocessing. `processing_ms`
includes preprocessing and model-lock waits, but excludes request upload,
multipart parsing and network time. Measure round-trip latency in React.

Browser integration rules:

- Run MediaPipe in the browser and send an unmirrored padded hand ROI,
  retaining the fingers and wrist. Use JPEG/PNG, at most 512 KiB per image
  and 2048 pixels per side; 224-square crops are sufficient. An optional
  mirrored preview must not change inference pixels or landmark coordinates.
- Send MediaPipe normalized image landmarks in original-camera coordinates,
  ordered joint 0 through 20, each `[x,y,z]`. Do not send world landmarks,
  crop-relative coordinates, pre-normalized landmarks or a flattened array.
  The backend applies the exact saved SVM wrist/unit normalization.
- Each MobileNet receives the same latest four hand crops in one batch.
  Average the four 36-class softmax vectors, then choose the maximum. This
  averages probabilities, not logits or class IDs. At 8 capture fps, four
  samples span about 0.375 seconds; initial fill takes about half a second.
  The historical report used 16-frame averaging instead. Exactly four files
  are required on `/predict/image`; the old single `image` field is no longer
  accepted. Backend code and frontend should be updated together.
- For R(2+1)D, sample 8 crops/sec and retain the latest 16 chronological
  frames. After the initial two-second fill, send the rolling window once
  per second. Include 16 finite, strictly increasing capture timestamps in
  milliseconds, in the same order as the files. Windows overlap by 8 frames.
  This live sampling rate is a starting choice pending webcam validation.
- Keep one request in flight per endpoint. Send the newest available input
  after completion; discard old responses using `request_id` and local
  capture times. Clear the clip buffer and current predictions on hand loss.
  Resume video requests only after a new uninterrupted buffer fills.
- Stop scheduling a disabled model. Do not send image requests when both
  MobileNets are disabled. Stop all requests when the camera stops or the
  page is hidden. The backend does not run a prediction timer.

Neural work is serialized within each worker; SVM uses an independent lock.
The HTTP handlers run in FastAPI's worker threads so inference does not block
the ASGI event loop. Target rates are client goals, not measured guarantees.
Invalid frames, class selections, landmarks and video timestamps return 422.
The browser must suppress requests when no hand is detected: the classifiers
have no trained background class and cannot reliably reject arbitrary images.

## Modal deployment

Modal authentication, model upload and deployment are run from your machine.
The commands below are instructions; no cloud resources have been deployed
by creating these files.

1. Activate the backend environment above and authenticate:

   ```bash
   modal setup
   ```

2. Create the persistent Volume and upload the collected model folder:

   ```bash
   modal volume create nepali-sign-models
   modal volume put nepali-sign-models ../../models /models
   modal volume ls nepali-sign-models /models
   ```

   Verify `/models` contains `landmark_svm`, `r2plus1d_18`,
   `mobilenetv3_large_stage1_images36` and
   `mobilenetv3_large_stage2_images35_to_video36`. This upload includes the
   checkpoint/config/mapping files already collected there. The Volume mounts
   at `/artifacts`; `MODEL_DIR=/artifacts/models`. The portable manifest in
   this backend resolves checkpoint paths relative to `MODEL_DIR`, independent
   of original training paths.

3. Start a temporary development endpoint:

   ```bash
   modal serve modal_app.py
   ```

   Open the printed URL plus `/health`, `/models` and `/docs`. Verify all
   four models load and try prediction requests. The first request can incur
   container startup and model loading. This endpoint stops with the command.

4. Deploy a persistent endpoint:

   ```bash
   export ALLOWED_ORIGINS='http://localhost:5173,https://your-frontend.example'
   modal deploy modal_app.py
   ```

   Replace the example origin with the exact frontend origin, with no trailing
   slash. Set the React environment variable `VITE_API_BASE_URL` to the printed
   Modal base URL. Do not include `/docs` in that value. CORS origins are
   captured when deploying; changing them requires redeployment.

The initial deployment uses one T4 GPU worker, up to 8 concurrent HTTP inputs,
and a five-minute idle window before scaling to zero. All four models share
that worker. Later requests may cold-start again. This is a public API with
no authentication; CORS only controls browser access. Revisit access controls
and capacity before opening it to a wider audience.

Code changes: run `modal deploy modal_app.py` again. Model changes: explicitly
upload replacement files, update the pinned manifest hashes and redeploy so
new workers load them. Git push alone does not deploy. Model files, local
environments and secrets are excluded by the repository `.gitignore`.

References: [Modal ASGI apps](https://modal.com/docs/guide/webhooks),
[model weights](https://modal.com/docs/guide/model-weights),
[Volume CLI](https://modal.com/docs/cli/latest/volume).
