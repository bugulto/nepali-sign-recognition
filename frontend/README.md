# Sanket frontend

React, TypeScript and Vite. Four live classifiers, browser MediaPipe hand
tracking, an optional landmark overlay, and a local 36-consonant practice guide.
No history, text builder, recording, database or login.

## Run

Use Node 22.22 or newer:

```bash
npm ci
cp .env.example .env.local  # only if .env.local does not already exist
npm run dev
```

Open http://localhost:5173. Allow camera access when you press Start camera.
Use HTTPS on a hosted site; localhost is allowed for development. The configured
API is `https://lamichhaneprabal--nepali-sign-recognition-api.us-east.modal.run`.
Change `VITE_API_BASE_URL` in `.env.local` and restart Vite to change it.

`npm ci` copies MediaPipe WASM and downloads the official hand detector to
`public/mediapipe`. These generated assets are ignored by Git, but included
in the production build. If setup is interrupted, run `npm run assets`.
Recognition assets are served from your frontend, rather than a runtime CDN.
Fonts load from Google Fonts with local system fallbacks.

```bash
npm run build
npm run preview
npm test
```

Deploy `dist/` to a static host with build command `npm ci && npm run build`.
Set `VITE_API_BASE_URL` before building. Add the exact hosted frontend origin
(no trailing slash) to backend `ALLOWED_ORIGINS` and redeploy Modal. Local
origins localhost:5173 and 127.0.0.1:5173 are already in the backend defaults.
Vite uses strict port 5173 to avoid silently starting on an unapproved origin.

## Behavior

- Start with all models enabled; toggles control actual requests. Turning off
  either MobileNet removes it from the shared image request; disabled SVM or
  video models receive no requests. Changing toggles clears prior results and
  refills the video buffer. The selected practice letter stays in React.
- Camera preview and inference pixels are unmirrored. Use one complete hand,
  ideally your right hand, in good light. Two visible hands suspend prediction.
- Tracking prefers a hardware GPU, with CPU fallback; software-rendered
  WebGL (such as SwiftShader) uses CPU directly. Detection uses an aspect-
  preserving input up to 320 px wide; hand crops still use the original video.
  The camera footer shows the measured frame capture rate.
- Landmarks use MediaPipe normalized image xyz coordinates. A padded square
  hand ROI is encoded as JPEG 224×224 for image and video endpoints.
- Both MobileNets receive the same rolling four latest crops. The backend
  averages frame softmax probabilities before selecting the class. Initial
  warmup is four frames; windows overlap and are cleared with hand loss.
  Only a newly captured window is sent, with one image request in flight.
- Initial request targets: image endpoint 5/sec, landmarks 10/sec, video 1/sec.
  MediaPipe detects at up to 20/sec; the crop buffer samples at up to 8/sec.
  Each endpoint has one request in flight, no queued backlog, and a 15-second
  timeout. Actual rates depend on device speed, network latency and Modal.
- R(2+1)D receives exactly 16 chronological frames and capture timestamps.
  At the target sampling rate its rolling window spans about two seconds.
  Slower devices take longer to fill that window; frames are not duplicated
  to manufacture a rate. No video request is sent before the buffer fills.
- On sustained hand loss (250 ms), camera stop, model toggles or page hiding, prior requests are
  cancelled and results/buffer invalidated. A brief tracking dropout pauses
  requests immediately, without resetting an otherwise continuous clip. A hidden tab stops the camera;
  restart it when returning. No frames are stored by this frontend.
- Combined prediction is temporarily commented out at the user's request.
  Its agreement helper and existing tests are retained for later use.
- Image/SVM results expire two seconds after their source input; clip results
  expire after 3.5 seconds. This is simple freshness gating, not a calibrated
  temporal ensemble or a guarantee that the user held one gesture throughout.
- Confidence is uncalibrated neural softmax; SVM shows its raw decision score.
  Model time is reported by the backend. Round-trip time is measured in the
  browser, including the network. Saved accuracy/F1 appear only in Model
  details with their dataset context; they are not live accuracy.

Reference provenance and credits: `public/references/attribution.md`.
Functional verification and deployment limits: `VERIFICATION.md`.

## Photo recognition

Scroll below the live workspace or click Try a photo. Select JPEG, PNG or
WebP (up to 10 MB), preview it and click Recognize sign. This pauses the live
camera and shows MobileNet Stage 1, Stage 2 and SVM results vertically.
MediaPipe runs locally in IMAGE mode, requires exactly one visible hand,
and extracts normalized image landmarks plus a padded 224×224 crop. The
original upload stays local. Only the crop and landmarks reach the API.

The existing four-frame image endpoint receives four identical copies of
the static crop. Averaging identical probability vectors equals single-photo
inference; this does not provide temporal information or averaging gains.
The SVM uses the original image's normalized landmarks. R(2+1)D is omitted
because a single photo does not provide a video sequence. No backend changes
or additional deployment are needed beyond the four-frame API already built.

Selecting another file cancels pending requests and clears results. Individual
endpoint failures do not hide successful results from the other endpoint.
Photo results are independent of live model toggles and practice selection.

## Code layout

- `src/App.tsx`: live workspace, camera controls and practice guide.
- `src/components/LiveModelCard.tsx`: one live model result and its details.
- `src/components/PhotoWorkspace.tsx`: image selection and photo recognition.
- `src/components/LetterGrid.tsx`: responsive consonant selector.
- `src/hooks/useRecognition.ts`: camera, tracking, frame buffer and requests.
- `src/lib/handCrop.ts`: shared live/photo crop and JPEG encoding.
- `src/lib/models.ts`: class mapping, model metadata, result types and scores.
- `src/lib/api.ts`: API URL and typed request helper.
- `src/styles.css`: shared styles and responsive layouts.

The build checks strict TypeScript types and unused declarations.
