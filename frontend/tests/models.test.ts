import assert from "node:assert/strict";
import test from "node:test";
import { formatScore, fresh, type LivePrediction } from "../src/lib/models.ts";

const prediction: LivePrediction = {
  model: "mobilenet_stage1", class_id: 0, character: "क",
  score: 0.876, score_type: "softmax", inference_ms: 5,
  capturedAt: 1000, receivedAt: 1500, roundTrip: 500,
};

test("formatScore labels neural probabilities and SVM margins", () => {
  assert.equal(formatScore(undefined), "—");
  assert.equal(formatScore(prediction), "87.6%");
  assert.equal(formatScore({ ...prediction, score_type: "decision_score", score: 12.345 }), "12.35");
});

test("fresh uses capture time and the longer video window", () => {
  assert.ok(!fresh(undefined, 1000));
  assert.ok(fresh(prediction, 2999));
  assert.ok(!fresh(prediction, 3000));
  assert.ok(fresh({ ...prediction, model: "r2plus1d" }, 4499));
  assert.ok(!fresh({ ...prediction, model: "r2plus1d" }, 4500));
});
