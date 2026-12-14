import { useEffect, useRef, useState } from "react";
import {
  DrawingUtils,
  FilesetResolver,
  HandLandmarker,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import { request } from "../lib/api";
import {
  type Enabled,
  type ModelId,
  type Prediction,
  type Predictions,
} from "../lib/models";

type Frame = { blob: Blob; time: number };
type Point = NormalizedLandmark;

export function useRecognition(enabled: Enabled, overlay: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [hand, setHand] = useState(false);
  const [buffer, setBuffer] = useState(0);
  const [captureRate, setCaptureRate] = useState(0);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [predictions, setPredictions] = useState<Predictions>({});
  const [connection, setConnection] = useState<
    "connecting" | "ready" | "error"
  >("connecting");
  const [now, setNow] = useState(performance.now());
  const detector = useRef<HandLandmarker | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const generation = useRef(0);
  const active = useRef(false);
  const startingRef = useRef(false);
  const mounted = useRef(true);
  const enabledRef = useRef(enabled);
  const overlayRef = useRef(overlay);
  const controllers = useRef(new Set<AbortController>());
  const healthController = useRef<AbortController | null>(null);
  const settingsVersion = JSON.stringify(enabled);

  async function connect() {
    healthController.current?.abort();
    const controller = new AbortController();
    healthController.current = controller;
    setConnection("connecting");
    try {
      const data = await request("/health", {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(90000),
        ]),
      });
      if (!controller.signal.aborted && mounted.current)
        setConnection(data.models_loaded === 4 ? "ready" : "error");
    } catch {
      if (!controller.signal.aborted && mounted.current) setConnection("error");
    }
  }
  function clear() {
    generation.current++;
    controllers.current.forEach((c) => c.abort());
    controllers.current.clear();
    setPredictions({});
    setErrors({});
    setHand(false);
    setBuffer(0);
    setCaptureRate(0);
  }
  function stop() {
    active.current = false;
    startingRef.current = false;
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    clear();
    setRunning(false);
    setStarting(false);
    const ctx = canvas.current?.getContext("2d");
    if (ctx && canvas.current)
      ctx.clearRect(0, 0, canvas.current.width, canvas.current.height);
  }
  useEffect(() => {
    enabledRef.current = enabled;
    clear();
  }, [settingsVersion]);
  useEffect(() => {
    overlayRef.current = overlay;
  }, [overlay]);
  useEffect(() => {
    mounted.current = true;
    void connect();
    const timer = window.setInterval(() => setNow(performance.now()), 200);
    const visibility = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      mounted.current = false;
      healthController.current?.abort();
      stop();
      detector.current?.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  async function start() {
    if (startingRef.current || active.current) return;
    startingRef.current = true;
    setStarting(true);
    setError("");
    const attempt = generation.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("Camera access requires HTTPS or localhost.");
      if (!detector.current) {
        const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
        const options = {
          runningMode: "VIDEO" as const,
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.6,
        };
        // Software-rendered WebGL can be much slower than CPU WASM.
        const probe = document.createElement("canvas").getContext("webgl2");
        const info = probe?.getExtension("WEBGL_debug_renderer_info");
        const renderer = info
          ? String(probe!.getParameter(info.UNMASKED_RENDERER_WEBGL))
          : "software";
        const hardwareGpu =
          !!probe && !/swiftshader|llvmpipe|software/i.test(renderer);
        probe?.getExtension("WEBGL_lose_context")?.loseContext();
        try {
          detector.current = await HandLandmarker.createFromOptions(vision, {
            ...options,
            baseOptions: {
              modelAssetPath: "/mediapipe/hand_landmarker.task",
              delegate: hardwareGpu ? "GPU" : "CPU",
            },
          });
        } catch {
          detector.current = await HandLandmarker.createFromOptions(vision, {
            ...options,
            baseOptions: {
              modelAssetPath: "/mediapipe/hand_landmarker.task",
              delegate: "CPU",
            },
          });
        }
      }
      if (!mounted.current || attempt !== generation.current) return;
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      if (!mounted.current || attempt !== generation.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const v = video.current!;
      v.srcObject = media;
      await v.play();
      if (!mounted.current || attempt !== generation.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      media.getVideoTracks()[0].onended = () => {
        stop();
        setError("The camera disconnected. Reconnect it and try again.");
      };
      active.current = true;
      setRunning(true);
      loop();
    } catch (e) {
      stop();
      setError(e instanceof Error ? e.message : "Could not start the camera.");
    } finally {
      startingRef.current = false;
      if (mounted.current) setStarting(false);
    }
  }

  function loop() {
    let lastVideoTime = -1,
      lastDetect = 0,
      lastCrop = 0,
      lastHandSeen = 0,
      lastImageFrame = -1,
      localGeneration = generation.current;
    let frames: Frame[] = [],
      latest: Frame | undefined,
      points: Point[] = [];
    let found = false;
    const busy: Record<string, boolean> = {};
    const last: Record<string, number> = {};
    const crop = document.createElement("canvas");
    crop.width = crop.height = 224;
    const cropCtx = crop.getContext("2d")!;
    const tracking = document.createElement("canvas");
    const trackingCtx = tracking.getContext("2d")!;
    const dispatch = (
      key: string,
      time: number,
      interval: number,
      path: string,
      body: FormData | string,
      capturedAt: number,
    ) => {
      if (busy[key] || time - (last[key] || 0) < interval) return;
      busy[key] = true;
      last[key] = time;
      const epoch = generation.current;
      const controller = new AbortController();
      controllers.current.add(controller);
      const requestId = `${epoch}-${key}-${time.toFixed(1)}`;
      if (body instanceof FormData) body.set("request_id", requestId);
      else
        body = JSON.stringify({ ...JSON.parse(body), request_id: requestId });
      const sent = performance.now();
      void request(path, {
        method: "POST",
        body,
        ...(typeof body === "string"
          ? { headers: { "Content-Type": "application/json" } }
          : {}),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      })
        .then((data) => {
          if (
            !active.current ||
            epoch !== generation.current ||
            data.request_id !== requestId
          )
            return;
          const receivedAt = performance.now();
          setPredictions((previous) => {
            const next = { ...previous };
            for (const result of data.results as Prediction[]) {
              if (enabledRef.current[result.model])
                next[result.model] = {
                  ...result,
                  capturedAt,
                  receivedAt,
                  roundTrip: receivedAt - sent,
                };
            }
            return next;
          });
          setErrors((previous) => ({ ...previous, [key]: "" }));
        })
        .catch((e) => {
          if (
            active.current &&
            epoch === generation.current &&
            !controller.signal.aborted
          )
            setErrors((previous) => ({
              ...previous,
              [key]: e instanceof Error ? e.message : "Request failed",
            }));
        })
        .finally(() => {
          busy[key] = false;
          controllers.current.delete(controller);
        });
    };
    const tick = (time: number) => {
      if (!active.current) return;
      try {
        if (localGeneration !== generation.current) {
          localGeneration = generation.current;
          frames = [];
          latest = undefined;
          points = [];
          found = false;
        }
        const v = video.current!,
          c = canvas.current!;
        if (
          v.readyState >= 2 &&
          v.currentTime !== lastVideoTime &&
          time - lastDetect >= 50
        ) {
          lastVideoTime = v.currentTime;
          lastDetect = time;
          if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
          }
          const ctx = c.getContext("2d")!;
          ctx.clearRect(0, 0, c.width, c.height);
          // Smaller tracking input keeps normalized landmarks in the same coordinate system.
          const width = Math.min(320, v.videoWidth);
          const height = Math.round((width * v.videoHeight) / v.videoWidth);
          if (tracking.width !== width || tracking.height !== height) {
            tracking.width = width;
            tracking.height = height;
          }
          trackingCtx.drawImage(v, 0, 0, width, height);
          const detection = detector.current!.detectForVideo(tracking, time);
          const valid = detection.landmarks.length === 1;
          if (!valid) {
            // Allow a brief tracking dropout, but suppress requests immediately.
            if (time - lastHandSeen > 250) {
              if (latest || frames.length) {
                clear();
                localGeneration = generation.current;
              }
              latest = undefined;
              frames = [];
              setBuffer(0);
            }
            found = false;
            points = [];
            setHand(false);
            if (detection.landmarks.length > 1)
              setError("Keep just one hand in view.");
            else setError("");
          } else {
            found = true;
            lastHandSeen = time;
            points = detection.landmarks[0];
            setHand(true);
            setError("");
            if (overlayRef.current) {
              const drawing = new DrawingUtils(ctx);
              drawing.drawConnectors(points, HandLandmarker.HAND_CONNECTIONS, {
                color: "#5fe0bd",
                lineWidth: 2,
              });
              drawing.drawLandmarks(points, {
                color: "#fff",
                fillColor: "#137564",
                radius: 3,
              });
            }
            if (time - lastCrop >= 125) {
              lastCrop = time - ((time - lastCrop) % 125);
              const xs = points.map((p) => p.x * v.videoWidth),
                ys = points.map((p) => p.y * v.videoHeight);
              const size =
                Math.max(
                  Math.max(...xs) - Math.min(...xs),
                  Math.max(...ys) - Math.min(...ys),
                ) * 1.45;
              const x = (Math.max(...xs) + Math.min(...xs) - size) / 2,
                y = (Math.max(...ys) + Math.min(...ys) - size) / 2;
              cropCtx.fillStyle = "#808080";
              cropCtx.fillRect(0, 0, 224, 224);
              // Preserve square ROI and its padding at camera boundaries.
              const sx = Math.max(0, x),
                sy = Math.max(0, y),
                sw = Math.min(v.videoWidth, x + size) - sx,
                sh = Math.min(v.videoHeight, y + size) - sy;
              if (size > 0 && sw > 0 && sh > 0) {
                cropCtx.drawImage(
                  v,
                  sx,
                  sy,
                  sw,
                  sh,
                  ((sx - x) / size) * 224,
                  ((sy - y) / size) * 224,
                  (sw / size) * 224,
                  (sh / size) * 224,
                );
                const capturedAt = performance.now();
                // toBlob can wait for browser idle time behind synchronous tracking.
                // A tiny 224px synchronous JPEG avoids starving the frame buffer.
                const data = atob(
                  crop.toDataURL("image/jpeg", 0.9).split(",")[1],
                );
                const bytes = Uint8Array.from(data, (char) =>
                  char.charCodeAt(0),
                );
                latest = {
                  blob: new Blob([bytes], { type: "image/jpeg" }),
                  time: capturedAt,
                };
                frames = [...frames, latest].slice(-16);
                setBuffer(frames.length);
                if (frames.length > 1) {
                  setCaptureRate(
                    Math.round(
                      ((frames.length - 1) * 10000) /
                        (capturedAt - frames[0].time),
                    ) / 10,
                  );
                }
              }
            }
          }
        }
        const on = enabledRef.current;
        if (found && latest && time - latest.time < 2000) {
          const names = (
            ["mobilenet_stage1", "mobilenet_stage2"] as ModelId[]
          ).filter((id) => on[id]);
          if (
            names.length && frames.length >= 4 && !busy.image &&
            time - (last.image || 0) >= 200 && latest.time > lastImageFrame
          ) {
            const body = new FormData();
            frames.slice(-4).forEach((frame, i) =>
              body.append("frames", frame.blob, `${i}.jpg`),
            );
            names.forEach((id) => body.append("models", id));
            lastImageFrame = latest.time;
            dispatch("image", time, 200, "/predict/image", body, latest.time);
          }
          if (on.landmark_svm)
            dispatch(
              "landmarks",
              time,
              100,
              "/predict/landmarks",
              JSON.stringify({ landmarks: points.map((p) => [p.x, p.y, p.z]) }),
              lastDetect,
            );
          if (on.r2plus1d && frames.length === 16) {
            const body = new FormData();
            frames.forEach((f, i) => body.append("frames", f.blob, `${i}.jpg`));
            body.append(
              "timestamps_ms",
              JSON.stringify(frames.map((f) => f.time)),
            );
            dispatch(
              "video",
              time,
              1000,
              "/predict/video",
              body,
              frames[15].time,
            );
          }
        }
        raf.current = requestAnimationFrame(tick);
      } catch (e) {
        stop();
        setError(e instanceof Error ? e.message : "Hand tracking failed.");
      }
    };
    raf.current = requestAnimationFrame(tick);
  }
  return {
    video,
    canvas,
    running,
    starting,
    start,
    stop,
    hand,
    buffer,
    captureRate,
    error,
    errors,
    predictions,
    connection,
    connect,
    now,
  };
}
