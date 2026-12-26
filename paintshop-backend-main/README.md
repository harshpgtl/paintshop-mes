<div align="center">
  <img src="assets/logo.png" alt="Flume Logo" width="200" />
  <p><code>Computer Vision</code> • <code>Factory Automation</code></p>
  <p>A plug-and-play vision plumbing layer to handle streams, tracking, and edge-case capture—so you can focus on collecting data and iterating models.</p>
  <p><a href="docs/INDEX.md">Documentation Index</a> • <a href="docs/STATUS.md">System Status</a> • <a href="docs/02_ARCHITECTURE.md">Architecture</a></p>
</div>

---

### Pipeline Flow

<p align="center">
  <img src="assets/paintshop-flow.png" alt="PaintShop MES Flow" width="850" />
</p>

---

### 1. First-Time Dev Setup

1. Create a Python virtual environment and install dependencies:
   ```bash
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. Copy `.env.example` to `.env` and configure `DATA_DIR` (e.g. `D:/PaintShopData`), `STREAM_MODE=main` (1080p), `CAM1_*`, and `CAM2_*`.
3. Verify setup with unit tests:
   ```bash
   python -m unittest discover -s tests -v
   ```

---

### 2. Collecting Data (With or Without NVR)

- **Without NVR (recording alongside inference)**:
  Run `tools/record.py --stream main --duration-mins 15 --segment-mins 15` to save 1080p segments to `<data_dir>/01_recording/` -> `<data_dir>/02_ready/`. Pull `02_ready/*.mp4` to your dev PC via `scp`.
- **With NVR**: Pull 1080p clips directly from the NVR.
- See [docs/04_DATA.md](docs/04_DATA.md) for the full storage layout and collection flow.

---

### 3. Extracting Frames (Undistortion + Skip Static)

Extract 1080p frames from closed segments in `02_ready/` (applying lens undistortion and skipping static/duplicate frames) into `<data_dir>/batches/`:
```bash
python tools/extract_frames.py
```
Processed videos are automatically moved to `<data_dir>/03_archive/`.

---

### 4. Annotating with X-AnyLabeling

- Annotate rotated OBB boxes in **X-AnyLabeling** using the 12 active classes in `config/classes.txt`.
- For empty/background/glare frames, add a shape labeled **`negative`** (creates a 0-byte `.txt` label without adding a class).
- See [docs/05_ANNOTATION.md](docs/05_ANNOTATION.md) for class definitions and labeling rules.

---

### 5. Syncing, Exporting, & Pruning Datasets

- **Sync JSON annotations to YOLO OBB `.txt`** (run after every annotation session):
  ```bash
  python tools/dataset.py --sync
  ```
- **Export train/val YOLO dataset** (only exports labeled images + `negative` frames):
  ```bash
  python tools/dataset.py --export-yolo --val-split 0.2
  ```
- **Pre-resize dataset for fast training**:
  ```bash
  python tools/dataset.py --resize-dataset --imgsz 640
  ```
- **When to prune**: Only run `python tools/dataset.py --prune-unlabeled` when you want to permanently delete unannotated frames from `batches/` to save disk space.

---

### 6. Training & Adjusting Runs (WSL2 + MLflow)

Train **YOLO11s-OBB** inside WSL2 (`--no-promote` keeps production `best.pt` untouched until you review):
```bash
python tools/wsl2/run_wsl2_train.py --model yolo11s-obb.pt --epochs 40 --batch 16 --imgsz 640 --refresh-dataset --no-promote
```
- **Adjust training**: Pass `--epochs`, `--batch`, `--imgsz`, `--run-name`, or `--note` (see [docs/06_TRAINING.md](docs/06_TRAINING.md)).
- **View MLflow metrics**:
  ```bash
  mlflow ui --backend-store-uri "sqlite:///D:/PaintShopData/mlflow.db" --port 5000
  ```

---

### 7. Evaluating & Promoting

1. **Visual check** on 1080p frames with staged weights:
   ```bash
   python tools/infer.py D:/PaintShopData/batches/<batch_name> --model D:/PaintShopData/models/wsl2-optim/best.pt --conf 0.60
   ```
2. **Promote** verified weights to `<data_dir>/models/best.pt`:
   ```bash
   python tools/wsl2/run_wsl2_train.py --promote
   ```
- See [docs/07_EVAL.md](docs/07_EVAL.md) for metric definitions and promotion gates.

---

### 8. Production Deployment & Releases

1. **Bootstrap a fresh Ubuntu workstation:**
   ```bash
   bash deploy/ubuntu/setup.sh
   ```
   Sets up PostgreSQL + migrations, `uv` venv, Node.js, `.env` credentials, `/opt/paintshop/deploy.sh`, `~/.bashrc` (`pdeploy`, `pshop`, `precord`), and `systemd` services.
2. **Test locally before releasing:**
   - Windows: run `deploy_to_workstation.bat` to build and `scp` lean tarballs to `/tmp/`.
   - Workstation: run `pdeploy --local` and verify inference, UI, and DB logging.
3. **Release across the plant:**
   - Push to `main` — GitHub Actions builds `paintshop-backend`, `paintshop-frontend`, and `paintshop-model` tarballs.
   - Any workstation pulls and deploys the latest release with `pdeploy`.

- **Ubuntu Setup**: [docs/09_DEPLOYMENT_UBUNTU.md](docs/09_DEPLOYMENT_UBUNTU.md)
- **Releases & Migrations**: [docs/11_RELEASE_ENGINEERING.md](docs/11_RELEASE_ENGINEERING.md)
- **Runbook**: [docs/10_RUNBOOK_DEBUG.md](docs/10_RUNBOOK_DEBUG.md)

---

### Open-Source & Commercial-Friendly R&D (RF-DETR / Apache-2.0)

Alongside YOLO11-OBB, this project includes cross-domain R&D on an **Apache-2.0** alternative pipeline using **RF-DETR-OBB** (`rfdetr_s_obb`, `512px` letterbox dataset preparation) so deployments can transition away from AGPL-3.0 weights if multi-entity distribution is ever required.

---

### Licensing and Deployment Compliance (AGPL-3.0)

> **Important:** Ultralytics YOLO models and derived weights are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** unless a commercial enterprise license is purchased from Ultralytics.

* **Strictly Internal Single-Company Deployment:** All Flume deployments, inference services, source code, and trained `.pt` weights must remain strictly internal to a **single legal corporate entity**.
* **Subsidiaries Are Separate Companies:** Under copyright and AGPL-3.0 law, **subsidiaries, sister concerns, parent/holding companies, joint ventures, and external partners are treated as separate legal entities**.
* **Do Not Cross Entity Boundaries:** Sharing trained weights, deploying containers, or even providing network-accessible inference endpoints or web dashboards across separate legal entities triggers AGPL-3.0 copyleft obligations requiring full source-code disclosure to those entities.
* **Handle With Care:** Before rolling out deployments or sharing model weights with any other plant, subsidiary, vendor, or customer, confirm legal entity boundaries or procure an Ultralytics commercial license first.
