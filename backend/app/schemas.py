from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


ImageModel = Literal["mobilenet_stage1", "mobilenet_stage2"]
Coordinate = Annotated[float, Field(allow_inf_nan=False)]
Point = Annotated[list[Coordinate], Field(min_length=3, max_length=3)]


class LandmarkRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    landmarks: Annotated[list[Point], Field(min_length=21, max_length=21)]
    request_id: str = Field(default="", max_length=100)


class Prediction(BaseModel):
    model: str
    class_id: int
    character: str
    score: float
    score_type: Literal["softmax", "decision_score"]
    inference_ms: float


class PredictionResponse(BaseModel):
    request_id: str
    results: list[Prediction]
    processing_ms: float
