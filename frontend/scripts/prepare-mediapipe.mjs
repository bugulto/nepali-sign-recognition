import { cp, mkdir, access, writeFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public/mediapipe");
await mkdir(out, { recursive: true });
const wasm = path.join(root, "node_modules/@mediapipe/tasks-vision/wasm");
await mkdir(path.join(out, "wasm"), { recursive: true });
for (const name of await readdir(wasm)) {
  if (name.startsWith("vision_"))
    await cp(path.join(wasm, name), path.join(out, "wasm", name));
}
const model = path.join(out, "hand_landmarker.task");
try {
  await access(model);
} catch {
  const response = await fetch(
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  );
  if (!response.ok)
    throw new Error(`MediaPipe model download failed: ${response.status}`);
  await writeFile(model, new Uint8Array(await response.arrayBuffer()));
}
console.log("MediaPipe assets ready in public/mediapipe.");
