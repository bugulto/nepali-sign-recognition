# Sanket

Sanket recognizes 36 Nepali Sign Language consonants from a webcam or a photo. I trained four models on different kinds of input and built a web app that shows their predictions side by side.

[Live demo](https://nepali-sign-recognition.vercel.app/) · [API docs](https://lamichhaneprabal--nepali-sign-recognition-api.us-east.modal.run/docs) · [Training and evaluation](./TRAINING.md)

![Sanket recognizing signs from a webcam, with hand landmarks, the practice guide and four model predictions](./ss/demo.gif)

*Recorded with all four models switched on.*

## Features

- Recognize signs live from the camera, with an optional hand landmark overlay.
- Upload a photo or try one of the sample images.
- Switch models on and off and compare their predictions, scores and response times.
- Pick any of the 36 consonants in the practice guide and follow its reference image.

## Try the demo

Open the [live demo](https://nepali-sign-recognition.vercel.app/), press **Start camera** and hold one hand in view. Without a camera, select **Try a photo**, pick a sample and press **Recognize sign**. The samples come from the training images, so they show how the app works, not how accurate it is.

The models sleep when nobody is using them. The first visit can take about 30 seconds while they start.

## Models and results

| Model | Input | Test data | Accuracy | Macro-F1 |
| :--- | :--- | :--- | ---: | ---: |
| R(2+1)D-18 | 16 video frames | 36 clips, unseen signer | 83.33% | 78.24% |
| MobileNetV3-Large, Stage 2 | Hand crops | 36 clips, unseen signer | 72.22% | 64.54% |
| Landmark SVM | 21 hand landmarks | 143 samples, unseen signers | 81.12% | 79.90% |
| MobileNetV3-Large, Stage 1 | Still images | 5,334 images, signers unknown | 99.96% | 99.96% |

The test sets differ, so this is not a single ranking. Only the two video results use the same clips.

### New signers

I also compared all four models on the same 72 video clips, prepared the way the app prepares camera input. The clips come from two people who were not in the video training data.

| Model | Correct clips | Accuracy |
| :--- | ---: | ---: |
| R(2+1)D-18 | 58 / 72 | 81% |
| Landmark SVM | 52 / 72 | 72% |
| MobileNetV3-Large, Stage 2 | 49 / 72 | 68% |
| MobileNetV3-Large, Stage 1 | 27 / 72 | 38% |

Stage 1 drops from 99.96% on still images to 38% here, so its high score does not carry over to new signers. It is off by default in the live view and kept as a still-photo baseline. One of the two people was also used for validation, so this is a comparison and not a pure test score. [TRAINING.md](./TRAINING.md#new-signer-comparison) has the details.

## How it works

```mermaid
flowchart LR
    Input[Camera or photo] --> MP[MediaPipe in the browser]
    MP -->|4 hand crops| API[FastAPI on Modal]
    MP -->|21 landmarks| API
    MP -->|16 hand crops| API
    API --> MN[MobileNet Stage 1 and 2]
    API --> SVM[Landmark SVM]
    API --> R["R(2+1)D-18"]
```

**Browser:** React and TypeScript handle the interface. MediaPipe finds the hand locally, so only hand crops and landmarks are sent to the API. Each endpoint has one request in flight at a time, and old results are dropped.

**API:** FastAPI runs on one Modal T4 GPU worker. Each checkpoint is checked against its SHA-256 hash and the shared class mapping before it loads. The API does not save uploads.

**Preprocessing:** The resize, normalization and landmark scaling match training. Both MobileNets average their probabilities over the latest four frames. R(2+1)D needs 16 frames, about two seconds of video.

## Local setup

The frontend uses the hosted API by default, so it runs on its own. Use Node.js 24:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>.

The backend needs Python 3.14 and the four model files, which are not in this repository. See the [backend guide](./backend/README.md) for setup, API routes and deployment, and the [frontend guide](./frontend/README.md) for settings.

## Testing

From `backend/`, with its environment active:

```bash
ruff check .
python -m pytest -q
```

From `frontend/`:

```bash
npm test
npm run build
```

Backend tests replace the models with a fake, so they need no GPU or model files. [GitHub Actions](./.github/workflows/ci.yml) runs the same checks on pull requests and pushes to `master`.

## Limitations

- Similar signs are often confused in live use, such as छ and ब, ख and ञ, and ज and स.
- The video training data has only five signers, so the models struggle with new hands, angles and lighting.
- The still images of ल show a different pose, so Stage 1 can read a correct ल as छ.
- The landmark SVM was not trained on mirrored hands and may do worse when you sign with the other hand.
- It recognizes single consonants, not words or sentences. This is a prototype, not an interpreter.
- Confidence scores are not calibrated. A high score can still be wrong.

## Next steps

- Collect clips from more signers, with varied backgrounds and lighting.
- Add more examples of the signs that get confused.
- Have a fluent signer check the labels and reference images.

## Datasets and licence

| Dataset | Authors | Licence |
| :--- | :--- | :--- |
| [Nepali Sign Language Character Dataset](https://huggingface.co/datasets/Birat-Poudel/Nepali-Sign-Language-Character-Dataset) | Birat Poudel, Satyam Ghimire, Sijan Bhattarai, Saurav Bhandari and Suramya Sharma Dahal (2025) | MIT |
| [NSL23](https://zenodo.org/records/10478554) | Jhuma Sunuwar, Samarjeet Borah and Aditi Kharga (2023) | CC BY 4.0 |
| [NSL37](https://data.mendeley.com/datasets/vrhv8sscfr/1) | Saugat Singh (2026) | CC BY-NC 4.0 |

The code is under the [MIT licence](./LICENSE). The datasets and [reference images](./frontend/public/references/attribution.md) keep their own licences.
