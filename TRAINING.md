# Training and evaluation

This page covers the datasets, training settings and results for the four models used in the app. For the app itself, see the [README](./README.md). Training code, datasets and model weights are not included in this repository.

## Datasets

| Dataset | Training | Validation | Test | Split |
| :--- | ---: | ---: | ---: | :--- |
| Still images | 42,661 | 5,334 | 5,334 | Random, stratified by class and background |
| NSL23 video clips | 226 | 36 | 36 | By signer |
| NSL37 landmarks | 1,122 | 249 | 143 | By signer |

![Training examples of four consonants from the still-image, video and landmark datasets](./training-graphs/datasets.png)

*Training examples. Each row shows a different dataset and different people.*

**Still images:** I removed 671 exact duplicates, which left 53,329 images. The dataset does not say who signed each image, so the same person may appear in both training and test.

**NSL23:** I cut each video into a clip of 16 hand crops in order. Signers S1, S2, S3, S7 and S8 are used for training, S10 for validation and S11 for testing. The test set has one clip per consonant.

**NSL37:** I removed the extra class श्र to match the other datasets. No signer appears in more than one split.

Dataset authors and licences are listed in the [README](./README.md#datasets-and-licence).

## Training settings

All three neural networks start from pretrained weights. I trained only the classifier for three epochs, then the whole network. AdamW used a weight decay of 0.0001, and the best validation macro-F1 selected the checkpoint.

| Setting | MobileNet Stage 1 | MobileNet Stage 2 | R(2+1)D-18 |
| :--- | :--- | :--- | :--- |
| Starting weights | ImageNet | 35-class image model | Kinetics-400 |
| Input | 224 × 224 image | 224 × 224 video frames | 16 frames at 112 × 112 |
| Batch size | 32 | 32 | 4 |
| Warm-up learning rate | 0.001 | 0.001 | 0.001 |
| Backbone / classifier learning rate | 0.0001 / 0.001 | 0.00001 / 0.0001 | 0.00001 / 0.0001 |
| Maximum epochs / patience | 30 / 7 | 60 / 20 | 60 / 20 |
| Best epoch / epochs run | 8 / 15 | 22 / 42 | 44 / 60 |
| Hardware | GTX 1660 Ti laptop | Kaggle T4 | Kaggle T4 |

**Stage 2** was an attempt to adapt MobileNet to video. It starts from a separate image model trained without ल, because the still images of ल show a different pose. I added ल back as a new output and fine-tuned on video frames.

**Landmark SVM** is an RBF SVM with `C=100` and `gamma=0.1`. It takes 21 hand landmarks as 63 values, centred on the wrist and scaled by the largest distance from it.

### Augmentation

Augmentation was used only on training data.

| Model | Horizontal flip | Rotation | Shift | Scale | Brightness and contrast |
| :--- | :--- | :--- | :--- | :--- | :--- |
| MobileNet Stage 1 | 50% | ±5° | 2% | 0.95–1.0 | ±15% |
| MobileNet Stage 2 | 50% | ±5° | 2% | 0.95–1.0 | ±20% |
| R(2+1)D-18 | 50%, same for the whole clip | ±5° | 2% | 0.95–1.0 | ±20% |
| Landmark SVM | None | None | None | None | None |

## Results

| Model | Split | Samples | Accuracy | Macro-F1 |
| :--- | :--- | ---: | ---: | ---: |
| MobileNet Stage 1 | Validation | 5,334 images | 100.00% | 100.00% |
| MobileNet Stage 1 | Test | 5,334 images | 99.96% | 99.96% |
| MobileNet Stage 2 | Validation | 36 clips | 75.00% | 69.17% |
| MobileNet Stage 2 | Test | 36 clips | 72.22% | 64.54% |
| R(2+1)D-18 | Validation | 36 clips | 77.78% | 75.00% |
| R(2+1)D-18 | Test | 36 clips | 83.33% | 78.24% |
| Landmark SVM | Validation | 249 samples | 75.90% | 77.23% |
| Landmark SVM | Test | 143 samples | 81.12% | 79.90% |

Stage 2 averages its probabilities over all 16 frames of a clip here. I looked at test results while comparing experiments, so they are not a completely untouched final test. With 36 clips, one prediction changes accuracy by 2.8 points.

### MobileNet Stage 1

![MobileNet Stage 1 loss, accuracy, macro-F1 and learning rate by epoch](./training-graphs/stage1-curves.png)

Validation accuracy reached almost 100% within a few epochs. Many images look alike, so this shows how well the model learned this dataset, not how well it handles new people.

### R(2+1)D-18

![R(2+1)D-18 confusion matrix on the 36 test clips](./training-graphs/r2plus1d-confusion.png)

The model got 30 of 36 test clips right. The six errors were क as ष, ख as ण, घ as ह, च as ल, द as ण and य as श. The numbers on the axes are the class IDs in [model_manifest.json](./backend/model_manifest.json).

## New-signer comparison

The tables above use different test sets, so I compared the four models on the same NSL23 validation and test clips. The clips were cropped like the app's camera input, and both MobileNets averaged four frames instead of 16. Neither person is in the video training data, but S10 was used to choose the Stage 2 and R(2+1)D checkpoints.

| Model | S10 (validation) | S11 (test) | Total |
| :--- | ---: | ---: | ---: |
| R(2+1)D-18 | 29 / 36 | 29 / 36 | 58 / 72 (81%) |
| Landmark SVM | 27 / 36 | 25 / 36 | 52 / 72 (72%) |
| MobileNet Stage 2 | 24 / 36 | 25 / 36 | 49 / 72 (68%) |
| MobileNet Stage 1 | 16 / 36 | 11 / 36 | 27 / 72 (38%) |

The MobileNets and the SVM give several predictions per clip, so the most common one counts as the answer. The different crop and frame count explain the small differences from the results above.

- Stage 1 read ब as छ and ज as ड for both people. It also mixed up ख and ञ, and read स as ज, for one of them.
- Stage 2 and R(2+1)D got न, ब, ज and स right for both people. Both models missed some clips of ख and ञ.
- Mirroring the hands lowered the SVM from 71% to 44% of frames. It was the only model trained without flips.

I also tried crops from 1.0 to 2.1 times the size of the hand. The app's 1.45 had the best average on the validation clips, so I kept it.
