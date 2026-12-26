# Data Pipeline & Storage Layout

All runtime recordings, extracted frames, annotations, exported datasets, and trained models live outside the repository under `storage.data_dir` (configured via `DATA_DIR` in `.env` or `config/settings.yaml`, defaulting to `D:/PaintShopData`).

---

## 1. External `data_dir` Directory Tree

```text
<data_dir>/
├── 01_recording/        # Active in-progress RTSP segment recordings (.mp4)
├── 02_ready/            # Closed recording segments ready for frame extraction
├── 03_archive/          # Archived source videos and retired/bad-light batches
├── batches/             # Per-segment extracted frames + labels (e.g. rec_YYYYMMDD_HHMMSS_seg001_front/)
│   └── <batch_name>/
│       ├── frames/      # 1080p undistorted PNG/JPG frames (+ optional X-AnyLabeling .json)
│       └── labels/      # YOLO OBB .txt labels (and/or .json)
├── captures/            # Manual front+back snapshot pairs from live UI
├── yolo_dataset/        # Exported train/val YOLO OBB dataset + data.yaml
├── yolo_dataset_640/    # Pre-resized 640px dataset for fast WSL2 training
├── models/              # Active promoted weights (best.pt) + manifest.json
├── base_models/         # Base pretrained YOLO weights (e.g. yolo11s-obb.pt)
├── runs/                # Training run outputs
├── mlruns/              # MLflow artifact store
└── mlflow.db            # MLflow SQLite tracking database
```

---

## 2. Batch Naming & Camera Pairing

- Batches follow `rec_<YYYYMMDD>_<HHMMSS>_seg<NNN>_<front|back>`.
- `front` corresponds to `cam1`, `back` corresponds to `cam2`.
- Frame extraction (`tools/extract_frames.py`) reads closed segments from `02_ready/`, extracts frames into `batches/<batch_name>/frames/`, and moves processed videos to `03_archive/`.

---

## 3. Dataset Preparation Commands (`tools/dataset.py`)

Run from the `Flume` repository root:

1. **Sync X-AnyLabeling / LabelMe JSON annotations to YOLO OBB `.txt`**:
   ```bash
   python tools/dataset.py --sync
   ```
   - Reads `.json` files in each batch's `frames/` or `labels/` folder.
   - Writes normalized 8-coordinate OBB labels (`class_id x1 y1 x2 y2 x3 y3 x4 y4`) into `batches/<batch_name>/labels/`.
   - Auto-updates `config/classes.txt` if new class names are introduced (excluding `negative`).

2. **Export YOLO train/val dataset**:
   ```bash
   python tools/dataset.py --export-yolo --val-split 0.2
   ```
   - Exports all labeled image+label pairs from `batches/` into `<data_dir>/yolo_dataset/` (`train/` and `val/` + `data.yaml`).
   - Unlabeled images (no `.txt` in `labels/`) are ignored by export unless explicitly tagged `negative`.

3. **Pre-resize dataset for training (640px)**:
   ```bash
   python tools/dataset.py --resize-dataset --imgsz 640
   ```

4. **Optional: Prune unannotated images** *(destructive — deletes frames without `.txt` labels)*:
   ```bash
   python tools/dataset.py --prune-unlabeled
   ```

---

## 4. Data Quality & Archival Notes

- **Lighting domain consistency**: Only keep batches matching the current production lighting setup.
- **Bad-light batches archived**: `rec_20261203_*` (70 batches from Dec 3) were moved to `03_archive/batches_dec03_bad_light/` due to front-camera glare/blinding and poor back-camera illumination on `top_20_polar`.
- **1080p standard**: All training frames and live inference use `1080x1920` (`STREAM_MODE=main`) so lens undistortion and cross-camera homography match training geometry.

---

## 5. Production Data Collection Flow (With & Without NVR)

### A. When NVR Is Not Available (Current Setup)
- The lean production build includes `tools/record.py` alongside 24/7 inference.
- Run `venv/bin/python tools/record.py --stream main --duration-mins <M> --segment-mins 15` on `HPZ2-G9` to record 1080p segments to `/mnt/hdd/paintshop_data/01_recording/` -> `/mnt/hdd/paintshop_data/02_ready/`.
- Pull closed segments from `02_ready/` to your Windows training PC (`scp`), extract frames (`tools/extract_frames.py`), review/annotate in X-AnyLabeling, train on WSL2 (`tools/wsl2/run_wsl2_train.py`), promote `best.pt`, and copy the updated weights to `/opt/paintshop/shared/models/best.pt` on `HPZ2-G9`.

### B. When NVR Is Available
- Production inference runs 24/7 on `HPZ2-G9` (you can keep `tools/record.py` in the build as a safety fallback).
- Pull recorded 1080p clips directly from the NVR onto your Windows PC for frame extraction, annotation, WSL2 training, and `shared/models/best.pt` updates.
