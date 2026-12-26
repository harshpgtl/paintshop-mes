import argparse
import csv
import sys
import time
from pathlib import Path
from typing import Optional
import cv2
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings
from vision.optics import LensUndistorter

def resolve_pair(video_path: Path, ready_dir: Path) -> Optional[Path]:
    """Finds the opposite-view counterpart video within a 5-second timestamp window in the ready directory only."""
    stem = video_path.stem
    if "front" in stem.lower():
        opposite_view = "back"
    elif "back" in stem.lower():
        opposite_view = "front"
    else:
        return None

    parts = stem.split("_")
    date_part = next((p for p in parts if len(p) == 8 and p.isdigit()), None)
    seg_part = next((p for p in parts if p.startswith("seg") and p[3:].isdigit()), None)
    time_part = next((p for p in parts if len(p) == 6 and p.isdigit()), None)

    if not date_part or not seg_part or not time_part:
        return None

    this_secs = int(time_part[:2]) * 3600 + int(time_part[2:4]) * 60 + int(time_part[4:6])

    candidates = []
    if ready_dir.exists():
        for p in ready_dir.iterdir():
            if p.is_file() and p.suffix.lower() in (".mp4", ".mov", ".mkv"):
                candidates.append(p)

    for candidate in candidates:
        c = candidate.stem
        if opposite_view not in c.lower():
            continue
        if date_part not in c or seg_part not in c:
            continue
        c_parts = c.split("_")
        c_time = next((p for p in c_parts if len(p) == 6 and p.isdigit()), None)
        if not c_time:
            continue
        c_secs = int(c_time[:2]) * 3600 + int(c_time[2:4]) * 60 + int(c_time[4:6])
        if abs(this_secs - c_secs) <= 5:
            return candidate

    return None

def extract_video_frames(
    video_path: Path,
    batches_dir: Path,
    archive_dir: Optional[Path],
    target_fps: float = 1.0,
    undistort: bool = False,
    min_motion: float = 0.0
) -> int:
    """Extracts frames from video, writes per-video CSV index, and archives source video."""
    stem = video_path.stem
    view = "front" if "front" in stem.lower() else ("back" if "back" in stem.lower() else "unspecified")

    optics = None
    if undistort:
        calib_file = PROJECT_ROOT / "config" / "calibration" / ("cam1.json" if view == "front" else "cam2.json")
        if calib_file.exists():
            optics = LensUndistorter(calib_file)

    batch_dir = batches_dir / stem
    frames_dir = batch_dir / "frames"
    labels_dir = batch_dir / "labels"
    frames_dir.mkdir(parents=True, exist_ok=True)
    labels_dir.mkdir(parents=True, exist_ok=True)

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return 0

    video_fps = cap.get(cv2.CAP_PROP_FPS) or 20.0
    safe_target_fps = max(0.0001, target_fps)
    step = max(1, int(round(video_fps / safe_target_fps)))

    csv_rows = []
    frame_idx = 0
    saved_count = 0
    last_saved_gray = None

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret or frame is None:
            break

        if frame_idx % step == 0:
            if min_motion > 0.0:
                small_gray = cv2.resize(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (120, 213))
                if last_saved_gray is not None:
                    diff = float(np.mean(cv2.absdiff(small_gray, last_saved_gray)))
                    if diff < min_motion:
                        frame_idx += 1
                        continue
                last_saved_gray = small_gray

            ts_sec = frame_idx / video_fps
            processed = optics.undistort(frame) if optics else frame

            out_name = f"{stem}_f{saved_count + 1:06d}_t{ts_sec:07.2f}s.png"
            dest = frames_dir / out_name
            cv2.imwrite(str(dest), processed, [cv2.IMWRITE_PNG_COMPRESSION, 3])

            csv_rows.append({
                "frame_id": f"FRM_{stem.upper()}_{saved_count + 1:06d}",
                "filename": out_name,
                "video_source": video_path.name,
                "view": view,
                "frame_index": frame_idx,
                "timestamp_sec": round(ts_sec, 3),
                "undistorted": undistort
            })
            saved_count += 1

        frame_idx += 1

    cap.release()

    fieldnames = ["frame_id", "filename", "video_source", "view", "frame_index", "timestamp_sec", "undistorted"]
    batch_csv = batch_dir / f"{stem}.csv"
    with open(batch_csv, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(csv_rows)

    if archive_dir is not None:
        archive_dir.mkdir(parents=True, exist_ok=True)
        dest_video = archive_dir / video_path.name
        if video_path.resolve() != dest_video.resolve():
            video_path.replace(dest_video)

    return saved_count

def main():
    """Processes ready video segments into batch folders for annotation."""
    parser = argparse.ArgumentParser(description="Flume Frame Extraction and Indexing Tool")
    parser.add_argument("--fps", type=float, default=1.0, help="Target extraction rate in frames per second")
    parser.add_argument("--undistort", action="store_true", help="Apply optical lens undistortion before saving")
    parser.add_argument("--skip-static", action="store_true", help="Automatically skip frames when conveyor is stationary")
    parser.add_argument("--min-motion", type=float, default=0.0, help="Minimum motion score to record a frame")
    parser.add_argument("--segment", type=str, default="", help="Extract only videos matching segment pattern (e.g. seg001)")
    parser.add_argument("--filter", type=str, default="", help="Extract only videos matching keyword or pattern")
    parser.add_argument("--pair", action="store_true", help="Automatically find and extract the counterpart view when processing a video pair")
    parser.add_argument("--watch", action="store_true", help="Continuously monitor ready directory for incoming videos")
    parser.add_argument("--input-dir", type=str, default="", help="Override input folder containing videos (defaults to configured 02_ready)")
    parser.add_argument("--output-dir", type=str, default="", help="Override output batches folder (defaults to configured batches)")
    parser.add_argument("--no-archive", action="store_true", help="Keep source videos in place instead of moving to 03_archive")
    args = parser.parse_args()

    min_motion = args.min_motion
    if args.skip_static and min_motion <= 0.0:
        min_motion = 2.5

    paths = settings.storage.resolve_paths()
    ready_dir = Path(args.input_dir) if args.input_dir else paths["ready"]
    batches_dir = Path(args.output_dir) if args.output_dir else paths["batches"]
    archive_dir = None if args.no_archive else paths["archive"]

    print(f"Flume Frame Extractor started (Target: {args.fps} FPS, Undistort: {args.undistort}, Min Motion: {min_motion})")
    print(f"Reading from: {ready_dir}")

    while True:
        videos = [p for p in ready_dir.iterdir() if p.is_file() and p.suffix.lower() in (".mp4", ".mov", ".mkv")]
        if args.segment:
            videos = [p for p in videos if args.segment.lower() in p.name.lower()]
        if args.filter:
            videos = [p for p in videos if args.filter.lower() in p.name.lower()]

        if args.pair:
            extra = []
            for v in videos:
                pair = resolve_pair(v, ready_dir)
                if pair and pair not in videos and pair not in extra:
                    print(f"Pair discovered: {pair.name}")
                    extra.append(pair)
                elif not pair:
                    print(f"Pair not found in ready directory for: {v.name}")
            videos = videos + extra

        if not videos:
            print("No matching videos found to extract.")

        for v in sorted(videos):
            print(f"Extracting frames from: {v.name}...")
            count = extract_video_frames(v, batches_dir, archive_dir, args.fps, args.undistort, min_motion)
            suffix = "Kept in place." if archive_dir is None else "Moved to archive."
            print(f"Done. Extracted {count} frames. {suffix}")

        if not args.watch:
            break
        time.sleep(3.0)

if __name__ == "__main__":
    main()
