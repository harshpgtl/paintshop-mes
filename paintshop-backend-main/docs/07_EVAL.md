# Evaluation & Promotion Checklist

Before promoting a newly trained model to production `<data_dir>/models/best.pt`, verify both **quantitative MLflow metrics** and **visual inference quality** on real 1080p frames.

---

## 1. Quantitative Metrics (`<data_dir>/mlflow.db`)

Check the latest run in MLflow (`flume_obb_inspection`) against the previous baseline:

- **`metrics/mAP50_B`**: Overall detection accuracy at IoU 0.50.
- **`metrics/mAP50-95_B`**: Strict localization + OBB angle accuracy across IoU 0.50–0.95.
- **`metrics/precision_B`**: False-positive control (low false alarms on glare, hooks, or workers).
- **`metrics/recall_B`**: Missed-part control (parts passing without detection).
- **Losses (`val/box_loss`, `val/cls_loss`, `val/dfl_loss`)**:
  - `box_loss`: OBB box center, size, and rotation alignment.
  - `cls_loss`: Part class discrimination (e.g. `top_20` vs `top_20_polar`, `sidel_20` vs `sider_20_small`).
  - `dfl_loss`: Edge sharpness on blurry or partially occluded boundaries.

---

## 2. Visual Folder Inference (`tools/infer.py`)

Run the staged weights (`<data_dir>/models/wsl2-optim/best.pt`) on an unannotated or validation batch at the production confidence threshold (`0.60`):

```bash
python tools/infer.py D:/PaintShopData/batches/<batch_name> --model D:/PaintShopData/models/wsl2-optim/best.pt --conf 0.60
```

Inspect `<batch_name>/frames/infer_out/` for:
- Tight rotated OBB boxes (so CIELAB color sampling lands on painted metal, not background).
- No false positives on empty hooks, lighting glare, or background structures.
- Clean separation between similar classes (`top_20` vs `top_20_polar`, `base_20` vs `base_20_polar`, `sidel_20` vs `sider_20_small`).

---

## 3. Cross-Camera Deduplication Verification (`tools/verify_dedup.py`)

When verifying front (`cam1`) + back (`cam2`) fusion on 1080p frames:
- Ensure `STREAM_MODE=main` (1080p) so frames match `config/calibration/cam1.json` (`1080x1920`) and `config/calibration/cam2_to_cam1_homography.json`.
- Run `tools/verify_dedup.py` on synced Front + Back pairs to verify paired IDs (`#1`, `#2`, ...) match physical parts without double-counting or false-merging.

---

## 4. Promotion Gate

Promote only when:
1. Validation metrics are stable or improved over the current `best.pt`.
2. Visual inference on recent 1080p frames shows no regressions on key classes or empty frames.
3. Reload or restart the backend so `/api/v1/health` reports `model_loaded: true`.
