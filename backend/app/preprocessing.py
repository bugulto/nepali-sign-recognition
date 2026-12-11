from io import BytesIO
import warnings

import numpy as np
from PIL import Image, UnidentifiedImageError
import torch


MAX_IMAGE_BYTES = 512 * 1024


def decode_image(data: bytes) -> Image.Image:
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise ValueError("Each image must contain 1 to 524288 bytes.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as image:
                if image.format not in ("JPEG", "PNG"):
                    raise ValueError("Use JPEG or PNG hand crops.")
                if max(image.size) > 2048:
                    raise ValueError("Hand crops must be at most 2048 pixels per side.")
                return image.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError,
            Image.DecompressionBombWarning) as exc:
        raise ValueError("Invalid or oversized image.") from exc


def image_tensor(image: Image.Image, settings: dict) -> torch.Tensor:
    height, width = settings["resize"]
    array = np.array(image.resize((width, height), Image.Resampling.BILINEAR))
    tensor = torch.from_numpy(array).permute(2, 0, 1).float().div_(255)
    mean = torch.tensor(settings["mean"])[:, None, None]
    std = torch.tensor(settings["std"])[:, None, None]
    return (tensor - mean) / std


def normalize_landmarks(coordinates: list) -> np.ndarray:
    """Exact SVM training normalization: float32 torch, then float64 SVC input."""
    x = torch.as_tensor(np.asarray(coordinates, dtype=np.float32)).reshape(1, 21, 3)
    if not torch.isfinite(x).all():
        raise ValueError("Landmarks must be finite.")
    x = x - x[:, :1]
    scale = x.norm(dim=2).amax(dim=1)
    if (scale <= 1e-6).any():
        raise ValueError("Degenerate hand landmarks.")
    return (x / scale[:, None, None]).flatten(1).numpy().astype(np.float64)
