import argparse
import hashlib
import json
import os
import shutil
import time
from pathlib import Path
from typing import Optional


def compute_sha256(file_path: Path) -> str:
    """Computes the SHA256 hex digest of a model weight file."""
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def apply_linux_safeguards(device: str, cudnn_benchmark: bool = False) -> None:
    """Configures cuDNN benchmark mode and resets CUDA memory stats for WSL2 GPU throughput."""
    if str(device) not in ("cpu", "-1"):
        try:
            import torch
            if torch.cuda.is_available():
                if os.environ.get("FLUME_ENV", "").strip().lower() == "production":
                    torch.cuda.set_per_process_memory_fraction(0.45, 0)
                torch.backends.cudnn.benchmark = cudnn_benchmark
                torch.cuda.reset_peak_memory_stats()
        except Exception:
            pass


def disable_ultralytics_background_sync() -> None:
    """Disables Ultralytics background integrations during headless WSL2 training."""
    try:
        from ultralytics import settings as ultralytics_settings
        ultralytics_settings.update({
            "mlflow": False,
            "sync": False,
            "clearml": False,
            "comet": False,
            "dvc": False
        })
    except Exception:
        pass


def sync_dataset_to_ext4(src_dataset_dir: Path, dst_dataset_dir: Path) -> Path:
    """Mirrors the pre-resized YOLO dataset from Windows mount into native Linux ext4 storage."""
    if not src_dataset_dir.exists():
        raise FileNotFoundError(f"Source dataset directory not found: {src_dataset_dir}")
    if dst_dataset_dir.exists():
        shutil.rmtree(dst_dataset_dir)
    shutil.copytree(src_dataset_dir, dst_dataset_dir)

    yaml_path = dst_dataset_dir / "data.yaml"
    if not yaml_path.exists():
        raise FileNotFoundError(f"Dataset YAML missing after sync: {yaml_path}")

    lines = yaml_path.read_text(encoding="utf-8").splitlines()
    updated = [
        f"path: {dst_dataset_dir.as_posix()}" if line.startswith("path:") else line
        for line in lines
    ]
    yaml_path.write_text("\n".join(updated) + "\n", encoding="utf-8")
    return yaml_path


def stage_base_weights(model_arg: str, work_root: Path) -> str:
    """Copies base weights into native Linux ext4 when pointing to a Windows mount path."""
    candidate = Path(model_arg)
    if candidate.exists():
        target = work_root / candidate.name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(candidate, target)
        return str(target)
    return model_arg


def run_linux_training(
    src_data_yaml: str,
    model_name: str,
    epochs: int,
    batch_size: int,
    imgsz: int,
    device: str,
    workers: int,
    cache: bool,
    amp: bool,
    plots: bool,
    val_interval: int,
    project_run_name: str,
    staging_dir: str,
    cudnn_benchmark: bool = False,
    note: str = ""
) -> dict:
    """Executes YOLO OBB training inside Linux ext4 and exports artifacts to Windows staging."""
    apply_linux_safeguards(device, cudnn_benchmark=cudnn_benchmark)
    disable_ultralytics_background_sync()

    from ultralytics import YOLO
    import torch

    work_root = Path.home() / "flume_train"
    ext4_dataset_dir = work_root / "dataset"
    ext4_runs_dir = work_root / "runs" / "train"
    ext4_runs_dir.mkdir(parents=True, exist_ok=True)

    src_dataset_dir = Path(src_data_yaml).parent
    local_yaml = sync_dataset_to_ext4(src_dataset_dir, ext4_dataset_dir)
    local_model = stage_base_weights(model_name, work_root)

    model = YOLO(local_model)

    if val_interval > 1:
        def apply_val_cadence(trainer):
            epoch_num = trainer.epoch + 1
            should_val = (epoch_num % val_interval == 0) or (epoch_num >= trainer.epochs)
            trainer.args.val = should_val
            if not should_val:
                trainer.fitness = None

        model.add_callback("on_train_epoch_end", apply_val_cadence)

    t_start = time.perf_counter()
    results = model.train(
        data=str(local_yaml),
        epochs=epochs,
        batch=batch_size,
        imgsz=imgsz,
        device=device,
        workers=workers,
        cache=cache,
        amp=amp,
        plots=plots,
        project=str(ext4_runs_dir),
        name=project_run_name,
        exist_ok=True,
        verbose=True
    )
    total_duration_sec = time.perf_counter() - t_start

    metrics = {
        "total_duration_sec": round(total_duration_sec, 3),
        "avg_epoch_sec": round(total_duration_sec / max(1, epochs), 3)
    }

    if str(device) not in ("cpu", "-1") and torch.cuda.is_available():
        try:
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

    run_dir = ext4_runs_dir / project_run_name
    stage_out = Path(staging_dir)
    stage_out.mkdir(parents=True, exist_ok=True)

    staged_weights: Optional[Path] = None
    best_pt = run_dir / "weights" / "best.pt"
    if best_pt.exists():
        staged_weights = stage_out / "best.pt"
        shutil.copy2(best_pt, staged_weights)

    results_csv = run_dir / "results.csv"
    if results_csv.exists():
        shutil.copy2(results_csv, stage_out / "results.csv")

    summary = {
        "runner": "wsl2_ubuntu_ext4",
        "cuda_device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu",
        "cpu_count": os.cpu_count(),
        "metrics": metrics,
        "weights_sha256": compute_sha256(staged_weights) if staged_weights else "",
        "note": note
    }
    summary_path = stage_out / "run_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"WSL2 training complete. Duration={metrics['total_duration_sec']}s Summary={summary_path}")
    return summary


def main() -> None:
    """CLI entrypoint executed inside WSL2 Linux Python venv."""
    parser = argparse.ArgumentParser(description="WSL2 Headless YOLO OBB Trainer")
    parser.add_argument("--data", type=str, required=True, help="WSL path to source data.yaml")
    parser.add_argument("--model", type=str, default="yolo11n-obb.pt", help="Base weights path or name")
    parser.add_argument("--epochs", type=int, default=35, help="Training epochs")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image resolution")
    parser.add_argument("--device", type=str, default="0", help="Computation device")
    parser.add_argument("--workers", type=int, default=6, help="DataLoader fork workers")
    parser.add_argument("--cache", action="store_true", default=True, help="Cache images in RAM")
    parser.add_argument("--no-cache", dest="cache", action="store_false", help="Disable RAM cache")
    parser.add_argument("--amp", action="store_true", default=True, help="Enable AMP FP16")
    parser.add_argument("--no-amp", dest="amp", action="store_false", help="Disable AMP")
    parser.add_argument("--plots", action="store_true", default=False, help="Enable training plots")
    parser.add_argument("--val-interval", type=int, default=5, help="Validation epoch interval")
    parser.add_argument("--project-run-name", type=str, default="wsl2_optim", help="Run output name")
    parser.add_argument("--staging-dir", type=str, required=True, help="WSL path for output staging")
    parser.add_argument("--cudnn-benchmark", action="store_true", default=False, help="Enable cuDNN exhaustive autotuner")
    parser.add_argument("--note", type=str, default="", help="Run description note")
    args = parser.parse_args()

    run_linux_training(
        src_data_yaml=args.data,
        model_name=args.model,
        epochs=args.epochs,
        batch_size=args.batch,
        imgsz=args.imgsz,
        device=args.device,
        workers=args.workers,
        cache=args.cache,
        amp=args.amp,
        plots=args.plots,
        val_interval=args.val_interval,
        project_run_name=args.project_run_name,
        staging_dir=args.staging_dir,
        cudnn_benchmark=args.cudnn_benchmark,
        note=args.note
    )


if __name__ == "__main__":
    main()
