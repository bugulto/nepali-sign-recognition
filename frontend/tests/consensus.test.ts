import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consensus,
  ids,
  type Enabled,
  type Predictions,
} from "../src/lib/models.ts";
const enabled = Object.fromEntries(ids.map((id) => [id, true])) as Enabled;
const sample = (votes: number[]): Predictions =>
  Object.fromEntries(
    ids.map((id, i) => [
      id,
      {
        model: id,
        class_id: votes[i],
        character: "क",
        score: 0.9,
        score_type: "softmax",
        inference_ms: 10,
        capturedAt: 1000,
        receivedAt: 1050,
        roundTrip: 50,
      },
    ]),
  );
test("requires at least three agreeing classes", () => {
  assert.equal(consensus(sample([0, 0, 0, 1]), enabled, 1200).character, "क");
  assert.equal(
    consensus(sample([0, 0, 1, 1]), enabled, 1200).text,
    "Uncertain",
  );
  assert.equal(
    consensus(sample([0, 0, 1, 2]), enabled, 1200).text,
    "Uncertain",
  );
});
test("does not vote on stale, incomplete or disabled predictions", () => {
  assert.equal(consensus(sample([0, 0, 0, 0]), enabled, 5000).character, "");
  const partial = sample([0, 0, 0, 0]);
  delete partial.r2plus1d;
  assert.equal(consensus(partial, enabled, 1200).character, "");
  assert.equal(
    consensus(sample([0, 0, 0, 0]), { ...enabled, landmark_svm: false }, 1200)
      .text,
    "Individual mode",
  );
});
