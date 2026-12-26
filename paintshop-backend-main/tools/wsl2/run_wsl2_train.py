import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings
from tools.dataset import prepare_resized_dataset


def win_to_wsl_path(win_path: Path) -> str:
    """Translates an absolute Windows drive path into a WSL2 /mnt/<drive>/ POSIX path."""
    resolved = win_path.resolve()
    drive = resolved.drive.rstrip(":").lower()
    rel = resolved.as_posix().split(":", 1)[1].lstrip("/")
    return f"/mnt/{drive}/{rel}"


def resolve_pre_resized_yaml(data_path: Path, imgsz: int, pre_resize: bool, refresh_dataset: bool) -> Path:
    """Reuses existing pre-resized dataset when available or prepares it on Windows when needed."""
    if not pre_resize:
        return data_path
    src_dir = data_path.parent
    dst_dir = src_dir.parent / f"{src_dir.name}_{imgsz}"
    dst_yaml = dst_dir / "data.yaml"
    if dst_yaml.exists() and not refresh_dataset:
        return dst_yaml
    if src_dir.exists():
        return prepare_resized_dataset(src_dir, dst_dir, max_dim=imgsz)
    return data_path


def run_wsl2_orchestrated_training(args: argparse.Namespace) -> dict:
    """Launches headless WSL2 Linux training and imports outputs into Windows MLflow and manifest."""
    os.environ["MLFLOW_ALLOW_FILE_STORE"] = "true"
    os.environ["MLFLOW_DISABLE_AGENT_HINT"] = "1"
    os.environ["MLFLOW_DISABLE_TELEMETRY"] = "true"

    import mlflow
    from tools.train import (
        FlumeYOLOOBBModel,
        build_default_run_name,
        build_run_note,
        get_git_metadata,
        log_csv_metrics_to_mlflow,
        update_model_manifest,
    )

    paths = settings.storage.resolve_paths()
    active_yaml = resolve_pre_resized_yaml(Path(args.data), args.imgsz, args.pre_resize, args.refresh_dataset)

    git_meta = get_git_metadata()
    resolved_run_name = args.run_name.strip() or build_default_run_name(
        args.project_run_name, args.batch, args.epochs, args.imgsz
    )

    win_staging_dir = paths["root"] / "wsl2_staging" / resolved_run_name
    win_staging_dir.mkdir(parents=True, exist_ok=True)

    wsl_script = win_to_wsl_path(PROJECT_ROOT / "tools" / "wsl2" / "train_linux.py")
    wsl_data = win_to_wsl_path(active_yaml)
    wsl_staging = win_to_wsl_path(win_staging_dir)

    from core.config import resolve_base_model_path, resolve_model_path
    model_candidate = resolve_base_model_path(args.model)
    wsl_model = win_to_wsl_path(model_candidate)

    linux_cmd_parts = [
        args.venv_python,
        wsl_script,
        "--data", wsl_data,
        "--model", wsl_model,
        "--epochs", str(args.epochs),
        "--batch", str(args.batch),
        "--imgsz", str(args.imgsz),
        "--device", args.device,
        "--workers", str(args.workers),
        "--val-interval", str(args.val_interval),
        "--project-run-name", args.project_run_name,
        "--staging-dir", wsl_staging,
        "--cache" if args.cache else "--no-cache",
        "--amp" if args.amp else "--no-amp"
    ]
    if args.plots:
        linux_cmd_parts.append("--plots")
    if args.cudnn_benchmark:
        linux_cmd_parts.append("--cudnn-benchmark")
    if args.note:
        linux_cmd_parts.extend(["--note", args.note])

    quoted_cmd = " ".join(
        part if part.startswith("~/") else shlex.quote(part)
        for part in linux_cmd_parts
    )
    print(f"Starting WSL2 headless training on distro={args.distro} workers={args.workers}...")
    subprocess.run(["wsl.exe", "-d", args.distro, "--", "bash", "-lc", quoted_cmd], check=True)

    summary_path = win_staging_dir / "run_summary.json"
    if not summary_path.exists():
        raise FileNotFoundError(f"Expected WSL2 run summary missing: {summary_path}")
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    metrics = summary.get("metrics", {})

    db_path = paths["root"] / "mlflow.db"
    mlflow.set_tracking_uri(f"sqlite:///{db_path.as_posix()}")
    mlflow.set_experiment("flume_obb_inspection")

    classes_str = "None"
    try:
        import yaml
        with open(active_yaml, "r", encoding="utf-8") as yf:
            ydata = yaml.safe_load(yf) or {}
        names = ydata.get("names", {})
        if isinstance(names, dict):
            classes_str = ", ".join(str(names[k]) for k in sorted(names.keys(), key=lambda x: int(x)))
        elif isinstance(names, list):
            classes_str = ", ".join(str(x) for x in names)
        if len(classes_str) > 500:
            classes_str = classes_str[:497] + "..."
    except Exception:
        pass

    run_params = {
        "runner": "wsl2_ubuntu_ext4",
        "distro": args.distro,
        "base_model": args.model,
        "classes": classes_str,
        "epochs": args.epochs,
        "batch_size": args.batch,
        "imgsz": args.imgsz,
        "device": args.device,
        "workers": args.workers,
        "cache": args.cache,
        "amp": args.amp,
        "plots": args.plots,
        "pre_resize": args.pre_resize,
        "val_interval": args.val_interval,
        "cudnn_benchmark": args.cudnn_benchmark,
        "data_yaml": str(active_yaml),
        "git_branch": git_meta["branch"],
        "git_commit": git_meta["commit"]
    }

    trained_at = datetime.now().astimezone().isoformat(timespec="seconds")
    staged_best = win_staging_dir / "best.pt"
    staged_csv = win_staging_dir / "results.csv"

    with mlflow.start_run(run_name=resolved_run_name) as active_run:
        mlflow.log_params(run_params)
        log_csv_metrics_to_mlflow(staged_csv)

        for m_name, m_val in metrics.items():
            mlflow.log_metric(m_name, m_val)

        if staged_csv.exists():
            mlflow.log_artifact(str(staged_csv), artifact_path="logs")

        target_weights = None
        if staged_best.exists():
            mlflow.log_artifact(str(staged_best), artifact_path="weights")
            target_weights = resolve_model_path(args.weights_dest)
            target_weights.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(staged_best, target_weights)

            if args.promote:
                flume_models = paths["models"]
                flume_models.mkdir(parents=True, exist_ok=True)
                shutil.copy2(staged_best, flume_models / "best.pt")

            model_stem = Path(args.model).stem.replace("-", "_").lower()
            reg_name = f"flume_{model_stem}" if model_stem.startswith("yolo") else "flume_yolo11n_obb"
            mlflow.pyfunc.log_model(
                name=resolved_run_name,
                python_model=FlumeYOLOOBBModel(),
                artifacts={"weights": str(target_weights)},
                registered_model_name=reg_name,
                params=run_params,
                tags={"branch": git_meta["branch"], "commit": git_meta["commit"], "runner": "wsl2"},
                pip_requirements=["ultralytics", "torch"]
            )
            update_model_manifest(
                version_key=args.project_run_name,
                weight_path=target_weights,
                trained_at=trained_at,
                run_id=active_run.info.run_id,
                params=run_params,
                metrics=metrics,
                promote_default=args.promote
            )
            print(f"Saved WSL2 trained weights: {target_weights} (promote_default={args.promote})")

        mlflow.set_tag(
            "mlflow.note.content",
            build_run_note(args.project_run_name, git_meta, run_params, metrics, target_weights, args.note)
        )
        print(f"MLflow Run ID: {active_run.info.run_id}")

    if args.shutdown_after:
        subprocess.run(["wsl.exe", "--shutdown"], check=False)
        print("Shut down WSL2 VM to reclaim RAM for Windows runtime.")

    return metrics


def main() -> None:
    """Windows CLI orchestrator for headless WSL2 YOLO OBB training."""
    parser = argparse.ArgumentParser(description="Flume Headless WSL2 Training Orchestrator")
    parser.add_argument("--data", type=str, default="D:/PaintShopData/yolo_dataset/data.yaml", help="Windows path to base data.yaml")
    parser.add_argument("--model", type=str, default="yolo11n-obb.pt", help="Base weights path or name")
    parser.add_argument("--epochs", type=int, default=35, help="Training epochs")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image resolution")
    parser.add_argument("--device", type=str, default="0", help="GPU device inside WSL2")
    parser.add_argument("--workers", type=int, default=6, help="Linux fork DataLoader workers")
    parser.add_argument("--cache", action="store_true", default=True, help="Cache images in RAM")
    parser.add_argument("--no-cache", dest="cache", action="store_false", help="Disable RAM cache")
    parser.add_argument("--amp", action="store_true", default=True, help="Enable AMP FP16")
    parser.add_argument("--no-amp", dest="amp", action="store_false", help="Disable AMP")
    parser.add_argument("--plots", action="store_true", default=False, help="Enable training plots")
    parser.add_argument("--pre-resize", action="store_true", default=True, help="Use pre-resized dataset")
    parser.add_argument("--no-pre-resize", dest="pre_resize", action="store_false", help="Use raw dataset")
    parser.add_argument("--refresh-dataset", action="store_true", default=False, help="Force rebuild pre-resized dataset on Windows")
    parser.add_argument("--val-interval", type=int, default=5, help="Validation interval epochs")
    parser.add_argument("--run-name", type=str, default="", help="Optional custom MLflow run name")
    parser.add_argument("--note", type=str, default="", help="Optional note for MLflow run description")
    parser.add_argument("--project-run-name", type=str, default="wsl2_optim", help="Run output and manifest key")
    parser.add_argument("--weights-dest", type=str, default="models/wsl2-optim/best.pt", help="Destination weight path in Flume")
    parser.add_argument("--promote", action="store_true", default=False, help="Overwrite models/best.pt and models/model.pt")
    parser.add_argument("--no-promote", dest="promote", action="store_false", help="Do not overwrite production models/best.pt")
    parser.add_argument("--distro", type=str, default="Ubuntu-24.04", help="WSL2 distribution name")
    parser.add_argument("--venv-python", type=str, default="~/flume_venv/bin/python", help="Python interpreter inside WSL2")
    parser.add_argument("--cudnn-benchmark", action="store_true", default=False, help="Enable cuDNN exhaustive autotuner (slower on small datasets in WSL2)")
    parser.add_argument("--shutdown-after", action="store_true", default=False, help="Run wsl --shutdown after staging artifacts")
    args = parser.parse_args()

    metrics = run_wsl2_orchestrated_training(args)
    print("WSL2 orchestrated run finished. Metrics:", metrics)


if __name__ == "__main__":
    main()
