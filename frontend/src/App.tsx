import { useState } from "react";
import PhotoWorkspace from "./components/PhotoWorkspace";
import LetterGrid from "./components/LetterGrid";
import LiveModelCard from "./components/LiveModelCard";
import { useRecognition } from "./hooks/useRecognition";
import {
  characters,
  // consensus, // Combined prediction is temporarily hidden.
  fresh,
  ids,
  models,
  type Enabled,
} from "./lib/models";

function Mark({ small = false }: { small?: boolean }) {
  return (
    <svg
      width={small ? 24 : 36}
      height={small ? 24 : 36}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="currentColor" />
      <path
        d="M12 23V12m4 11V9m4 14V11m4 12v-7M12 19l-3-3c-2-1-3 1-2 3l5 8c2 3 10 2 12-2v-6"
        stroke="#f7f7ef"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export default function App() {
  const [enabled, setEnabled] = useState<Enabled>(
    Object.fromEntries(ids.map((id) => [id, true])) as Enabled,
  );
  const [overlay, setOverlay] = useState(true);
  const [selected, setSelected] = useState(0);
  const live = useRecognition(enabled, overlay);
  // const combined = consensus(live.predictions, enabled, live.now);
  const [guide, setGuide] = useState(true);
  const enabledCount = ids.filter((id) => enabled[id]).length;
  return (
    <>
      <div className="app-shell">
        <header className="masthead">
          <a className="brand" href="/" aria-label="Sanket home">
            <Mark />
            <span>
              Sanket
              <span className="brand-nepali" lang="ne">
                सङ्केत
              </span>
            </span>
          </a>
          <span className="brand-description">
            NEPALI SIGN LANGUAGE RECOGNITION
          </span>
          <div className="service">
            <span className={`dot ${live.connection}`} />
            {live.connection === "ready"
              ? "Models connected"
              : live.connection === "connecting"
                ? "Connecting to models…"
                : "Service unavailable"}
            {live.connection === "error" && (
              <button
                className="text-button"
                onClick={() => void live.connect()}
              >
                Retry
              </button>
            )}
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <p className="eyebrow">THE LIVE WORKSPACE</p>
              <h1>A language in your hands.</h1>
              <p className="intro">
                Explore Nepali consonants. Make a sign and see four models
                interpret it.
              </p>
            </div>
            <button
              className={`guide-button ${guide ? "chosen" : ""}`}
              aria-pressed={guide}
              onClick={() => setGuide(!guide)}
            >
              <span aria-hidden="true">◫</span> Practice guide
            </button>
          </div>
          {live.connection === "error" && (
            <div className="notice" role="alert">
              The recognition service could not be reached. Check your
              connection or retry above. Camera and practice references still
              work.
            </div>
          )}
          <div className={`workspace ${guide ? "" : "without-guide"}`}>
            <section className="camera-panel panel" aria-label="Live camera">
              <div className="panel-heading">
                <h2>
                  <span className={`dot ${live.running ? "ready" : ""}`} /> Live
                  camera
                </h2>
                <span className="small-label">
                  {live.running ? "LIVE" : "CAMERA OFF"}
                </span>
              </div>
              <div className="camera-stage">
                <video
                  ref={live.video}
                  playsInline
                  muted
                  aria-label="Unmirrored camera preview"
                  className={live.running ? "visible" : ""}
                />
                <canvas ref={live.canvas} aria-hidden="true" />
                {!live.running && (
                  <div className="camera-empty">
                    <div className="camera-symbol">
                      <Mark />
                    </div>
                    <h3>Your hands do the talking.</h3>
                    <p>
                      Start your camera to recognize a sign.
                      <br />
                      Use one hand in a well-lit space.
                    </p>
                    <button
                      className="primary"
                      onClick={() => void live.start()}
                      disabled={live.starting}
                    >
                      {live.starting ? "Preparing camera…" : "Start camera"}
                      <span aria-hidden="true">↗</span>
                    </button>
                    <span className="privacy-note">
                      No video is recorded or saved.
                    </span>
                  </div>
                )}
                {live.running && (
                  <>
                    <div
                      className={`camera-status ${live.hand ? "detected" : ""}`}
                    >
                      <span className="dot" />
                      {live.hand ? "Hand detected" : "Show one hand"}
                    </div>
                    <div className="camera-caption">UNMIRRORED VIEW</div>
                  </>
                )}
              </div>
              <div className="camera-controls">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={overlay}
                    onChange={(e) => setOverlay(e.target.checked)}
                  />{" "}
                  Show hand landmarks
                </label>
                <button
                  className="secondary"
                  onClick={() =>
                    live.running ? live.stop() : void live.start()
                  }
                  disabled={live.starting}
                >
                  {live.starting
                    ? "Starting…"
                    : live.running
                      ? "Stop camera"
                      : "Start camera"}
                </button>
              </div>
              {live.error && (
                <p className="inline-error" role="alert">
                  {live.error}
                </p>
              )}
              <div className="capture-note">
                <span>01 — Keep your whole hand in frame.</span>
                <span>
                  {live.running
                    ? `Capture: ${live.captureRate.toFixed(1)} fps · target 8 fps`
                    : "02 — Hold each sign steady."}
                </span>
              </div>
            </section>
            {guide && (
              <aside
                className="practice-panel panel"
                aria-label="Practice a sign"
              >
                <div className="panel-heading">
                  <h2>Practice a sign</h2>
                  <span className="small-label">36 CONSONANTS</span>
                </div>
                <div className="reference">
                  <img
                    src={`/references/${String(selected).padStart(2, "0")}.jpg`}
                    alt={`Reference hand pose for ${characters[selected]}`}
                  />
                  <span className="reference-letter" lang="ne">
                    {characters[selected]}
                  </span>
                </div>
                <div className="practice-content">
                  <label className="select-label" htmlFor="letter">
                    Choose a consonant
                  </label>
                  <select
                    id="letter"
                    value={selected}
                    onChange={(e) => setSelected(Number(e.target.value))}
                  >
                    {characters.map((ch, i) => (
                      <option key={i} value={i}>
                        {ch} · {String(i + 1).padStart(2, "0")} / 36
                      </option>
                    ))}
                  </select>
                  <LetterGrid selected={selected} onSelect={setSelected} />
                  <p className="practice-note">
                    Match the hand shape, then hold it steady. The selected
                    letter never influences predictions.
                  </p>
                </div>
              </aside>
            )}
          </div>
          <section
            className="results-section"
            aria-labelledby="results-heading"
          >
            <div className="section-heading">
              <div>
                <p className="eyebrow">FOUR PERSPECTIVES, ONE SIGN</p>
                <h2 id="results-heading">Live recognition</h2>
              </div>
              <span className="small-label">
                {enabledCount} OF 4 MODELS ENABLED
              </span>
            </div>
            {/* Combined prediction temporarily hidden.
          <div className="consensus-panel" aria-live="polite">
            <div className="consensus-letter" lang="ne">
              {live.running && live.hand && combined.character
                ? combined.character
                : "—"}
            </div>
            <div>
              <span className="eyebrow">COMBINED PREDICTION</span>
              <h3>
                {!live.running
                  ? "Ready when you are"
                  : !live.hand
                    ? "Waiting for your hand"
                    : combined.text}
              </h3>
              <p>
                {!live.running
                  ? "Start the camera to see a live result."
                  : !live.hand
                    ? "Show one complete hand to begin."
                    : combined.detail}
              </p>
            </div>
            <div className="consensus-method">
              3-of-4 agreement
              <span>Fresh results only · no confidence averaging</span>
            </div>
          </div>
          */}
            <div className="model-grid">
              {models.map((model, index) => {
                const prediction = live.predictions[model.id];
                const current =
                  live.running &&
                  live.hand &&
                  enabled[model.id] &&
                  fresh(prediction, live.now);
                const key = model.id.startsWith("mobilenet")
                  ? "image"
                  : model.id === "r2plus1d"
                    ? "video"
                    : "landmarks";
                const failed = live.errors[key];
                const requiredFrames =
                  model.id === "r2plus1d"
                    ? 16
                    : model.id.startsWith("mobilenet")
                      ? 4
                      : 0;
                const status = !enabled[model.id]
                  ? "Disabled"
                  : !live.running
                    ? "Camera off"
                    : !live.hand
                      ? "Waiting for hand"
                      : failed
                        ? "Connection issue"
                        : current
                          ? "Live"
                          : live.buffer < requiredFrames
                            ? `Buffering ${live.buffer}/${requiredFrames}`
                            : "Waiting for result";
                return (
                  <LiveModelCard
                    key={model.id}
                    model={model}
                    index={index}
                    enabled={enabled[model.id]}
                    prediction={current ? prediction : undefined}
                    status={status}
                    failed={failed}
                    selected={selected}
                    guide={guide}
                    onToggle={(checked) =>
                      setEnabled((previous) => ({
                        ...previous,
                        [model.id]: checked,
                      }))
                    }
                  />
                );
              })}
            </div>
            <p className="results-note">
              Predictions are suggestions, not a judgement of your signing. If
              models disagree, try a steadier pose or clearer lighting.
            </p>
          </section>
        </main>
        <footer>
          <span>
            <Mark small /> Sanket <span className="footer-divider">/</span> A
            space to explore Nepali signs.
          </span>
          <a className="photo-jump" href="#photo-workspace" onClick={live.stop}>
            Try a photo ↓
          </a>
          <span>36 consonants · COMP 493</span>
        </footer>
      </div>
      <PhotoWorkspace onAnalyze={live.stop} />
    </>
  );
}
