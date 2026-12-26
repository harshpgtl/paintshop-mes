import os
import time
import asyncio
from pathlib import Path
from typing import Dict, Any, List, Optional
import cv2
from fastapi import FastAPI, HTTPException, Request, Query
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field
from core.config import settings, PROJECT_ROOT
from core.types import StationHealth, BatchInfo
from mes.pipeline import InspectionCoordinator
from mes.storage import get_storage

from contextlib import asynccontextmanager

class RotatePayload(BaseModel):
    cam: str
    rotation: int

class FlipPayload(BaseModel):
    cam: str
    flip_h: Optional[bool] = None
    flip_v: Optional[bool] = None

class ModelReloadPayload(BaseModel):
    model_path: str

class ConfidencePayload(BaseModel):
    threshold: float = Field(..., ge=0.01, le=1.0)

class ROIPayload(BaseModel):
    enabled: Optional[bool] = None
    cam1: Optional[Dict[str, int]] = None
    cam2: Optional[Dict[str, int]] = None

def create_app(coordinator: Optional[InspectionCoordinator] = None) -> FastAPI:
    """Builds and configures the FastAPI vision station server."""
    pipe = coordinator or InspectionCoordinator()
    storage = get_storage()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        pipe.start()
        yield
        pipe.stop()

    app = FastAPI(title="Flume Vision MES Station", version="1.0.0", lifespan=lifespan)

    @app.get("/")
    def root():
        return {"service": "Flume Vision MES Station", "status": "ok", "health": "/api/v1/health"}

    @app.get("/api/v1/health", response_model=StationHealth)
    def get_health():
        return pipe.get_health()

    _jpeg_cache: Dict[Tuple[str, Optional[bool], Optional[bool]], Tuple[float, bytes]] = {}

    async def stream_generator(cam_id: str, request: Request, ai: Optional[bool] = None, undistort: Optional[bool] = None):
        target_cam = pipe.cam1 if cam_id == "cam1" else pipe.cam2
        cache_key = (cam_id, ai, undistort)
        last_ts = 0.0
        while True:
            if await request.is_disconnected():
                break
            cur_ts = target_cam.latest_timestamp
            if cur_ts > 0.0 and cur_ts <= last_ts:
                await asyncio.sleep(0.005)
                continue
            last_ts = cur_ts

            cached = _jpeg_cache.get(cache_key)
            if cached is not None and cached[0] == cur_ts:
                jpeg_bytes = cached[1]
            else:
                frame = pipe.get_stream_frame(cam_id, show_ai=ai, show_undistort=undistort)
                jpeg_bytes = None
                if frame is not None:
                    ret, jpeg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
                    if ret:
                        jpeg_bytes = jpeg.tobytes()
                        _jpeg_cache[cache_key] = (cur_ts, jpeg_bytes)

            if jpeg_bytes is not None:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + jpeg_bytes + b"\r\n"
                )
            sleep_time = 0.005 if target_cam.online else 0.2
            await asyncio.sleep(sleep_time)

    @app.get("/api/v1/stream/{cam_id}")
    def get_stream(cam_id: str, request: Request, ai: Optional[bool] = None, undistort: Optional[bool] = None):
        if cam_id not in ("cam1", "cam2"):
            raise HTTPException(status_code=404, detail="Unknown camera identifier")
        return StreamingResponse(
            stream_generator(cam_id, request, ai=ai, undistort=undistort),
            media_type="multipart/x-mixed-replace; boundary=frame"
        )

    @app.post("/api/v1/controls/ai")
    def toggle_ai():
        """Toggles AI detection overlay in web viewer while production inference runs continuously."""
        if not getattr(pipe.detector, "is_loaded", False) and not pipe.viewer_ai:
            raise HTTPException(
                status_code=400,
                detail="Cannot enable AI: No model weights found in data_dir/models/ folder. Please place a .pt model inside data_dir/models/."
            )
        pipe.viewer_ai = not pipe.viewer_ai
        return {
            "viewer_ai": pipe.viewer_ai,
            "ai_enabled": pipe.viewer_ai,
            "production_inference": "active"
        }

    @app.post("/api/v1/controls/undistort")
    def toggle_undistort():
        """Toggles lens undistortion in web viewer while production undistortion runs continuously."""
        pipe.viewer_undistort = not pipe.viewer_undistort
        return {
            "viewer_undistort": pipe.viewer_undistort,
            "undistort_enabled": pipe.viewer_undistort,
            "production_undistort": "active"
        }

    @app.post("/api/v1/controls/roi")
    def toggle_roi(payload: Optional[ROIPayload] = None):
        """Toggles or configures software region of interest filter for conveyor inspection."""
        if payload is not None and payload.enabled is not None:
            pipe.roi_filter_enabled = payload.enabled
        else:
            pipe.roi_filter_enabled = not pipe.roi_filter_enabled

        if payload is not None and payload.cam1 is not None:
            pipe.roi_cam1.update(payload.cam1)
        if payload is not None and payload.cam2 is not None:
            pipe.roi_cam2.update(payload.cam2)

        return {
            "roi_filter": pipe.roi_filter_enabled,
            "roi_enabled": pipe.roi_filter_enabled,
            "cam1": pipe.roi_cam1,
            "cam2": pipe.roi_cam2
        }

    @app.post("/api/v1/controls/production")
    def toggle_production():
        """Toggles background production inference loop on or off."""
        pipe.production_enabled = not pipe.production_enabled
        mode_str = "production" if pipe.production_enabled else "stream_only"
        return {"production_enabled": pipe.production_enabled, "run_mode": mode_str}

    @app.post("/api/v1/controls/rotate")
    def rotate_camera(payload: RotatePayload):
        target = pipe.cam1 if payload.cam == "cam1" else pipe.cam2
        target.rotation = payload.rotation % 360
        return {"cam": payload.cam, "rotation": target.rotation}

    @app.post("/api/v1/controls/flip")
    def flip_camera(payload: FlipPayload):
        target = pipe.cam1 if payload.cam == "cam1" else pipe.cam2
        if payload.flip_h is not None:
            target.flip_h = payload.flip_h
        if payload.flip_v is not None:
            target.flip_v = payload.flip_v
        return {"cam": payload.cam, "flip_h": target.flip_h, "flip_v": target.flip_v}

    @app.post("/api/v1/controls/confidence")
    def set_confidence(payload: ConfidencePayload):
        pipe.detector.confidence_threshold = payload.threshold
        return {"confidence_threshold": pipe.detector.confidence_threshold}

    @app.post("/api/v1/capture/pair")
    def trigger_pair_capture():
        res = pipe.capture_pair()
        if not res.get("success"):
            raise HTTPException(status_code=500, detail=res.get("error", "Capture failed"))
        return res

    @app.get("/api/v1/sap/catalog")
    def get_sap_catalog():
        return pipe.sap_mapper.get_all()

    @app.post("/api/v1/model/reload")
    def reload_model_weights(payload: ModelReloadPayload):
        res = pipe.detector.swap_model(payload.model_path)
        if not res.get("success"):
            raise HTTPException(status_code=400, detail=res.get("error", "Model swap failed"))
        return res

    @app.get("/api/v1/dataset/batches", response_model=List[BatchInfo])
    def list_batches():
        paths = settings.storage.resolve_paths()
        bdir = paths["batches"]
        results: List[BatchInfo] = []
        if not bdir.exists():
            return results

        for p in sorted(bdir.iterdir()):
            if p.is_dir():
                frames_dir = p / "frames"
                labels_dir = p / "labels"
                total_frames = len(list(frames_dir.glob("*.png"))) if frames_dir.exists() else 0
                labeled_stems = set()
                if labels_dir.exists():
                    for f in labels_dir.glob("*.txt"):
                        if f.name not in ("label.txt", "classes.txt") and f.stat().st_size > 0:
                            labeled_stems.add(f.stem)
                    for f in labels_dir.glob("*.json"):
                        labeled_stems.add(f.stem)
                if frames_dir.exists():
                    for f in frames_dir.glob("*.json"):
                        labeled_stems.add(f.stem)

                labeled_frames = len(labeled_stems)

                pct = round((labeled_frames / total_frames) * 100.0, 1) if total_frames > 0 else 0.0
                status = "DONE" if (total_frames > 0 and labeled_frames >= total_frames) else ("IN_PROGRESS" if labeled_frames > 0 else "PENDING")
                cam_tag = "front" if "front" in p.name.lower() else ("back" if "back" in p.name.lower() else "unspecified")

                results.append(
                    BatchInfo(
                        batch_id=p.name,
                        camera=cam_tag,
                        timestamp=time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(p.stat().st_mtime)),
                        total_frames=total_frames,
                        labeled_frames=labeled_frames,
                        progress_pct=min(100.0, pct),
                        status=status
                    )
                )
        return results

    @app.get("/api/v1/mes/predictions")
    def get_predictions(limit: int = Query(default=50, ge=1, le=500)):
        return storage.get_recent(limit=limit)

    @app.get("/api/v1/mes/summary")
    def get_summary():
        return storage.get_summary()

    @app.get("/api/v1/mes/live_log")
    def get_live_log(limit: int = Query(default=50, ge=1, le=200)):
        """Returns ordered slice of recent detections for presentation logs."""
        return pipe.get_live_log(limit=limit)

    @app.get("/api/v1/mes/active")
    def get_active_detections():
        """Returns live active part detections currently under camera lenses."""
        with pipe.lock:
            now_ts = time.time()
            cam1_active = (now_ts - pipe.dets_cam1_ts <= pipe.persistence_sec) and len(pipe.dets_cam1) > 0
            cam2_active = (now_ts - pipe.dets_cam2_ts <= pipe.persistence_sec) and len(pipe.dets_cam2) > 0

            d1 = [
                {
                    "partName": d.class_name,
                    "confidence": d.confidence,
                    "sapMaterialCode": getattr(d, "sap_code", "SAP-41008450"),
                    "color": getattr(d, "color", "PURE_WHITE"),
                    "sizeClass": getattr(d, "size_class", "2.0T"),
                    "bbox": d.bbox,
                    "obb_corners": getattr(d, "obb_corners", None),
                }
                for d in pipe.dets_cam1
            ] if cam1_active else []

            d2 = [
                {
                    "partName": d.class_name,
                    "confidence": d.confidence,
                    "sapMaterialCode": getattr(d, "sap_code", "SAP-41008450"),
                    "color": getattr(d, "color", "PURE_WHITE"),
                    "sizeClass": getattr(d, "size_class", "2.0T"),
                    "bbox": d.bbox,
                    "obb_corners": getattr(d, "obb_corners", None),
                }
                for d in pipe.dets_cam2
            ] if cam2_active else []

            return {
                "cam1": d1,
                "cam2": d2,
                "has_part_cam1": cam1_active,
                "has_part_cam2": cam2_active,
            }

    return app
