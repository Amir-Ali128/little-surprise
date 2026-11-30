# Datasets and licences

Raw data is downloaded into `ml/data/` (gitignored) and never committed.

## Tone (binary polarity of written text) and distillation text

| Language | Dataset | Licence | Used rows |
|---|---|---|---|
| English | [`tyqiangz/multilingual-sentiments`](https://huggingface.co/datasets/tyqiangz/multilingual-sentiments), `english` config (SemEval-2017 tweets) | Apache-2.0 (dataset card) | positive/negative only |
| Turkish | [`winvoker/turkish-sentiment-analysis-dataset`](https://huggingface.co/datasets/winvoker/turkish-sentiment-analysis-dataset) | CC BY-SA 4.0 | Positive/Negative; capped at 4 000 per source × class |
| Persian | [`persiannlp/parsinlu_sentiment`](https://huggingface.co/datasets/persiannlp/parsinlu_sentiment) (ParsiNLU) | CC BY-NC-SA 4.0 (non-commercial — fine for a private gift; do not reuse commercially) | aspect `کلی` (overall), labels −2/−1 → heavy, +1/+2 → soft |

Neutral classes are **not** used as labels: the Turkish "Notr" class is 100 % Wikipedia/random sentences
(it would teach "encyclopaedic style", not tone) and Persian has only 41 neutral training rows. Neutral
sentences are still used, unlabelled, as distillation text.

## Teacher / evaluation-only models

| Model | Licence | Role |
|---|---|---|
| `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | Apache-2.0 | Frozen teacher for embeddings; message vectors shipped to the browser are its outputs |
| `cardiffnlp/twitter-xlm-roberta-base-sentiment` | no explicit licence tag on the model card | **Evaluation only** (zero-shot baseline). Not shipped. |

## Vision

| Data | Licence | Use |
|---|---|---|
| TensorFlow `flower_photos` (Flickr) | CC BY 2.0 (attribution in the archive's LICENSE.txt) | roses / other flowers |
| fast.ai Imagenette2-160 (ImageNet subset) | ImageNet terms: non-commercial research | `not_flower` class (1 500 random images) |
| timm backbones (`mobilenetv3_small_100.lamb_in1k`, `mobilenetv3_large_100.ra_in1k`, `efficientnet_lite0.ra_in1k`, `resnet18.a1_in1k`) | Apache-2.0 (timm) / ImageNet-1k pretraining | frozen feature extractors |

No landscape or night-sky dataset with a clear licence was available in the build environment, so those
categories are **not** predicted; the matching atmospheres remain manual choices.

## Gift messages

`data/messages.json` (55 Turkish, 44 Persian with Turkish meanings) is the owner's original content. It is
used for retrieval and clustering only — never for training, never modified.
