# Nepali Sign Recognition

React frontend and FastAPI backend for 36 isolated Nepali consonants.
Backend implementation and deployment instructions: [backend/README.md](backend/README.md).

All four selected classifiers are supported: MobileNet Stage 1, MobileNet
Stage 2, R(2+1)D-18 and landmark SVM. The frontend will enable all four by
default with individual toggles, a light interface and optional MediaPipe
landmark overlay. Predictions appear automatically; no history or text builder.
MediaPipe runs in the browser. The frontend is implemented in `frontend/`; see `frontend/README.md` for setup.

Weights and datasets stay outside this repository. Only the backend model
manifest, application code, dependencies and documentation belong in Git.
