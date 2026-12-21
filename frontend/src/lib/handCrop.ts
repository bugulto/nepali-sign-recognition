import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

// Use the same padded, square hand crop for live and photo recognition.
export function drawHandCrop(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
  points: NormalizedLandmark[],
) {
  const xs = points.map((point) => point.x * width);
  const ys = points.map((point) => point.y * height);
  const left = Math.min(...xs),
    right = Math.max(...xs);
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  const size = Math.max(right - left, bottom - top) * 1.45;
  const x = (right + left - size) / 2;
  const y = (bottom + top - size) / 2;
  const sx = Math.max(0, x),
    sy = Math.max(0, y);
  const sw = Math.min(width, x + size) - sx;
  const sh = Math.min(height, y + size) - sy;
  if (size <= 0 || sw <= 0 || sh <= 0) return false;

  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(
    source,
    sx,
    sy,
    sw,
    sh,
    ((sx - x) / size) * canvas.width,
    ((sy - y) / size) * canvas.height,
    (sw / size) * canvas.width,
    (sh / size) * canvas.height,
  );
  return true;
}

export function jpegBlob(canvas: HTMLCanvasElement) {
  // Synchronous encoding avoids idle-time delays behind live hand tracking.
  const data = atob(canvas.toDataURL("image/jpeg", 0.9).split(",")[1]);
  const bytes = Uint8Array.from(data, (character) => character.charCodeAt(0));
  return new Blob([bytes], { type: "image/jpeg" });
}
