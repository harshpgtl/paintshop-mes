# Model Benchmarks (`mlflow.db`)

Validation benchmarks recorded in `<data_dir>/mlflow.db` under experiment `flume_obb_inspection` (`imgsz=640`, `epochs=40`).

---

## 1. YOLO11-OBB Production Candidates

| Metric | **v16 (`yolo11n-obb`)** | **v1 (`yolo11s-obb`)** | **v2 (`yolo11s-obb`)** | **v2 vs v1 (11s)** | **v2 vs v16 (11n)** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Base Weights** | `yolo11n-obb.pt` | `yolo11s-obb.pt` | `yolo11s-obb.pt` | — | — |
| **mAP50-95** | `0.9036` | `0.9397` | `0.9307` | `-0.0090` | `+0.0271` |
| **mAP50** | `0.9690` | `0.9902` | `0.9854` | `-0.0048` | `+0.0164` |
| **Precision** | `0.9099` | `0.9404` | `0.9405` | `+0.0001` | `+0.0306` |
| **Recall** | `0.9872` | `0.9855` | `0.9654` | `-0.0201` | `-0.0218` |
| **Val Box Loss** | `0.3559` | `0.3302` | `0.3336` | `+0.0034` | `-0.0223` |
| **Val Cls Loss** | `0.3946` | `0.3056` | `0.3613` | `+0.0557` | `-0.0333` |
| **Val DFL Loss** | `0.9745` | `1.0364` | `0.9826` | `-0.0538` | `+0.0081` |

### Key Takeaways
- **`yolo11s-obb` (`v1` / `v2`) vs `yolo11n-obb` (`v16`)**: `11s` delivers `+2.71%` to `+3.61%` higher `mAP50-95` and `+3.06%` higher precision, reducing false positives and tightening rotated OBB boxes for CIELAB color sampling.
- **`v2` vs `v1` (`yolo11s-obb`)**: `v2` included the Dec 3 bad-lit `top_20_polar` / `base_20` batches (later archived to `03_archive/batches_dec03_bad_light/`), which slightly lowered recall (`0.9654` vs `0.9855`) and raised `val/cls_loss` (`0.3613` vs `0.3056`). `v1 11s` was deployed on `HPZ2-G9` until the next clean 1080p retrain.

---

## 2. Open-Source / Apache-2.0 R&D (`RF-DETR-OBB`)

- Evaluated `rfdetr_s_obb` (`512px` letterbox dataset `apache_dataset_512`) as an Apache-2.0 alternative to AGPL-3.0 YOLO weights (`512 MB` checkpoint vs `19.8 MB` for `yolo11s-obb`).
- `yolo11s-obb` remains the active production model for single-entity deployment due to higher throughput and smaller footprint.
