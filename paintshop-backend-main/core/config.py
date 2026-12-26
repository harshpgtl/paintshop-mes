import os
from pathlib import Path
from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field
import yaml
from core.setup import load_env_file, ensure_storage_setup

PROJECT_ROOT = Path(__file__).resolve().parents[1]
load_env_file()

class CameraSettings(BaseModel):
    id: str
    name: str
    ip: str
    port: int = 554
    main_rtsp_url: Optional[str] = None
    sub_rtsp_url: str
    rotation: int = 270
    flip_h: bool = False
    flip_v: bool = False

class ModelSettings(BaseModel):
    name: str = "yolo11n"
    version: str = "1.0.0"
    path: str = "models/best.pt"
    confidence_threshold: float = 0.25
    device: str = "auto"
    warmup_iterations: int = 2

class ServerSettings(BaseModel):
    host: str = "0.0.0.0"
    port: int = 8000
    run_mode: str = "production"
    environment: str = "development"
    stream_mode: str = "main"

class RecordingSettings(BaseModel):
    enabled: bool = True
    segment_mins: int = 15
    fps: float = 20.0

class DeduplicationSettings(BaseModel):
    enabled: bool = True
    shared_classes: List[str] = Field(default_factory=lambda: ["sidel_20", "valve_20", "cabinet", "base_w"])
    homography_path: str = "config/calibration/cam2_to_cam1_homography.json"
    mirror_x: bool = False
    offset_u: float = 0.0
    offset_v: float = 0.0
    time_window_sec: float = 0.35
    dist_threshold: float = 0.14
    scale_threshold: float = 0.22
    min_track_hits: int = 8

class StorageSettings(BaseModel):
    data_dir: Path = Field(default_factory=lambda: Path(os.environ.get("DATA_DIR", ensure_storage_setup(interactive=False))))

    def resolve_paths(self):
        """Creates standard storage directories if they do not exist."""
        base = Path(self.data_dir)
        rec_dir = base / "01_recording"
        ready_dir = base / "02_ready"
        archive_dir = base / "03_archive"
        batches_dir = base / "batches"
        models_dir = base / "models"
        base_models_dir = base / "base_models"
        is_prod = os.environ.get("FLUME_ENV", "").strip().lower() == "production"
        dirs_to_create = [rec_dir, ready_dir, archive_dir] if is_prod else [rec_dir, ready_dir, archive_dir, batches_dir, models_dir, base_models_dir, base / "runs", base / "mlruns"]
        for p in dirs_to_create:
            p.mkdir(parents=True, exist_ok=True)
        return {
            "root": base,
            "recording": rec_dir,
            "ready": ready_dir,
            "archive": archive_dir,
            "batches": batches_dir,
            "models": models_dir,
            "base_models": base_models_dir,
            "runs": base / "runs",
            "mlruns": base / "mlruns",
            "db": base / "storage.db"
        }

class AppConfig(BaseModel):
    server: ServerSettings = Field(default_factory=ServerSettings)
    model: ModelSettings = Field(default_factory=ModelSettings)
    recording: RecordingSettings = Field(default_factory=RecordingSettings)
    deduplication: DeduplicationSettings = Field(default_factory=DeduplicationSettings)
    storage: StorageSettings = Field(default_factory=StorageSettings)
    cam1: CameraSettings = Field(
        default_factory=lambda: CameraSettings(
            id="cam1",
            name="Front Camera",
            ip="CAM1_IP",
            main_rtsp_url="rtsp://USER:PASSWORD@CAM1_IP:554/unicast/c1/s0/live",
            sub_rtsp_url="rtsp://USER:PASSWORD@CAM1_IP:554/media/video2",
            rotation=270
        )
    )
    cam2: CameraSettings = Field(
        default_factory=lambda: CameraSettings(
            id="cam2",
            name="Back Camera",
            ip="CAM2_IP",
            main_rtsp_url="rtsp://USER:PASSWORD@CAM2_IP:554/unicast/c1/s0/live",
            sub_rtsp_url="rtsp://USER:PASSWORD@CAM2_IP:554/media/video2",
            rotation=270
        )
    )

class SettingsManager:
    def __init__(self, config_path: Optional[Path] = None):
        self.config_path = config_path or (PROJECT_ROOT / "config" / "settings.yaml")
        self.config = self._load()

    def _load(self) -> AppConfig:
        """Loads configuration from YAML with environment overrides."""
        cfg_dict: Dict[str, Any] = {}
        if self.config_path.exists():
            with open(self.config_path, "r", encoding="utf-8") as f:
                cfg_dict = yaml.safe_load(f) or {}

        if "DATA_DIR" in os.environ:
            cfg_dict.setdefault("storage", {})["data_dir"] = os.environ["DATA_DIR"]
        if "RUN_MODE" in os.environ:
            cfg_dict.setdefault("server", {})["run_mode"] = os.environ["RUN_MODE"]
        if "PORT" in os.environ:
            cfg_dict.setdefault("server", {})["port"] = int(os.environ["PORT"])
        if "FLUME_ENV" in os.environ:
            cfg_dict.setdefault("server", {})["environment"] = os.environ["FLUME_ENV"].strip().lower()
        if "STREAM_MODE" in os.environ:
            cfg_dict.setdefault("server", {})["stream_mode"] = os.environ["STREAM_MODE"].strip().lower()
        if "MODEL_PATH" in os.environ:
            cfg_dict.setdefault("model", {})["path"] = os.environ["MODEL_PATH"].strip()

        for cam_key, env_prefix in (("cam1", "CAM1"), ("cam2", "CAM2")):
            cam_dict = cfg_dict.setdefault(cam_key, {})
            if f"{env_prefix}_IP" in os.environ:
                cam_dict["ip"] = os.environ[f"{env_prefix}_IP"]
            if f"{env_prefix}_MAIN_RTSP_URL" in os.environ:
                cam_dict["main_rtsp_url"] = os.environ[f"{env_prefix}_MAIN_RTSP_URL"]
            if f"{env_prefix}_SUB_RTSP_URL" in os.environ:
                cam_dict["sub_rtsp_url"] = os.environ[f"{env_prefix}_SUB_RTSP_URL"]

        return AppConfig(**cfg_dict)

    def get(self) -> AppConfig:
        """Returns the current active application configuration."""
        return self.config

    def save(self):
        """Serializes current configuration to YAML."""
        self.config_path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.config_path, "w", encoding="utf-8") as f:
            yaml.safe_dump(self.config.model_dump(mode="json"), f)

settings = SettingsManager().get()


def resolve_model_path(path_str: str, storage_cfg: Optional[StorageSettings] = None) -> Path:
    """Resolves trained model paths inside <data_dir>/models when using relative or models/ paths."""
    p = Path(path_str)
    if p.is_absolute():
        return p
    models_dir = (storage_cfg or settings.storage).resolve_paths()["models"]
    parts = p.parts
    if parts and parts[0].lower() == "models":
        rel = Path(*parts[1:]) if len(parts) > 1 else Path("best.pt")
        return models_dir / rel
    if len(parts) == 1:
        return models_dir / p
    return p


def resolve_base_model_path(model_arg: str, storage_cfg: Optional[StorageSettings] = None) -> Path:
    """Resolves base pretrained weights inside <data_dir>/base_models for bare filenames."""
    p = Path(model_arg)
    if p.is_absolute() or len(p.parts) > 1:
        return p
    base_models_dir = (storage_cfg or settings.storage).resolve_paths()["base_models"]
    return base_models_dir / p
