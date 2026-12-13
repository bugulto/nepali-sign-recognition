# Practice reference images

`00.jpg` through `35.jpg` follow the backend's canonical class mapping.
`references.json` records labels, browser image URLs, source datasets, training
paths and SHA-256 hashes. All examples come from training splits.

## Stage 1 images: 35 classes

All classes except 27 (ल) use plain-background RGB 300×300 JPEGs from
`cv_final/datasets/nsl_images/train/`, the dataset used for MobileNet Stage 1.
Selected visually from four sharp candidates per class for complete hand
framing, finger visibility and a clear pose. No prediction model chose them.
Images are unchanged, byte-identical copies: no mirroring, retouching,
resizing or recompression. Validation and test samples were not used.

Credit: Birat Poudel, Satyam Ghimire, Sijan Bhattarai and Saurav Bhandari
(2025), Nepali Sign Language Character Dataset. The supplied original README
reports an MIT license. Preserve the original source notices when publishing;
see `cv_final/datasets/nsl_images/SOURCE_README.md` and `README.md`.

## ल: video-frame exception

`27.jpg` remains the existing, unchanged NSL23 training video frame
`train/27/S8_prepared_27_09.jpg` (RGB 224×224). The known incorrect still-image
LA examples are not used in the guide. The user previously confirmed the
video-domain LA pose. Frame/video provenance is retained in `references.json`.

Credit: Jhuma Sunuwar, Samarjeet Borah and Aditi Kharga, NSL23 dataset.
Dataset: https://zenodo.org/records/10478554
Paper: https://doi.org/10.1016/j.dib.2024.110080
Local preparation record: `cv_final/datasets/nsl_video_frames/README.md`,
`clips.json` and `corrections.json`.
The retrieved dataset record did not expose a readable license value; no
new license is asserted here for the video frame. The paper's license alone
does not establish the separate video's license.

## Interpretation

The selection is for visual clarity, not expert sign-language certification.
Original class labels are preserved. Some gestures depend on palm orientation
and subtle finger placement. A reference photo does not establish webcam
accuracy or certify that a user's gesture is correct. The selected practice
letter remains local to the frontend and never influences model predictions.

## Online references

These are linked for further learning and review; their images have not been
copied into this repository.

- National Deaf Federation Nepal training manual, alphabet chart on the final
  PDF page (80):
  https://aceproject.org/ero-en/regions/asia/NP/national-deaf-federation-nepal-training-manual-on#page=80
- United Mission to Nepal disability resource book (2023), illustrated Nepali
  fingerspelling chart indexed at PDF page 505:
  https://www.umn.org.np/download/DisabiltyResourceBook-UMN-2023.pdf#page=505
- National Deaf Federation Nepal publications: lists NSL dictionaries and
  children’s alphabet charts, useful for authoritative learning resources:
  https://deafnepal.org.np/en/ndfn-publications-2/
- NSL23 paper, consonant nomenclature/chart (Table 3):
  https://pmc.ncbi.nlm.nih.gov/articles/PMC10847474/

Some published charts also include श्र; the current app covers only the
36 canonical consonants, excluding that additional character. Page locations
above follow the linked PDF viewer indexing, not printed page labels.
