# Local verification

Verified on 2026-12-20 using the existing cv_final Python 3.14 environment and
the pinned API dependencies installed separately in `/tmp`. The training
environment and original run artifacts were not modified.

23 local ASGI/API checks passed on CPU:

- All four pinned checkpoints passed SHA-256, strict loading and canonical
  36-class mapping checks; health, catalog and OpenAPI endpoints responded.
- Both MobileNets inferred a real hand crop; selecting just one worked.
  Stage 1 and Stage 2 predictions matched their respective archived sample
  predictions on the original sample inputs.
- R(2+1)D accepted an ordered 16-frame real clip and matched its archived
  sample prediction. Agreement verifies integration, not correctness of that
  individual classification.
- SVM matched the archived sample prediction and decision score; landmark
  normalization was bit-identical to the original training helper.
- Request ID echo and configured-origin CORS preflight passed.
- Invalid/oversized images, unknown models, missing/degenerate/non-finite
  landmarks, wrong frame counts and invalid/unordered timestamps returned 422.

Python syntax checks and importing the Modal deployment configuration passed.
The sandbox's cross-thread event loop stalled; the API checks passed outside
that sandbox without application changes.

These are functional compatibility checks, not a rerun of benchmark metrics.
Modal image building, authentication, model upload, GPU inference, network
latency and live browser MediaPipe/cropping remain deployment/integration
checks. Nothing has been deployed to Modal by this verification.

## Four-frame MobileNet averaging

Updated `/predict/image` to accept exactly four multipart `frames`, shared by
both selected MobileNets. Local CPU API checks passed against both real
checkpoints: the returned class and score match the arithmetic mean of four
independent single-frame softmax vectors (score tolerance 1e-6). A constructed
logit counterexample also verified that the implementation averages
probabilities, rather than logits. Selecting one model works. Requests with
1, 3 or 5 frames, invalid image bytes or an unknown model return 422. Catalog
now identifies the four-image input. Modal redeployment remains required.
