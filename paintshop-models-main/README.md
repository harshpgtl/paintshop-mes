# PaintShop Models Registry

Canonical OBB model weights, manifest, and MLflow experiment history (`mlflow.db`) for PaintShopMES / Flume.

## Registered Models

| Version | File | Base Model | Trained At | mAP50 | mAP50-95 | MLflow Run ID |
|---|---|---|---|---:|---:|---|
| **`v6.0.0` (Active)** | `best.pt` | `yolo11s-obb.pt` | 2026-12-04 | `0.9854` | `0.9298` | `b9e8bbe3bda3440b8f048f80c52e24d0` |
| `v5.0.0` | `archive/v5.0.0_yolo11n_2026-11-28.pt` | `yolo11n-obb.pt` | 2026-11-28 | `0.9872` | `0.9201` | `67c5b15b1ff84aa3a9ded0376f44a213` |
| `v4.0.0` | `archive/v4.0.0_yolo11n_2026-11-28.pt` | `yolo11n-obb.pt` | 2026-11-28 | `0.9718` | `0.8763` | `dca759673e5d4acab15ed43fa4a4ec26` |

## View Experiment Metrics in MLflow

```bash
mlflow ui --backend-store-uri sqlite:///mlflow.db
```

## Promoting a New Model

1. Move the current `best.pt` into `archive/vX.Y.Z_<base>_<date>.pt`.
2. Place the new weights at root `best.pt`.
3. Update `manifest.json` (`active_version`, `active_sha256`, and `versions`) and `mlflow.db`.
4. Push to `main` — GitHub Actions verifies `best.pt` SHA256 against `manifest.json` and publishes `paintshop_models_release.tar.gz`.
