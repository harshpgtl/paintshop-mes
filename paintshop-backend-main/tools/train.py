import argparse
import csv
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Optional
import mlflow
from ultralytics import YOLO, settings as ultralytics_settings

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings
from tools.dataset import prepare_resized_dataset

class FlumeYOLOOBBModel(mlflow.pyfunc.PythonModel):
    """MLflow PyFunc wrapper around Ultralytics YOLO11-OBB detector weights."""

    def load_context(self, context: Any) -> None:
        """Loads YOLO11-OBB weights from MLflow logged model artifacts."""
        from ultralytics import YOLO as UltralyticsYOLO
        self.model = UltralyticsYOLO(context.artifacts["weights"])

    def predict(self, context: Any, model_input: Any, params: Optional[dict] = None) -> list:
        """Runs oriented bounding box predictions on input images or paths."""
        return self.model.predict(model_input)

def get_default_device() -> str:
    """Returns cuda device identifier if available, else cpu."""
    try:
        import torch
        return "0" if torch.cuda.is_available() else "cpu"
    except ImportError:
        return "cpu"

def compute_sha256(file_path: Path) -> str:
    """Computes the SHA256 hex digest of a model weight file."""
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

def get_git_metadata() -> dict:
    """Captures active git branch and commit hash for model provenance tracking."""
    meta = {"branch": "unknown", "commit": "unknown"}
    try:
        meta["branch"] = subprocess.check_output(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=str(PROJECT_ROOT), text=True
        ).strip()
        meta["commit"] = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], cwd=str(PROJECT_ROOT), text=True
        ).strip()
    except Exception:
        pass
    return meta

def build_default_run_name(project_run_name: str, batch_size: int, epochs: int, imgsz: int) -> str:
    """Builds a descriptive MLflow run name capturing variant, batch, epochs, resolution, and time."""
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    return f"{project_run_name}_b{batch_size}_e{epochs}_{imgsz}px_{stamp}"

def build_run_note(
    project_run_name: str,
    git_meta: dict,
    run_params: dict,
    metrics: dict,
    weights_path: Optional[Path],
    custom_note: str = ""
) -> str:
    """Formats a readable markdown summary note for the MLflow run description panel."""
    lines = []
    if custom_note.strip():
        lines.append(custom_note.strip())
        lines.append("")
    lines.append(f"### Run Summary (`{project_run_name}`)")
    lines.append(f"- **Branch / Commit**: `{git_meta['branch']}` (`{git_meta['commit']}`)")
    lines.append(f"- **Dataset**: `{run_params.get('data_yaml')}` (`pre_resize={run_params.get('pre_resize')}`, `cache={run_params.get('cache')}`)")
    lines.append(f"- **Schedule**: `epochs={run_params.get('epochs')}`, `batch={run_params.get('batch_size')}`, `imgsz={run_params.get('imgsz')}`, `val_interval={run_params.get('val_interval')}`, `amp={run_params.get('amp')}`")
    if metrics:
        dur = metrics.get("total_duration_sec", "n/a")
        avg_ep = metrics.get("avg_epoch_sec", "n/a")
        vram = metrics.get("peak_vram_mb", "n/a")
        p_val = metrics.get("metrics/precision_B", "n/a")
        r_val = metrics.get("metrics/recall_B", "n/a")
        m50 = metrics.get("metrics/mAP50_B", metrics.get("obb_map50", "n/a"))
        m50_95 = metrics.get("metrics/mAP50-95_B", metrics.get("obb_map50_95", "n/a"))
        lines.append(f"- **Speed and VRAM**: `{dur}s` total (`{avg_ep}s`/epoch), peak VRAM `{vram} MB`")
        lines.append(f"- **Validation Metrics**: mAP50=`{m50}`, mAP50-95=`{m50_95}`, Precision=`{p_val}`, Recall=`{r_val}`")
    if weights_path is not None:
        lines.append(f"- **Saved Weights**: `{weights_path}`")
    return "\n".join(lines)

def update_model_manifest(
    version_key: str,
    weight_path: Path,
    trained_at: str,
    run_id: str,
    params: dict,
    metrics: dict,
    promote_default: bool = True
) -> Path:
    """Records trained model metadata and SHA256 checksum in <data_dir>/models/manifest.json."""
    models_dir = settings.storage.resolve_paths()["models"]
    manifest_path = models_dir / "manifest.json"
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        manifest = {"active_default": version_key, "default_paths": {}, "models": {}}

    try:
        rel_path = weight_path.relative_to(models_dir.parent).as_posix()
    except ValueError:
        rel_path = str(weight_path)

    sha = compute_sha256(weight_path)
    git_meta = get_git_metadata()
    manifest["models"][version_key] = {
        "path": rel_path,
        "sha256": sha,
        "size_bytes": weight_path.stat().st_size,
        "trained_at": trained_at,
        "git_branch": git_meta["branch"],
        "git_commit": git_meta["commit"],
        "mlflow_run_id": run_id,
        "params": params,
        "metrics": metrics
    }
    if promote_default:
        manifest["active_default"] = version_key
        manifest.setdefault("default_paths", {})
        manifest["default_paths"]["settings_yaml"] = "models/best.pt"
        manifest["default_paths"]["registry_yaml"] = "models/best.pt"
        manifest["default_paths"]["active_sha256"] = sha

    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest_path

def apply_system_safeguards(device: str) -> None:
    """Configures process scheduling and cuDNN benchmarking for sustained GPU throughput."""
    try:
        import psutil
        proc = psutil.Process()
        proc.nice(psutil.NORMAL_PRIORITY_CLASS)
    except Exception:
        pass

    if str(device) not in ("cpu", "-1"):
        try:
            import torch
            if torch.cuda.is_available():
                torch.backends.cudnn.benchmark = True
                torch.cuda.reset_peak_memory_stats()
        except Exception:
            pass

def disable_ultralytics_background_sync() -> None:
    """Disables Ultralytics background telemetry callbacks that destabilize Windows Python 3.15."""
    try:
        ultralytics_settings.update({
            "mlflow": False,
            "sync": False,
            "clearml": False,
            "comet": False,
            "dvc": False
        })
    except Exception:
        pass

def log_csv_metrics_to_mlflow(results_csv: Path) -> None:
    """Streams per-epoch training and validation metrics from results.csv into the active MLflow run."""
    if not results_csv.exists():
        return
    with open(results_csv, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            raw_epoch = (row.get("epoch") or "").strip()
            if not raw_epoch:
                continue
            try:
                step = int(float(raw_epoch))
            except ValueError:
                continue
            for col, val in row.items():
                clean_col = col.strip()
                if clean_col in ("epoch", ""):
                    continue
                val_str = (val or "").strip()
                if not val_str:
                    continue
                try:
                    num_val = float(val_str)
                except ValueError:
                    continue
                safe_key = clean_col.replace("(", "_").replace(")", "").replace(" ", "_")
                mlflow.log_metric(safe_key, num_val, step=step)

def run_training(
    data_path: str = "D:/PaintShopData/yolo_dataset/data.yaml",
    model_name: str = "yolo11n-obb.pt",
    epochs: int = 35,
    batch_size: int = 16,
    imgsz: int = 640,
    device: str = "0",
    workers: int = 0,
    cache: bool = True,
    amp: bool = True,
    plots: bool = False,
    pre_resize: bool = True,
    val_interval: int = 5,
    run_name: str = "",
    project_run_name: str = "safety_optim",
    weights_dest: str = "models/safety-optim/best.pt",
    promote_default: bool = True,
    note: str = ""
) -> dict:
    """Executes optimized YOLO OBB fine-tuning and logs metrics, notes, and registered models to MLflow."""
    apply_system_safeguards(device)
    disable_ultralytics_background_sync()

    os.environ["MLFLOW_ALLOW_FILE_STORE"] = "true"
    os.environ["MLFLOW_DISABLE_AGENT_HINT"] = "1"
    paths = settings.storage.resolve_paths()
    db_path = paths["root"] / "mlflow.db"
    mlflow.set_tracking_uri(f"sqlite:///{db_path.as_posix()}")
    mlflow.set_experiment("flume_obb_inspection")

    active_data_path = data_path
    if pre_resize:
        src_yaml = Path(data_path)
        src_dir = src_yaml.parent
        dst_dir = src_dir.parent / f"{src_dir.name}_{imgsz}"
        if src_dir.exists():
            resized_yaml = prepare_resized_dataset(src_dir, dst_dir, max_dim=imgsz)
            active_data_path = str(resized_yaml)

    model = YOLO(model_name)

    if val_interval > 1:
        def apply_val_cadence(trainer):
            epoch_num = trainer.epoch + 1
            should_val = (epoch_num % val_interval == 0) or (epoch_num >= trainer.epochs)
            trainer.args.val = should_val
            if not should_val:
                trainer.fitness = None

        model.add_callback("on_train_epoch_end", apply_val_cadence)

    git_meta = get_git_metadata()
    resolved_run_name = run_name.strip() or build_default_run_name(project_run_name, batch_size, epochs, imgsz)

    run_params = {
        "base_model": model_name,
        "epochs": epochs,
        "batch_size": batch_size,
        "imgsz": imgsz,
        "device": device,
        "workers": workers,
        "cache": cache,
        "amp": amp,
        "plots": plots,
        "pre_resize": pre_resize,
        "val_interval": val_interval,
        "cudnn_benchmark": True,
        "data_yaml": active_data_path,
        "git_branch": git_meta["branch"],
        "git_commit": git_meta["commit"]
    }

    with mlflow.start_run(run_name=resolved_run_name) as active_run:
        mlflow.log_params(run_params)
        mlflow.set_tag("mlflow.note.content", build_run_note(project_run_name, git_meta, run_params, {}, None, note))

        t_start = time.perf_counter()
        results = model.train(
            data=active_data_path,
            epochs=epochs,
            batch=batch_size,
            imgsz=imgsz,
            device=device,
            workers=workers,
            cache=cache,
            amp=amp,
            plots=plots,
            project=str(paths["runs"] / "train"),
            name=project_run_name,
            exist_ok=True,
            verbose=True
        )
        total_duration_sec = time.perf_counter() - t_start
        trained_at = datetime.now().astimezone().isoformat(timespec="seconds")

        metrics = {
            "total_duration_sec": round(total_duration_sec, 3),
            "avg_epoch_sec": round(total_duration_sec / max(1, epochs), 3)
        }

        if str(device) not in ("cpu", "-1"):
            try:
                import torch
                if torch.cuda.is_available():
                    peak_mb = torch.cuda.max_memory_allocated() / (1024.0 * 1024.0)
                    metrics["peak_vram_mb"] = round(peak_mb, 2)
            except Exception:
                pass

        res_dict = getattr(results, "results_dict", {}) or {}
        for k, v in res_dict.items():
            clean_k = k.replace("(", "_").replace(")", "").replace(" ", "_").strip()
            try:
                metrics[clean_k] = float(v)
            except (ValueError, TypeError):
                pass

        obb_metrics = getattr(results, "obb", None)
        if obb_metrics:
            if hasattr(obb_metrics, "map50"):
                metrics["obb_map50"] = float(obb_metrics.map50)
            if hasattr(obb_metrics, "map"):
                metrics["obb_map50_95"] = float(obb_metrics.map)

        run_dir = paths["runs"] / "train" / project_run_name
        log_csv_metrics_to_mlflow(run_dir / "results.csv")

        for m_name, m_val in metrics.items():
            mlflow.log_metric(m_name, m_val)

        if (run_dir / "results.csv").exists():
            mlflow.log_artifact(str(run_dir / "results.csv"), artifact_path="logs")

        target_weights = None
        best_pt = run_dir / "weights" / "best.pt"
        if best_pt.exists():
            mlflow.log_artifact(str(best_pt), artifact_path="weights")
            from core.config import resolve_model_path
            target_weights = resolve_model_path(weights_dest)
            target_weights.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(best_pt, target_weights)
            if promote_default:
                flume_models = settings.storage.resolve_paths()["models"]
                flume_models.mkdir(parents=True, exist_ok=True)
                shutil.copy2(best_pt, flume_models / "best.pt")
            mlflow.pyfunc.log_model(
                name=resolved_run_name,
                python_model=FlumeYOLOOBBModel(),
                artifacts={"weights": str(target_weights)},
                registered_model_name="flume_yolo11n_obb",
                params=run_params,
                tags={"branch": git_meta["branch"], "commit": git_meta["commit"]},
                pip_requirements=["ultralytics", "torch"]
            )
            update_model_manifest(
                version_key=project_run_name,
                weight_path=target_weights,
                trained_at=trained_at,
                run_id=active_run.info.run_id,
                params=run_params,
                metrics=metrics,
                promote_default=promote_default
            )
            print(f"Saved optimized Flume weights: {target_weights}")

        mlflow.set_tag(
            "mlflow.note.content",
            build_run_note(project_run_name, git_meta, run_params, metrics, target_weights, note)
        )
        print(f"MLflow Run ID: {active_run.info.run_id}")
        return metrics

def main():
    """Command line runner for MLflow tracked optimized YOLO training."""
    parser = argparse.ArgumentParser(description="Flume Optimized YOLO OBB Training with MLflow")
    parser.add_argument("--data", type=str, default="D:/PaintShopData/yolo_dataset/data.yaml", help="Path to data.yaml")
    parser.add_argument("--model", type=str, default="yolo11n-obb.pt", help="Base model weights")
    parser.add_argument("--epochs", type=int, default=35, help="Training epochs")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image resolution")
    parser.add_argument("--device", type=str, default=get_default_device(), help="Computation device")
    parser.add_argument("--workers", type=int, default=0, help="DataLoader background workers")
    parser.add_argument("--cache", action="store_true", default=True, help="Cache pre-resized images in RAM")
    parser.add_argument("--no-cache", dest="cache", action="store_false", help="Disable RAM caching")
    parser.add_argument("--amp", action="store_true", default=True, help="Enable automatic mixed precision FP16")
    parser.add_argument("--no-amp", dest="amp", action="store_false", help="Disable automatic mixed precision")
    parser.add_argument("--plots", action="store_true", default=False, help="Enable matplotlib plotting during train")
    parser.add_argument("--pre-resize", action="store_true", default=True, help="Pre-resize dataset images to imgsz before training")
    parser.add_argument("--no-pre-resize", dest="pre_resize", action="store_false", help="Skip dataset pre-resizing")
    parser.add_argument("--val-interval", type=int, default=5, help="Run validation every N epochs")
    parser.add_argument("--run-name", type=str, default="", help="Optional custom MLflow run name")
    parser.add_argument("--note", type=str, default="", help="Optional note added to MLflow run description")
    parser.add_argument("--project-run-name", type=str, default="safety_optim", help="Ultralytics run output subfolder")
    parser.add_argument("--weights-dest", type=str, default="models/safety-optim/best.pt", help="Destination path for trained best.pt")
    parser.add_argument("--no-promote", dest="promote_default", action="store_false", default=True, help="Do not overwrite models/best.pt and models/model.pt")
    args = parser.parse_args()

    metrics = run_training(
        data_path=args.data,
        model_name=args.model,
        epochs=args.epochs,
        batch_size=args.batch,
        imgsz=args.imgsz,
        device=args.device,
        workers=args.workers,
        cache=args.cache,
        amp=args.amp,
        plots=args.plots,
        pre_resize=args.pre_resize,
        val_interval=args.val_interval,
        run_name=args.run_name,
        project_run_name=args.project_run_name,
        weights_dest=args.weights_dest,
        promote_default=args.promote_default,
        note=args.note
    )
    print("Training finished successfully. Metrics:", metrics)

if __name__ == "__main__":
    main()
