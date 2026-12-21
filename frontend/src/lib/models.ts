export const ids = [
  "mobilenet_stage1",
  "mobilenet_stage2",
  "landmark_svm",
  "r2plus1d",
] as const;
export type ModelId = (typeof ids)[number];
export type Enabled = Record<ModelId, boolean>;
export const models = [
  {
    id: ids[0],
    name: "MobileNet",
    variant: "Stage 1",
    input: "4-frame probability average",
    hz: 5,
    benchmark: "99.96%",
    f1: "99.96%",
    dataset:
      "Still-image test split · 5,334 images; signer independence unknown.",
  },
  {
    id: ids[1],
    name: "MobileNet",
    variant: "Stage 2",
    input: "4-frame probability average",
    hz: 5,
    benchmark: "72.22%",
    f1: "64.54%",
    dataset:
      "NSL23 · 36 test clips; historical 16-frame probability averaging.",
  },
  {
    id: ids[2],
    name: "Landmark SVM",
    variant: "RBF",
    input: "21 hand landmarks",
    hz: 10,
    benchmark: "81.12%",
    f1: "79.90%",
    dataset: "NSL37 · 143 test landmark samples; a separate benchmark.",
  },
  {
    id: ids[3],
    name: "R(2+1)D",
    variant: "18",
    input: "16-frame sequence",
    hz: 1,
    benchmark: "83.33%",
    f1: "78.24%",
    dataset: "NSL23 · 36 test clips; historical notebook result.",
  },
];
export type Model = (typeof models)[number];

export const characters = [
  "क",
  "ख",
  "ग",
  "घ",
  "ङ",
  "च",
  "छ",
  "ज",
  "झ",
  "ञ",
  "ट",
  "ठ",
  "ड",
  "ढ",
  "ण",
  "त",
  "थ",
  "द",
  "ध",
  "न",
  "प",
  "फ",
  "ब",
  "भ",
  "म",
  "य",
  "र",
  "ल",
  "व",
  "श",
  "ष",
  "स",
  "ह",
  "क्ष",
  "त्र",
  "ज्ञ",
];
export type Prediction = {
  model: ModelId;
  class_id: number;
  character: string;
  score: number;
  score_type: "softmax" | "decision_score";
  inference_ms: number;
};
export type LivePrediction = Prediction & {
  capturedAt: number;
  receivedAt: number;
  roundTrip: number;
};
export type PredictionResponse = { request_id: string; results: Prediction[] };
export type Predictions = Partial<Record<ModelId, LivePrediction>>;
export function formatScore(prediction: Prediction | undefined) {
  if (!prediction) return "—";
  return prediction.score_type === "softmax"
    ? `${(prediction.score * 100).toFixed(1)}%`
    : prediction.score.toFixed(2);
}
export const fresh = (p: LivePrediction | undefined, now: number) =>
  p && now - p.capturedAt < (p.model === "r2plus1d" ? 3500 : 2000);
export function consensus(
  predictions: Predictions,
  enabled: Enabled,
  now: number,
) {
  if (!ids.every((id) => enabled[id]))
    return {
      text: "Individual mode",
      detail: "Enable all four models for a combined result.",
      character: "",
    };
  const values = ids.map((id) => predictions[id]);
  if (!values.every((p) => fresh(p, now)))
    return {
      text: "Waiting for results",
      detail: "A fresh prediction from each model is needed.",
      character: "",
    };
  const votes = new Map<number, number>();
  values.forEach((p) =>
    votes.set(p!.class_id, (votes.get(p!.class_id) || 0) + 1),
  );
  const [id, count] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
  return count >= 3
    ? {
        text: "Models agree",
        detail: `${count} of 4 models predict this sign.`,
        character: characters[id],
      }
    : {
        text: "Uncertain",
        detail: "Fewer than three models agree. Hold the sign steady.",
        character: "",
      };
}
