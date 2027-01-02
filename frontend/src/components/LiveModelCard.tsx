import {
  characters,
  formatScore,
  type LivePrediction,
  type Model,
} from "../lib/models";

type Props = {
  model: Model;
  index: number;
  enabled: boolean;
  prediction: LivePrediction | undefined;
  status: string;
  failed: string | undefined;
  selected: number;
  guide: boolean;
  onToggle: (enabled: boolean) => void;
};

export default function LiveModelCard({
  model,
  index,
  enabled,
  prediction,
  status,
  failed,
  selected,
  guide,
  onToggle,
}: Props) {
  const current = !!prediction;
  const match = prediction?.class_id === selected;
  return (
    <article className={`model-card ${!enabled ? "disabled" : ""}`}>
      <div className="model-top">
        <span className="model-index">0{index + 1}</span>
        <label
          className="toggle"
          title={`Enable ${model.name} ${model.variant}`}
        >
          <input
            type="checkbox"
            role="switch"
            aria-label={`${model.name} ${model.variant}`}
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
          />
          <span />
        </label>
      </div>
      <h3>
        {model.name} <span>{model.variant}</span>
        {model.id === "mobilenet_stage1" && <span>Still-photo baseline</span>}
      </h3>
      <p className="model-input">{model.input}</p>
      <div className="model-output">
        <span lang="ne" className="prediction-letter">
          {prediction?.character || "—"}
        </span>
        <span className={`status-pill ${current ? "live" : ""}`}>{status}</span>
      </div>
      <div className="metric">
        <span>
          {model.id === "landmark_svm" ? "Decision score" : "Confidence"}
        </span>
        <strong>{formatScore(prediction)}</strong>
      </div>
      <div
        className={`confidence-track ${model.id === "landmark_svm" ? "margin-track" : ""}`}
      >
        <span
          style={{
            width:
              prediction?.score_type === "softmax"
                ? `${Math.max(0, Math.min(100, prediction.score * 100))}%`
                : "0%",
          }}
        />
      </div>
      <div className="timing">
        <span>
          Model{" "}
          <b>{prediction ? `${prediction.inference_ms.toFixed(0)} ms` : "—"}</b>
        </span>
        <span>
          Round trip{" "}
          <b>{prediction ? `${prediction.roundTrip.toFixed(0)} ms` : "—"}</b>
        </span>
      </div>
      {guide && (
        <div className={`match ${match ? "yes" : ""}`}>
          {match
            ? `✓ Matches ${characters[selected]}`
            : `Practicing ${characters[selected]}`}
        </div>
      )}
      {failed && enabled && (
        <p className="request-error" role="status">
          {failed}. Retrying with new input.
        </p>
      )}
      <details className="model-details">
        <summary>Model details</summary>
        <p>
          Target: up to {model.hz} predictions/sec. Actual rate depends on
          response time.
        </p>
        <dl>
          <div>
            <dt>Saved test accuracy</dt>
            <dd>{model.benchmark}</dd>
          </div>
          <div>
            <dt>Saved macro-F1</dt>
            <dd>{model.f1}</dd>
          </div>
        </dl>
        <p>{model.dataset}</p>
        <p>
          {model.id === "landmark_svm"
            ? "Decision scores are margins, not probabilities."
            : "Softmax confidence is uncalibrated."}{" "}
          Saved benchmarks are not live accuracy and are not all directly
          comparable.
        </p>
      </details>
    </article>
  );
}
