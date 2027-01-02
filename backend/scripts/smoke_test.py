"""Usage: python scripts/smoke_test.py https://your-api.modal.run"""
import argparse
import json
from pathlib import Path
import sys
from urllib.request import Request, urlopen
from uuid import uuid4


def main():
    parser = argparse.ArgumentParser(description="Check the deployed models and one reference sign.")
    parser.add_argument("api_url")
    args = parser.parse_args()
    base = args.api_url.rstrip("/")
    with urlopen(f"{base}/health", timeout=90) as response:
        health = json.load(response)
    if health.get("status") != "ready" or health.get("models_loaded") != 4:
        raise ValueError(f"Expected 4 ready models: {health}")

    reference = Path(__file__).resolve().parents[2] / "frontend/public/references/00.jpg"
    image = reference.read_bytes()
    boundary = uuid4().hex
    request_id = f"smoke-{uuid4().hex}"
    parts = []
    for i in range(4):
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="frames"; '
            f'filename="{i}.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'.encode() + image + b"\r\n"
        )
    for name, value in [("models", "mobilenet_stage1"), ("request_id", request_id)]:
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    parts.append(f"--{boundary}--\r\n".encode())
    request = Request(f"{base}/predict/image", data=b"".join(parts), headers={
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    })
    with urlopen(request, timeout=90) as response:
        result = json.load(response)
    predictions = result.get("results", [])
    if result.get("request_id") != request_id or len(predictions) != 1:
        raise ValueError(f"Unexpected prediction response: {result}")
    prediction = predictions[0]
    if (prediction.get("model"), prediction.get("class_id"), prediction.get("character")) != (
        "mobilenet_stage1", 0, "क",
    ):
        raise ValueError(f"Expected Stage 1 to recognize reference क: {prediction}")
    print("PASS: 4 models ready; Stage 1 recognized reference क.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        sys.exit(1)
