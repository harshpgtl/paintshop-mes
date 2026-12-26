# 12 — Algorithmic + Model Decision Pipeline (Makeshift)

> **Status:** Makeshift working reference for how `Flume` combines YOLO model predictions with algorithmic tracking, revision, confirmation, and batched DB persistence.

---

## 1. End-to-End Decision Flow

1. **Detect (Model — YOLO)**
   - Each camera (`CAM1` Front, `CAM2` Back) runs YOLO inference on undistorted frames (pre-computed `cv2.initUndistortRectifyMap()` + `cv2.remap()`).
   - Detections are filtered by ROI (`roi_filter_enabled`) and split into high-confidence (`>= high_thresh`) and low-confidence (`low_dets1`, `low_dets2`) candidates.

2. **Cross-Camera Deduplication (Algorithm — `deduplicator.deduplicate`)**
   - When both cameras are online and `dedup_enabled` is active, `CAM1` and `CAM2` detections within `persistence_sec` are merged into `fused_dets` so a single physical part seen by both cameras is not counted twice.

3. **Track (Algorithm — `fused_tracker.update` / ByteTrack + Spatial Anchor)**
   - `fused_tracker.update(fused_dets + low_dets1 + low_dets2, high_conf_threshold=high_thresh)` assigns and maintains `track_id` across frames.
   - `pop_newly_confirmed(fused_dets, min_hits=settings.deduplication.min_track_hits)` promotes a track to confirmed once it reaches the minimum hit count.

4. **Revise + Confirm (Algorithm — 5s `_pending_confirmations` Buffer)**
   - Newly confirmed tracks are **not** written to PostgreSQL immediately. Instead, they enter `self._pending_confirmations[tid]` with:
     - `det`: latest `Detection`
     - `initial_class`: class name at initial confirmation
     - `confirmed_ts`: timestamp of confirmation
   - On subsequent frames while the track is still active, `entry["det"]` is updated with the latest fused detection.
   - `_flush_pending_confirmations(now_ts)` finalizes a track when **either**:
     - `track_exited`: `tid not in self.fused_tracker.tracks`, **or**
     - `timed_out`: `(now_ts - entry["confirmed_ts"]) >= self._finalize_delay_sec` (5s), **or**
     - `force_all=True` (on pipeline `stop()`).
   - If `final_cls != initial_cls`, the algorithm marks:
     - `det.class_name = final_cls`
     - `det.revised = True`
     - `det.revised_from = initial_cls`
     - `det.sap_code = self._resolve_sap(det)`

5. **Finalize into Single / Batch DB Record (`mes/storage.py`)**
   - `_record_live_log(finalized, "FUSED")` writes the finalized list in a **single batched PostgreSQL transaction** (`record_detections`) into `detection_logs` (including `revised_from` and resolved `sap_code`).
   - Every 10s, `storage.refresh_analytics_rollup()` advances the incremental watermark into `analytics_hourly` (including `revised_count`), keeping dashboard analytics and reports consistent across all sessions.

---

## 2. Boundary: Algorithm vs. Model

- **Handled Algorithmically:**
  - Cross-camera duplicate suppression (`CAM1` + `CAM2`).
  - Short-term confidence flicker / track continuity (`low_dets` + `min_track_hits`).
  - In-memory class revision (`_pending_confirmations` 5s window) without flooding `detection_logs` with intermediate updates.
  - Batched DB writes and incremental `analytics_hourly` rollup.
- **Requires Model / Data / Annotation:**
  - Persistent class confusion on visually similar parts (e.g., `top_20` vs `sider_20_small` or `front_20` vs `sider_20_small`) when confidence remains high for the wrong class.
  - Severe occlusion or lighting shifts that drop detections below the low-confidence threshold.
