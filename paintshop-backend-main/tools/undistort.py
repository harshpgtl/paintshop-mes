import argparse
import sys
from pathlib import Path
from typing import Dict, Optional
import cv2

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from vision.optics import LensUndistorter

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".webp"}


def resolve_frames_dir(folder: Path) -> Path:
    """Resolves target frames directory from either a batch root or direct frames path."""
    frames_sub = folder / "frames"
    if frames_sub.is_dir():
        return frames_sub
    return folder


def _pick_cam_key(name: str, cam_mode: str) -> str:
    """Selects cam1 or cam2 calibration key based on explicit mode or filename hint."""
    mode = cam_mode.lower().strip()
    if mode in ("cam1", "front"):
        return "cam1"
    if mode in ("cam2", "back"):
        return "cam2"
    lowered = name.lower()
    if "front" in lowered or "cam1" in lowered:
        return "cam1"
    return "cam2"


def undistort_folder(
    folder: Path,
    cam: str = "auto",
    out_dir: Optional[Path] = None
) -> int:
    """Applies optical lens undistortion to all images inside a folder or its frames subfolder."""
    src_dir = resolve_frames_dir(folder)
    if not src_dir.is_dir():
        raise FileNotFoundError(f"Frames folder not found: {src_dir}")

    dst_dir = out_dir if out_dir is not None else src_dir
    dst_dir.mkdir(parents=True, exist_ok=True)

    calib_dir = PROJECT_ROOT / "config" / "calibration"
    optics_cache: Dict[str, LensUndistorter] = {}
    for key in ("cam1", "cam2"):
        calib_file = calib_dir / f"{key}.json"
        optics_cache[key] = LensUndistorter(calib_file if calib_file.exists() else None)

    images = sorted(
        p for p in src_dir.iterdir()
        if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
    )
    if not images:
        print(f"No images found in {src_dir}")
        return 0

    processed_count = 0
    for img_path in images:
        frame = cv2.imread(str(img_path))
        if frame is None:
            continue
        cam_key = _pick_cam_key(f"{src_dir.parent.name}_{img_path.name}", cam)
        undistorted = optics_cache[cam_key].undistort(frame)
        dest_path = dst_dir / img_path.name
        if dest_path.suffix.lower() == ".png":
            cv2.imwrite(str(dest_path), undistorted, [cv2.IMWRITE_PNG_COMPRESSION, 3])
        else:
            cv2.imwrite(str(dest_path), undistorted)
        processed_count += 1

    print(f"Undistorted {processed_count} images in {dst_dir} (cam={cam})")
    return processed_count


def main() -> None:
    """CLI entrypoint for batch-undistorting pre-extracted frames in a folder."""
    parser = argparse.ArgumentParser(description="Flume Standalone Folder Image Undistorter")
    parser.add_argument("folder", type=str, help="Path to batch folder (containing frames/) or frames folder directly")
    parser.add_argument("--cam", type=str, default="auto", choices=["auto", "cam1", "cam2", "front", "back"], help="Calibration profile to apply")
    parser.add_argument("--out-dir", type=str, default="", help="Optional output folder (defaults to overwriting in-place)")
    args = parser.parse_args()

    out_path = Path(args.out_dir) if args.out_dir.strip() else None
    undistort_folder(Path(args.folder), cam=args.cam, out_dir=out_path)


if __name__ == "__main__":
    main()
