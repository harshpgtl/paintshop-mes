
---

## ADR: Stopped-Line Stationary Part Re-Counting (Model + Tracker)

- **Context**: When the conveyor stops with parts in view, a borderline-confidence detection (e.g., `sidel_20` at `~75%` on `cam2`) can flicker below threshold, causing `ByteTrack` to drop the `track_id`, assign a new `track_id` when it reappears, and repeatedly log the same stationary part as a new detection.
- **Root Cause Layer**: Model confidence stability on stationary/occluded parts + Tracker (`ConveyorTracker`) lacking a stationary spatial lock.
- **Decision / Pending Fix**: Add a **Stationary Spatial Lock** in `vision/tracker.py` (suppressing re-confirmation at an already-confirmed `(class_name, cx, cy)` zone until the part moves away) alongside increasing `max_age` and improving model confidence via clean 1080p retraining.

---

## ADR: Inference & DB Hot-Path Optimizations

- **Pre-Computed Lens Undistortion (`vision/optics.py`)**: `LensUndistorter` computes `cv2.initUndistortRectifyMap(..., cv2.CV_16SC2)` once per resolution and caches it in `self.maps`, running `cv2.remap()` per frame.
- **On-Demand MJPEG Encoding & Caching (`web/server.py`)**: `cv2.imencode(".jpg", ...)` runs only inside `stream_generator` when a viewer is connected, and `_jpeg_cache` shares the encoded frame across concurrent viewers at the same timestamp.
- **60s `sap_map` Valid-Code Cache (`mes/storage.py`)**: `StorageRepository._get_valid_sap_codes()` caches valid `sap_code` keys for 60 seconds in memory, avoiding an extra `SELECT sap_code FROM sap_map` round-trip on every `detection_log` insert.
