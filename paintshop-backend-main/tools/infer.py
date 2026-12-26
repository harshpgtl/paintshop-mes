import argparse
import sys
from pathlib import Path
from typing import Dict, Optional
import cv2

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings, resolve_model_path
from tools.undistort import IMAGE_EXTENSIONS, resolve_frames_dir


def infer_folder(
    folder: Path,
    model_path: Optional[Path] = None,
    conf: Optional[float] = None,
    out_dir: Optional[Path] = None,
    imgsz: int = 640
) -> Dict[str, int]:
    """Runs YOLO OBB inference on all images in a folder and saves annotated results."""
    src_dir = resolve_frames_dir(folder)
    if not src_dir.is_dir():
        raise FileNotFoundError(f"Images folder not found: {src_dir}")

    images = sorted(
        p for p in src_dir.iterdir()
        if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
    )
    if not images:
        print(f"No images found in {src_dir}")
        return {}

    weights = resolve_model_path(str(model_path)) if model_path is not None else resolve_model_path(settings.model.path)
    if not weights.exists():
        raise FileNotFoundError(f"Model weights not found: {weights}")

    threshold = conf if conf is not None else settings.model.confidence_threshold
    dst_dir = out_dir if out_dir is not None else (src_dir / "infer_out")
    dst_dir.mkdir(parents=True, exist_ok=True)

    from ultralytics import YOLO
    model = YOLO(str(weights))

    class_counts: Dict[str, int] = {}
    for img_path in images:
        frame = cv2.imread(str(img_path))
        if frame is None:
            continue
        results = model.predict(frame, imgsz=imgsz, conf=threshold, verbose=False)
        res = results[0]
        names = getattr(res, "names", {}) or {}
        if getattr(res, "obb", None) is not None and res.obb is not None:
            cls_ids = res.obb.cls.int().cpu().tolist()
        elif getattr(res, "boxes", None) is not None and res.boxes is not None:
            cls_ids = res.boxes.cls.int().cpu().tolist()
        else:
            cls_ids = []
        for cid in cls_ids:
            cname = str(names.get(int(cid), cid))
            class_counts[cname] = class_counts.get(cname, 0) + 1

        annotated = res.plot()
        cv2.imwrite(str(dst_dir / img_path.name), annotated)

    print(f"Inferred {len(images)} images with {weights.name} (conf={threshold:.2f}) -> {dst_dir}")
    if class_counts:
        summary = ", ".join(f"{k}: {v}" for k, v in sorted(class_counts.items()))
        print(f"Detections: {summary}")
    else:
        print("Detections: none")
    return class_counts


def main() -> int:
    """CLI entry point for batch folder inference."""
    parser = argparse.ArgumentParser(description="Run YOLO inference on a folder of images")
    parser.add_argument("folder", type=str, help="Path to images folder (or batch folder containing frames/)")
    parser.add_argument("--model", type=str, default="", help="Optional path to .pt weights (defaults to active settings.model.path)")
    parser.add_argument("--conf", type=float, default=-1.0, help="Optional confidence threshold override")
    parser.add_argument("--out-dir", type=str, default="", help="Optional output folder (defaults to <folder>/infer_out)")
    parser.add_argument("--imgsz", type=int, default=640, help="YOLO inference size")
    args = parser.parse_args()

    infer_folder(
        folder=Path(args.folder),
        model_path=Path(args.model) if args.model.strip() else None,
        conf=args.conf if args.conf >= 0.0 else None,
        out_dir=Path(args.out_dir) if args.out_dir.strip() else None,
        imgsz=args.imgsz
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
