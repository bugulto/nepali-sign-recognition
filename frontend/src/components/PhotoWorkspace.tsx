import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { request } from "../lib/api";
import { drawHandCrop, jpegBlob } from "../lib/handCrop";
import {
  models,
  characters,
  formatScore,
  type Prediction,
  type PredictionResponse,
  type ModelId,
} from "../lib/models";

type Result = Prediction & { roundTrip: number };
const sampleIds = [5, 20, 33, 4];
const photoModels = models.filter((model) => model.id !== "r2plus1d");

export default function PhotoWorkspace({
  onAnalyze,
}: {
  onAnalyze: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const detector = useRef<HandLandmarker | null>(null);
  const detectorLoading = useRef<Promise<HandLandmarker> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const image = useRef<HTMLImageElement>(null);
  const previewUrl = useRef("");
  const selection = useRef(0);
  const sampleController = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const [preview, setPreview] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Partial<Record<ModelId, Result>>>({});
  const [failures, setFailures] = useState<Partial<Record<ModelId, string>>>(
    {},
  );
  useEffect(
    () => () => {
      mounted.current = false;
      controller.current?.abort();
      sampleController.current?.abort();
      detector.current?.close();
      URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  function select(file: File | undefined) {
    if (!file) return;
    selection.current++;
    sampleController.current?.abort();
    controller.current?.abort();
    setBusy(false);
    setResults({});
    setFailures({});
    setError("");
    URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = "";
    setPreview("");
    setName("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    previewUrl.current = URL.createObjectURL(file);
    setPreview(previewUrl.current);
    setName(file.name);
  }

  async function loadSample(id: number) {
    const attempt = ++selection.current;
    sampleController.current?.abort();
    const current = new AbortController();
    sampleController.current = current;
    setError("");
    try {
      const response = await fetch(`/references/${String(id).padStart(2, "0")}.jpg`, {
        signal: current.signal,
      });
      if (!response.ok) throw new Error("Could not load this sample. Try again.");
      const blob = await response.blob();
      if (mounted.current && attempt === selection.current) {
        select(new File([blob], `Sample ${characters[id]}.jpg`, { type: blob.type }));
      }
    } catch {
      if (mounted.current && attempt === selection.current && !current.signal.aborted)
        setError("Could not load this sample. Try again.");
    }
  }

  async function analyze() {
    if (busy || !preview || !image.current) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const valid = () => mounted.current && !current.signal.aborted;
    onAnalyze();
    setBusy(true);
    setError("");
    setResults({});
    setFailures({});
    try {
      await image.current.decode();
      if (!valid()) return;
      if (!detector.current) {
        const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
        detectorLoading.current ??= HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/mediapipe/hand_landmarker.task",
            delegate: "CPU",
          },
          runningMode: "IMAGE",
          numHands: 2,
          minHandDetectionConfidence: 0.6,
        });
        const instance = await detectorLoading.current;
        if (!mounted.current) {
          instance.close();
          return;
        }
        detector.current = instance;
      }
      if (!valid()) return;
      const source = image.current!;
      // Bound detector input while retaining the original image for the crop.
      const scale = Math.min(
        1,
        640 / Math.max(source.naturalWidth, source.naturalHeight),
      );
      const tracking = document.createElement("canvas");
      tracking.width = Math.max(1, Math.round(source.naturalWidth * scale));
      tracking.height = Math.max(1, Math.round(source.naturalHeight * scale));
      tracking
        .getContext("2d")!
        .drawImage(source, 0, 0, tracking.width, tracking.height);
      const found = detector.current.detect(tracking).landmarks;
      if (found.length !== 1)
        throw new Error(
          found.length
            ? "Use a photo with just one hand."
            : "No hand found. Try a clearer photo showing the full hand.",
        );
      const points = found[0];
      const crop = document.createElement("canvas");
      crop.width = crop.height = 224;
      if (
        !drawHandCrop(
          crop,
          source,
          source.naturalWidth,
          source.naturalHeight,
          points,
        )
      )
        throw new Error("Could not prepare this hand. Try another photo.");
      const blob = jpegBlob(crop);
      const body = new FormData();
      // Existing live endpoint requires four frames. Repeating a static crop
      // gives exactly the single-photo probabilities; no temporal gain claimed.
      for (let i = 0; i < 4; i++) body.append("frames", blob, `photo-${i}.jpg`);
      const requestId = `photo-${Date.now()}`;
      body.append("request_id", requestId);
      const signal = AbortSignal.any([
        current.signal,
        AbortSignal.timeout(90000),
      ]);
      async function predict(
        path: string,
        payload: FormData | string,
        ids: ModelId[],
      ) {
        const sent = performance.now();
        try {
          const data = await request<PredictionResponse>(path, {
            method: "POST",
            body: payload,
            signal,
            ...(typeof payload === "string"
              ? { headers: { "Content-Type": "application/json" } }
              : {}),
          });
          if (!valid()) return;
          const roundTrip = performance.now() - sent;
          if (data.request_id !== requestId)
            throw new Error("Unexpected response. Please try again.");
          setResults((previous) => ({
            ...previous,
            ...Object.fromEntries(
              data.results.map((r) => [r.model, { ...r, roundTrip }]),
            ),
          }));
        } catch (e) {
          if (valid())
            setFailures((previous) => ({
              ...previous,
              ...Object.fromEntries(
                ids.map((id) => [
                  id,
                  e instanceof Error ? e.message : "Could not reach the model.",
                ]),
              ),
            }));
        }
      }
      await Promise.all([
        predict("/predict/image", body, [
          "mobilenet_stage1",
          "mobilenet_stage2",
        ]),
        predict(
          "/predict/landmarks",
          JSON.stringify({
            request_id: requestId,
            landmarks: points.map((p) => [p.x, p.y, p.z]),
          }),
          ["landmark_svm"],
        ),
      ]);
    } catch (e) {
      if (!detector.current) detectorLoading.current = null;
      if (valid())
        setError(
          e instanceof Error ? e.message : "Could not process the photo.",
        );
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <section
      id="photo-workspace"
      className="photo-workspace"
      aria-labelledby="photo-title"
    >
      <div className="photo-heading">
        <div>
          <p className="eyebrow">A DIFFERENT WAY TO EXPLORE</p>
          <h2 id="photo-title">One photo. Three perspectives.</h2>
          <p>Choose a hand-sign photo and let the image models take a look.</p>
        </div>
        <a href="#root" className="guide-button">
          Back to live ↑
        </a>
      </div>
      <div className="photo-layout">
        <div className="photo-upload panel">
          <div className="panel-heading">
            <h3>Your image</h3>
            <span className="small-label">JPEG · PNG · WEBP</span>
          </div>
          <div className="photo-preview">
            {preview ? (
              <img
                ref={image}
                src={preview}
                alt="Selected hand-sign photo"
                onError={() =>
                  setError("This image could not be opened. Try a JPEG or PNG.")
                }
              />
            ) : (
              <div>
                <span className="photo-placeholder" aria-hidden="true">
                  ▧
                </span>
                <h3>Bring a sign of your own.</h3>
                <p>A clear photo with one complete hand works best.</p>
              </div>
            )}
          </div>
          <div className="photo-actions">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Select a hand-sign image"
              onChange={(e) => {
                select(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              className="secondary"
              onClick={() => input.current?.click()}
            >
              Select image
            </button>
            <span className="photo-filename" title={name}>
              {name || "No image selected"}
            </span>
            <button
              className="primary"
              disabled={!preview || busy}
              onClick={() => void analyze()}
            >
              {busy ? "Recognizing…" : "Recognize sign"}
              <span aria-hidden="true">↗</span>
            </button>
          </div>
          <div className="photo-samples">
            <span className="small-label">Try a sample · training-set examples</span>
            {sampleIds.map((id) => (
              <button
                key={id}
                className="secondary"
                aria-label={`Try training-set sample ${characters[id]}`}
                onClick={() => void loadSample(id)}
              >
                <img src={`/references/${String(id).padStart(2, "0")}.jpg`} alt="" />
                <span lang="ne">{characters[id]}</span>
              </button>
            ))}
          </div>
          {error && (
            <p className="photo-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div
          className="photo-results"
          aria-label="Photo predictions"
          aria-live="polite"
        >
          {photoModels.map((model, i) => {
            const result = results[model.id],
              failed = failures[model.id];
            return (
              <article key={model.id} className="photo-result panel">
                <div className="photo-result-heading">
                  <span className="model-index">0{i + 1}</span>
                  <h3>
                    {model.name} <span>{model.variant}</span>
                  </h3>
                  <span className={`status-pill ${result ? "live" : ""}`}>
                    {result
                      ? "Complete"
                      : failed
                        ? "Unavailable"
                        : busy
                          ? "Processing"
                          : "Ready"}
                  </span>
                </div>
                <div className="photo-result-body">
                  <span className="photo-character" lang="ne">
                    {result?.character || "—"}
                  </span>
                  <dl>
                    <div>
                      <dt>
                        {model.id === "landmark_svm"
                          ? "Decision score"
                          : "Confidence"}
                      </dt>
                      <dd>{formatScore(result)}</dd>
                    </div>
                    <div>
                      <dt>Model time</dt>
                      <dd>
                        {result ? `${result.inference_ms.toFixed(0)} ms` : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>Round trip</dt>
                      <dd>
                        {result ? `${result.roundTrip.toFixed(0)} ms` : "—"}
                      </dd>
                    </div>
                  </dl>
                </div>
                {failed && <p className="photo-error">{failed}</p>}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
