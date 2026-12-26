# Runbook & Debugging Guide

Quick troubleshooting steps for common **Flume**, **WSL2**, **Camera**, and **Deduplication** issues.

---

## 1. Cameras Offline or Wrong Resolution (`480p` instead of `1080p`)

- **Check `.env` and `config/settings.yaml`**:
  - Ensure `STREAM_MODE=main` (default in `settings.yaml` and `.env.example`).
  - Verify `CAM1_IP`, `CAM2_IP`, `CAM1_MAIN_RTSP_URL`, and `CAM2_MAIN_RTSP_URL` are reachable from the host (`ping <CAM1_IP>`).
- **Port 8000 already running**:
  - `start_paintshop.bat` skips launching a new backend if port `8000` is already listening. Close the existing **Flume Vision Backend [Port 8000]** window before restarting after `.env` changes.
- **Probe RTSP streams directly**:
  ```bash
  python tools/probe_camera.py
  ```

---

## 2. Missing or Invalid Homography File

- **Symptom**: `InspectionCoordinator` fails with `FileNotFoundError: Homography calibration file missing or invalid`.
- **Fix**: Re-calibrate 4-point homography on a synchronized **1080p** Front + Back image pair:
  ```bash
  python tools/verify_dedup.py --calibrate
  ```
  Verify `config/calibration/cam2_to_cam1_homography.json` exists and uses `1080x1920` coordinates.

---

## 3. Double-Counting or Missed Cross-Camera Fusion

- **Check resolution**: Running `480p` (`sub`) breaks `1080x1920` homography projection in `vision/fusion.py`. Always run `STREAM_MODE=main`.
- **Check `config/settings.yaml` under `deduplication`**:
  - `time_window_sec: 0.35` — if `cam2` lags `cam1` beyond this window, fusion falls back to the fresher camera.
  - `dist_threshold: 0.14` — normalized distance gate between `cam1` anchor and projected `H * cam2` anchor.
  - `scale_threshold: 0.22` — height difference gate separating foreground vs background rows.
  - `min_track_hits: 8` — frames required before `ByteTrack` confirms a track.
- **Check `shared_classes`**: Only classes listed in `deduplication.shared_classes` (`sidel_20`, `valve_20`, `cabinet`, `base_w`) undergo cross-camera fusion.

---

## 4. Model Not Loaded or Stale Weights

- Check `/api/v1/health` (`model_loaded: true`).
- Confirm `<data_dir>/models/best.pt` exists (resolved via `DATA_DIR` in `.env` or `storage.data_dir` in `config/settings.yaml`).
- Run unit tests to verify core path resolution:
  ```bash
  python -m unittest discover -s tests -v
  ```

---

## 5. WSL2 Training Issues

- **`flume is not in the sudoers file`** (from Windows PowerShell):
  ```powershell
  wsl -u root usermod -aG sudo flume
  ```
- **Reset forgotten WSL password** (from Windows PowerShell):
  ```powershell
  wsl whoami
  wsl -u root passwd <username>
  ```
- **Stuck WSL2 memory / GPU**:
  ```powershell
  wsl --shutdown
  ```

---

## 6. Frontend Shows `0` or Session-Only Counts Despite Data in Postgres

- **Cause**: Backend/API routes (`/api/analytics`, `/api/detections`) exist, but `src/app/page.tsx` initializes React state to `0` / `[]` without calling them on mount.
- **Check**:
  1. Open browser DevTools -> Network tab on page load and verify `GET /api/analytics?range=today` and `GET /api/detections?page=1&limit=50` are actually fired and return `200` with non-zero counts.
  2. Never consider an API endpoint "done" until the UI component mounts and hydrates from it end-to-end.
