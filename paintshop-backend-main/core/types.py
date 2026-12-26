from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class Detection(BaseModel):
    bbox: List[int]
    confidence: float
    class_name: str
    track_id: Optional[int] = None
    color: Optional[str] = None
    size_class: Optional[str] = None
    sap_code: Optional[str] = None
    obb_corners: Optional[List[List[int]]] = None
    fused_from: Optional[str] = None
    revised: bool = False
    revised_from: Optional[str] = None

class CameraHealth(BaseModel):
    fps: float = 0.0
    online: bool = False
    reconnects: int = 0
    frame_age_sec: float = 999.0

class StationHealth(BaseModel):
    status: str
    timestamp: float
    run_mode: str
    cam1: CameraHealth
    cam2: CameraHealth
    model_name: str
    model_version: str
    model_loaded: bool = False
    model_status: str = "active"
    viewer_ai: bool = True
    viewer_undistort: bool = True
    roi_filter: bool = False
    production_enabled: bool = True
    gpu_vram_mb: int
    disk_free_gb: float

class SAPMapping(BaseModel):
    part_type: str
    size_class: str
    color: str
    sap_code: str
    description: str

class BatchInfo(BaseModel):
    batch_id: str
    camera: str
    timestamp: str
    total_frames: int
    labeled_frames: int
    progress_pct: float
    status: str
