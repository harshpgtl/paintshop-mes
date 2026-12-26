# Model Training Guide (WSL2 + MLflow)

Flume trains **YOLO11s-OBB** inside **WSL2 (`Ubuntu-24.04`)** using Linux `fork` DataLoader workers and ext4 staging for fast I/O, then imports metrics, artifacts, and weights back into Windows MLflow (`<data_dir>/mlflow.db`) and `<data_dir>/models/`.

---

## 1. End-to-End Training Workflow

Run from the `Flume` repository root:

### Step 1: Sync Annotations
```bash
python tools/dataset.py --sync
```

### Step 2: Export YOLO Dataset
```bash
python tools/dataset.py --export-yolo --val-split 0.2
```

### Step 3: Train on WSL2 (Staged — Does Not Overwrite Production `best.pt`)
```bash
python tools/wsl2/run_wsl2_train.py --model yolo11s-obb.pt --epochs 40 --batch 16 --imgsz 640 --refresh-dataset --no-promote
```
- `--refresh-dataset` rebuilds `<data_dir>/yolo_dataset_640` and syncs it to WSL2 ext4.
- `--no-promote` keeps the trained weights staged at `<data_dir>/models/wsl2-optim/best.pt` so production `<data_dir>/models/best.pt` stays untouched until you review.
- Metrics, `results.csv`, and weights are logged to `<data_dir>/mlflow.db` under experiment `flume_obb_inspection`.

### Step 4: Review Metrics & Visual Predictions
See [07_EVAL.md](07_EVAL.md) to compare against previous runs and inspect folder inference output.

### Step 5: Promote Staged Model to Production
Once verified, promote `<data_dir>/models/wsl2-optim/best.pt` to `<data_dir>/models/best.pt` (updating `manifest.json`):
```bash
python tools/wsl2/run_wsl2_train.py --promote
```

---

## 2. Key Training Options (`tools/wsl2/run_wsl2_train.py`)

| Flag | Default | Purpose |
| :--- | :--- | :--- |
| `--model` | `yolo11n-obb.pt` | Base weights (use `yolo11s-obb.pt` for production) |
| `--epochs` | `35` | Training epochs (typically `40` for `yolo11s-obb`) |
| `--batch` | `16` | Batch size |
| `--imgsz` | `640` | Training resolution |
| `--workers` | `6` | Linux DataLoader workers inside WSL2 |
| `--refresh-dataset` | `False` | Force rebuild of `<data_dir>/yolo_dataset_640` |
| `--run-name` | `""` | Custom MLflow run name |
| `--note` | `""` | Note saved in MLflow run description |
| `--promote` | `False` | Copy staged `best.pt` to active `<data_dir>/models/best.pt` |
| `--shutdown-after` | `False` | Run `wsl --shutdown` after staging artifacts |

---

## 3. Base Weights & Active Model Storage

- **Base pretrained weights**: Stored under `<data_dir>/base_models/` (e.g. `yolo11s-obb.pt`, `yolo11n-obb.pt`).
- **Active production weights**: Single file at `<data_dir>/models/best.pt` (configured in `config/settings.yaml` and `config/registry.yaml`).
