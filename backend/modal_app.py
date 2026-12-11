"""Run from backend/: modal serve modal_app.py or modal deploy modal_app.py."""
import os
from pathlib import Path

import modal


ROOT = Path(__file__).resolve().parent
app = modal.App("nepali-sign-recognition")
volume = modal.Volume.from_name("nepali-sign-models")
image = (
    modal.Image.debian_slim(python_version="3.14")
    .pip_install_from_requirements(str(ROOT / "requirements.txt"))
    .env({
        "PYTHONPATH": "/backend",
        "MODEL_DIR": "/artifacts/models",
        "DEVICE": "cuda",
        "ALLOWED_ORIGINS": os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"),
    })
    .workdir("/backend")
    .add_local_dir(str(ROOT / "app"), remote_path="/backend/app")
    .add_local_file(str(ROOT / "model_manifest.json"), remote_path="/backend/model_manifest.json")
)


@app.function(image=image, gpu="T4", volumes={"/artifacts": volume},
              cpu=2, memory=4096, timeout=120, scaledown_window=300, max_containers=1)
@modal.concurrent(max_inputs=8)
@modal.asgi_app()
def api():
    from app.main import app as fastapi_app
    return fastapi_app
