import argparse
import json
import sys
from pathlib import Path
from typing import List, Tuple
import cv2
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings
from core.types import Detection
from vision.fusion import (
    CrossCamDeduplicator,
    detection_center,
    fit_homography,
    save_homography,
)

PALETTE = [
    (0, 255, 128),
    (255, 180, 0),
    (255, 80, 200),
    (80, 200, 255),
    (120, 255, 80),
    (255, 120, 80),
    (200, 120, 255),
    (80, 255, 255),
]


def load_detections_from_label_json(json_path: Path, target_class: str = "sidel_20") -> List[Detection]:
    """Loads rotated OBB detections from an X-AnyLabeling JSON file."""
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    dets: List[Detection] = []
    for shape in data.get("shapes", []):
        if shape.get("label") != target_class:
            continue
        pts = shape.get("points", [])
        if len(pts) < 4:
            continue
        xs = [float(p[0]) for p in pts]
        ys = [float(p[1]) for p in pts]
        bbox = [int(min(xs)), int(min(ys)), int(max(xs)), int(max(ys))]
        obb = [[int(p[0]), int(p[1])] for p in pts[:4]]
        dets.append(
            Detection(
                bbox=bbox,
                confidence=1.0,
                class_name=target_class,
                obb_corners=obb,
            )
        )
    return dets


def _draw_labeled_box(img: np.ndarray, det: Detection, label_text: str, color: Tuple[int, int, int]) -> None:
    """Draws OBB or bbox and pair ID badge onto an image."""
    if det.obb_corners and len(det.obb_corners) >= 4:
        pts = np.array(det.obb_corners, dtype=np.int32).reshape((-1, 1, 2))
        cv2.polylines(img, [pts], isClosed=True, color=color, thickness=4)
    else:
        cv2.rectangle(img, (det.bbox[0], det.bbox[1]), (det.bbox[2], det.bbox[3]), color, 4)
    cx, cy = detection_center(det)
    cv2.circle(img, (int(cx), int(cy)), 8, color, -1)
    cv2.putText(
        img,
        label_text,
        (int(cx) - 25, max(35, int(cy) - 12)),
        cv2.FONT_HERSHEY_SIMPLEX,
        1.0,
        color,
        3,
        cv2.LINE_AA,
    )


def render_side_by_side(
    front_img_path: Path,
    back_img_path: Path,
    dets1: List[Detection],
    dets2: List[Detection],
    pairs: List[Tuple[int, int, float]],
    un1: List[int],
    un2: List[int],
    out_path: Path
) -> None:
    """Renders a side-by-side comparison image with matching pair IDs and colors."""
    img1 = cv2.imread(str(front_img_path))
    img2 = cv2.imread(str(back_img_path))
    if img1 is None or img2 is None:
        raise FileNotFoundError("Could not load front or back image for visual rendering.")

    pair_idx = 1
    for i, j, _ in pairs:
        color = PALETTE[(pair_idx - 1) % len(PALETTE)]
        _draw_labeled_box(img1, dets1[i], f"#{pair_idx}", color)
        _draw_labeled_box(img2, dets2[j], f"#{pair_idx}", color)
        pair_idx += 1

    for i in un1:
        color = PALETTE[(pair_idx - 1) % len(PALETTE)]
        _draw_labeled_box(img1, dets1[i], f"#{pair_idx} (F)", color)
        pair_idx += 1

    for j in un2:
        color = PALETTE[(pair_idx - 1) % len(PALETTE)]
        _draw_labeled_box(img2, dets2[j], f"#{pair_idx} (B)", color)
        pair_idx += 1

    cv2.putText(img1, f"FRONT (cam1): {len(dets1)}", (30, 60), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (255, 255, 255), 3)
    cv2.putText(img2, f"BACK (cam2): {len(dets2)}", (30, 60), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (255, 255, 255), 3)

    h = min(img1.shape[0], img2.shape[0])
    img1_r = cv2.resize(img1, (int(img1.shape[1] * h / img1.shape[0]), h))
    img2_r = cv2.resize(img2, (int(img2.shape[1] * h / img2.shape[0]), h))
    combined = np.hstack([img1_r, img2_r])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), combined)


def interactive_click_calibrate(front_img_path: Path, back_img_path: Path, out_h_path: Path) -> None:
    """Opens Front then Back image windows for 4-point click calibration and saves homography."""
    img1 = cv2.imread(str(front_img_path))
    img2 = cv2.imread(str(back_img_path))
    if img1 is None or img2 is None:
        raise FileNotFoundError("Could not load front or back image for click calibration.")

    def _collect_points(img: np.ndarray, title: str) -> List[List[float]]:
        pts: List[List[float]] = []
        disp = img.copy()
        scale = min(1.0, 900.0 / float(disp.shape[0]))
        disp_small = cv2.resize(disp, (int(disp.shape[1] * scale), int(disp.shape[0] * scale)))

        def _on_mouse(event, x, y, flags, param):
            if event == cv2.EVENT_LBUTTONDOWN and len(pts) < 4:
                orig_x = float(x) / scale
                orig_y = float(y) / scale
                pts.append([orig_x, orig_y])
                cv2.circle(disp_small, (x, y), 6, (0, 255, 128), -1)
                cv2.putText(disp_small, str(len(pts)), (x + 8, y - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 128), 2)
                cv2.imshow(title, disp_small)

        cv2.namedWindow(title)
        cv2.setMouseCallback(title, _on_mouse)
        cv2.imshow(title, disp_small)
        while len(pts) < 4:
            key = cv2.waitKey(30)
            if key >= 0 and (key % 256) == 27:
                break
        cv2.destroyWindow(title)
        return pts

    print("Click 4 corners on FRONT (1: Top-Left, 2: Top-Right, 3: Bottom-Right, 4: Bottom-Left)...")
    pts_cam1 = _collect_points(img1, "Click 4 Points on FRONT (cam1)")
    if len(pts_cam1) < 4:
        raise RuntimeError("Cancelled before 4 points were selected on FRONT.")

    print("Now click the SAME 4 points in the SAME order on BACK...")
    pts_cam2 = _collect_points(img2, "Click Same 4 Points on BACK (cam2)")
    if len(pts_cam2) < 4:
        raise RuntimeError("Cancelled before 4 points were selected on BACK.")

    matrix = fit_homography(pts_cam2, pts_cam1)
    save_homography(out_h_path, matrix, pts_cam2, pts_cam1)
    print(f"Saved calibrated homography to {out_h_path}")


def main() -> int:
    """Runs homography calibration or front+back pair deduplication verification."""
    parser = argparse.ArgumentParser(description="Verify sideL cross-camera deduplication or fit homography.")
    parser.add_argument("--front", type=str, default="", help="Path to front .json or .png")
    parser.add_argument("--back", type=str, default="", help="Path to back .json or .png")
    parser.add_argument("--out", type=str, default="", help="Optional output side-by-side PNG path")
    parser.add_argument("--calibrate-json", type=str, default="", help="JSON file with pts_cam2 and pts_cam1")
    parser.add_argument("--click-calibrate", action="store_true", help="Click 4 matching points on --front and --back images")
    parser.add_argument("--homography", type=str, default="", help="Override homography JSON path")
    args = parser.parse_args()

    cfg = settings.deduplication
    h_path = Path(args.homography) if args.homography else (PROJECT_ROOT / cfg.homography_path)

    if args.click_calibrate:
        if not args.front or not args.back:
            parser.error("--click-calibrate requires --front and --back image paths.")
        front_img = Path(args.front).with_suffix(".png")
        back_img = Path(args.back).with_suffix(".png")
        interactive_click_calibrate(front_img, back_img, h_path)
        return 0

    if args.calibrate_json:
        with open(args.calibrate_json, "r", encoding="utf-8") as f:
            cal = json.load(f)
        matrix = fit_homography(cal["pts_cam2"], cal["pts_cam1"])
        save_homography(h_path, matrix, cal["pts_cam2"], cal["pts_cam1"])
        print(f"Saved homography matrix to {h_path}")
        if not args.front or not args.back:
            return 0

    if not args.front or not args.back:
        parser.error("Provide --front and --back paths, or --calibrate-json.")

    front_path = Path(args.front)
    back_path = Path(args.back)

    front_json = front_path if front_path.suffix.lower() == ".json" else front_path.with_suffix(".json")
    back_json = back_path if back_path.suffix.lower() == ".json" else back_path.with_suffix(".json")

    dets1 = load_detections_from_label_json(front_json)
    dets2 = load_detections_from_label_json(back_json)

    dedup = CrossCamDeduplicator(
        shared_classes=cfg.shared_classes,
        homography_path=h_path,
        mirror_x=cfg.mirror_x,
        offset_u=cfg.offset_u,
        offset_v=cfg.offset_v,
        time_window_sec=cfg.time_window_sec,
        dist_threshold=cfg.dist_threshold,
        scale_threshold=cfg.scale_threshold,
    )
    pairs, un1, un2 = dedup.match_pairs(dets1, dets2)
    fused, stats = dedup.deduplicate(dets1, 100.0, dets2, 100.0)

    print(f"CAM1 (Front) raw sidel_20: {len(dets1)}")
    print(f"CAM2 (Back)  raw sidel_20: {len(dets2)}")
    print(
        f"Matched pairs: {stats['merged_pairs']} | "
        f"Single-cam kept: {stats['single_cam_kept']} | "
        f"Fused total: {len(fused)}"
    )
    for idx, (i, j, cost) in enumerate(pairs, start=1):
        c1 = detection_center(dets1[i])
        c2 = detection_center(dets2[j])
        print(f"  Pair #{idx}: front[{i}] ({c1[0]:.0f},{c1[1]:.0f}) <-> back[{j}] ({c2[0]:.0f},{c2[1]:.0f}) cost={cost:.4f}")

    if args.out:
        front_img = front_path if front_path.suffix.lower() != ".json" else front_path.with_suffix(".png")
        back_img = back_path if back_path.suffix.lower() != ".json" else back_path.with_suffix(".png")
        render_side_by_side(front_img, back_img, dets1, dets2, pairs, un1, un2, Path(args.out))
        print(f"Saved visual debug image to {args.out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
