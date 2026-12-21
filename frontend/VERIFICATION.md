# Frontend verification

Verified using Node 22.22.2 and headless Chrome on 2026-12-20.

- TypeScript checking and Vite production build passed.
- Consensus tests passed for 3-of-4 agreement, tied/split votes, stale results,
  incomplete results and disabled models.
- Desktop (1440 px) and mobile (390 px) layouts were rendered and visually
  inspected. Four model cards, practice selection, guide visibility and model
  toggles worked. No horizontal overflow at 390 px; no page JavaScript errors.
- Actual locally served MediaPipe WASM and detector weights ran against a
  simulated camera displaying a real reference image. No physical webcam was
  accessed. All three prediction endpoint types received requests. Video
  requests contained exactly 16 chronological frames and timestamps; landmark
  requests contained 21 xyz points.
- With mocked API predictions, all four cards displayed live results and a
  4-of-4 combined prediction appeared. Disabling a model switched to individual
  mode. Hand loss stopped prediction requests and camera stop reset the UI.
- Brief tracking dropouts suppress new requests immediately; sustained loss
  over 250 ms clears requests, results and the clip buffer. This prevents a
  single missed detection from repeatedly resetting the video window.
- The generated MediaPipe assets and the existing 36 reference images are
  included in the production output; no neural classifier weights are bundled.

## Deployment check still required

The configured Modal `/health` endpoint did not respond to a 90-second request
or a separate 20-second retry from this environment. Its live availability,
CORS responses and real cloud predictions could not be verified here. Check
Modal worker logs and `/health` before relying on live model results. The UI
shows a service error and Retry when its health check times out.

Mocked prediction checks establish the frontend flow, not deployed model
accuracy or throughput. A physical webcam session, real MediaPipe landmark
compatibility and warmed cloud round-trip rates remain integration checks.

Update 2026-12-21: Modal startup logs identified an eager local-path fallback
that raised IndexError in `/backend/app/inference.py` even with MODEL_DIR set.
The backend source now honors MODEL_DIR first. Redeploy the backend to apply
the fix; the preceding timeout observations describe the earlier deployment.

## Buffering performance fix — 2026-12-21

The original loop reproduced a 23.271-second delay to the first combined
result using the same simulated hand video and mocked responses. The updated
loop reached that result in 3.323 seconds, reporting 7.9 capture fps. This
includes browser detector startup; it is not a cloud latency benchmark.

Changed tracking to prefer hardware GPU with CPU fallback, skip software
WebGL renderers, and use a 320-pixel tracking input. Replaced idle-scheduled
canvas.toBlob with a small synchronous 224-pixel JPEG export so detection
cannot starve the buffer encoder. Original-resolution video still supplies
the crop; the recognition models and their required 16 frames are unchanged.

Production build passed. Simulated-camera checks again verified all four
live cards, exactly 16 video frames, combined display, hand-loss request
suppression and camera stop, with no page errors. Hardware GPU performance
and physical webcam throughput remain device-dependent.

## Compact desktop layout

Converted desktop layout to a viewport-height workspace, with a smaller header,
side-by-side reference/letter guide, compact model cards and overlaying model
details. All 36 letters remain selectable; the redundant dropdown stays on
mobile. Browser checks passed without page overflow at 1280×650, 1280×680,
1280×720, 1366×768, 1440×900 and 1920×1080. Checks also verified guide controls
were not clipped, model details open without increasing page height, and
guide visibility toggling. Small/mobile screens retain the readable stacked
layout rather than clipping content. Inference behavior is unchanged.

## Four-frame MobileNet requests

Frontend now waits for four captures, posts the latest four to `/predict/image`
and sends a new request only for a newly captured window. Both model toggles
and the one-request-in-flight limit remain in place. Existing hand-loss,
camera-stop and toggle invalidation also clear this shared frame buffer.
Cards show a four-frame warmup and describe probability averaging. TypeScript
and production build passed. Backend verification covers the exact aggregation
against real checkpoints; live cloud behavior needs the updated deployment.

## Photo workspace

Production build passes. Headless Chrome with actual MediaPipe IMAGE-mode
detection and mocked API responses verified selecting a real training photo,
preview, a four-copy crop batch, 21 landmarks and all three result cards.
New selections cleared results. A blank image was rejected locally without
API upload; unsupported file types were rejected. The photo section fits
390-pixel mobile width without horizontal overflow; no page errors occurred.
Desktop layout was visually inspected. These checks do not establish live
cloud accuracy; API responses were mocked.

## Frontend cleanup — 2026-12-21

Extracted LiveModelCard from the page and shared the hand-crop/JPEG helper
between live and photo recognition. Shared score formatting and explicit API
response types replace duplicate formatting and response casts. Removed styles
for deleted UI and consolidated repeated rules without changing rule order.
Strict builds now also reject unused TypeScript declarations.

Production build, existing tests and git diff whitespace checks passed.
Browser checks with actual MediaPipe and mocked API responses verified all
four live cards, four-frame image requests, 16-frame video requests, model
toggles, hand-loss request suppression and camera-track release. Photo checks
verified three results, input validation, no-hand rejection and selection
resets. No page errors occurred. The 36-letter grid fits desktop/mobile sizes.

Compared computed styles before and after the CSS cleanup at seven viewports
from 390×844 to 1920×1080, including expanded model details: zero differences.
These checks use simulated camera input and mocked inference; they do not
measure physical-webcam or deployed-model accuracy. Backend code is unchanged.
