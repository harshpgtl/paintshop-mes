import os
import sys
from pathlib import Path
from typing import Optional

PROJECT_ROOT = Path(__file__).resolve().parents[1]

def load_env_file(env_path: Optional[Path] = None):
    """Loads key-value pairs from .env into process environment variables."""
    target = env_path or (PROJECT_ROOT / ".env")
    if not target.exists():
        return
    with open(target, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                os.environ.setdefault(key.strip(), val.strip())

def append_to_env(key: str, value: str, env_path: Optional[Path] = None):
    """Updates or appends a key-value pair in the .env file."""
    target = env_path or (PROJECT_ROOT / ".env")
    lines = []
    found = False
    if target.exists():
        with open(target, "r", encoding="utf-8") as f:
            for line in f:
                if line.strip().startswith(f"{key}="):
                    lines.append(f"{key}={value}\n")
                    found = True
                else:
                    lines.append(line)
    if not found:
        lines.append(f"{key}={value}\n")
    with open(target, "w", encoding="utf-8") as f:
        f.writelines(lines)

def ensure_storage_setup(interactive: bool = True) -> Path:
    """Prompts for external storage directory on first run and bootstraps required folders."""
    load_env_file()
    data_dir = os.environ.get("DATA_DIR")
    if not data_dir:
        default_path = "D:/PaintShopData" if Path("D:/").exists() else str(PROJECT_ROOT / "data")
        if interactive and sys.stdin.isatty():
            print("\n" + "=" * 60)
            print("                 Flume First-Run Setup")
            print("=" * 60)
            print("Select external directory for videos, frame batches,")
            print("SQLite database, and MLflow/YOLO training runs:")
            print(f"[Default: {default_path}]")
            choice = input("Enter path: ").strip()
            data_dir = choice if choice else default_path
        else:
            data_dir = default_path

        os.environ["DATA_DIR"] = data_dir
        os.environ.setdefault("MLFLOW_TRACKING_URI", f"file:///{data_dir}/mlruns")
        append_to_env("DATA_DIR", data_dir)
        append_to_env("MLFLOW_TRACKING_URI", f"file:///{data_dir}/mlruns")

    base = Path(data_dir)
    for sub in ["01_recording", "02_ready", "03_archive", "batches", "models", "base_models", "runs", "mlruns"]:
        (base / sub).mkdir(parents=True, exist_ok=True)

    return base