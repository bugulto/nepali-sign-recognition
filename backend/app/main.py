from contextlib import asynccontextmanager
import json
import os
from time import perf_counter
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import TypeAdapter, ValidationError

from .inference import ModelService
from .preprocessing import MAX_IMAGE_BYTES, decode_image
from .schemas import ImageModel, LandmarkRequest, PredictionResponse


@asynccontextmanager
async def lifespan(app):
    app.state.models = ModelService()
    yield
    del app.state.models


app = FastAPI(title="Nepali Sign Recognition", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def read_image(upload):
    try:
        return decode_image(upload.file.read(MAX_IMAGE_BYTES + 1))
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


def response(request_id, results, start):
    return PredictionResponse(request_id=request_id, results=results,
                              processing_ms=round((perf_counter() - start) * 1000, 3))


@app.get("/health")
def health(request: Request):
    service = request.app.state.models
    return {"status": "ready", "device": str(service.device), "models_loaded": len(service.models)}


@app.get("/models")
def models(request: Request):
    return request.app.state.models.catalog()


@app.post("/predict/image", response_model=PredictionResponse)
def predict_image(
    request: Request,
    frames: Annotated[list[UploadFile], File()],
    models: Annotated[list[ImageModel], Form()] = ["mobilenet_stage1", "mobilenet_stage2"],
    request_id: Annotated[str, Form(max_length=100)] = "",
):
    start = perf_counter()
    if not models or len(models) != len(set(models)):
        raise HTTPException(422, "Select one or both MobileNets without duplicates.")
    if len(frames) != 4:
        raise HTTPException(422, "Provide exactly 4 hand frames for probability averaging.")
    results = request.app.state.models.images([read_image(frame) for frame in frames], models)
    return response(request_id, results, start)


@app.post("/predict/landmarks", response_model=PredictionResponse)
def predict_landmarks(request: Request, body: LandmarkRequest):
    start = perf_counter()
    try:
        result = request.app.state.models.landmarks(body.landmarks)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return response(body.request_id, [result], start)


@app.post("/predict/video", response_model=PredictionResponse)
def predict_video(
    request: Request,
    frames: Annotated[list[UploadFile], File()],
    timestamps_ms: Annotated[str, Form(max_length=1000)],
    request_id: Annotated[str, Form(max_length=100)] = "",
):
    start = perf_counter()
    if len(frames) != 16:
        raise HTTPException(422, "Provide exactly 16 chronological frames.")
    try:
        times = TypeAdapter(list[float]).validate_python(json.loads(timestamps_ms))
        if len(times) != 16 or any(not (-1e15 < t < 1e15) for t in times):
            raise ValueError()
        if any(a >= b for a, b in zip(times, times[1:])):
            raise ValueError()
    except (ValueError, TypeError, ValidationError) as exc:
        raise HTTPException(422, "Provide 16 finite, strictly increasing timestamps in milliseconds.") from exc
    images = [read_image(frame) for frame in frames]
    result = request.app.state.models.video(images)
    return response(request_id, [result], start)
