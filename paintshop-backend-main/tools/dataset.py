import argparse
import json
import os
import random
import shutil
import sys
from pathlib import Path
import cv2
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings

RESERVED_NEGATIVE_TAG = "negative"

def sync_json_annotations(batches_dir: Path) -> int:
    """Converts AnyLabeling and LabelMe JSON files into standard YOLO OBB format text files."""
    converted_count = 0
    if not batches_dir.exists():
        return 0

    classes_path = PROJECT_ROOT / "config" / "classes.txt"
    classes = []
    if classes_path.exists():
        with open(classes_path, "r", encoding="utf-8") as f:
            classes = [line.strip() for line in f if line.strip() and line.strip().lower() != RESERVED_NEGATIVE_TAG]

    for b in sorted(batches_dir.iterdir()):
        if not b.is_dir():
            continue
        frames_dir = b / "frames"
        labels_dir = b / "labels"
        labels_dir.mkdir(parents=True, exist_ok=True)

        json_files = []
        if frames_dir.exists():
            json_files.extend(list(frames_dir.glob("*.json")))
        if labels_dir.exists():
            json_files.extend(list(labels_dir.glob("*.json")))

        for jf in json_files:
            try:
                with open(jf, "r", encoding="utf-8") as f:
                    data = json.load(f)
                w = float(data.get("imageWidth", 1080))
                h = float(data.get("imageHeight", 1920))
                lines = []
                for s in data.get("shapes", []):
                    lbl = str(s.get("label", "part")).strip()
                    if lbl.lower() == RESERVED_NEGATIVE_TAG:
                        continue
                    if lbl not in classes:
                        classes.append(lbl)
                    cls_id = classes.index(lbl)
                    pts = s.get("points", [])
                    if not pts:
                        continue

                    if len(pts) == 4:
                        box_pts = pts
                    elif len(pts) == 2:
                        x_min = min(pts[0][0], pts[1][0])
                        x_max = max(pts[0][0], pts[1][0])
                        y_min = min(pts[0][1], pts[1][1])
                        y_max = max(pts[0][1], pts[1][1])
                        box_pts = [[x_min, y_min], [x_max, y_min], [x_max, y_max], [x_min, y_max]]
                    else:
                        rect = cv2.minAreaRect(np.array(pts, dtype=np.float32))
                        box_pts = cv2.boxPoints(rect).tolist()

                    coords = []
                    for px, py in box_pts:
                        nx = max(0.0, min(1.0, float(px) / w))
                        ny = max(0.0, min(1.0, float(py) / h))
                        coords.append(f"{nx:.6f} {ny:.6f}")

                    lines.append(f"{cls_id} " + " ".join(coords))

                txt_path = labels_dir / f"{jf.stem}.txt"
                with open(txt_path, "w", encoding="utf-8") as f:
                    if lines:
                        f.write("\n".join(lines) + "\n")
                converted_count += 1
            except Exception:
                pass

    classes = [c for c in classes if c.lower() != RESERVED_NEGATIVE_TAG]
    if classes_path.exists():
        with open(classes_path, "w", encoding="utf-8") as f:
            f.write("\n".join(classes) + "\n")

    return converted_count

def prune_unlabeled_images(batches_dir: Path) -> int:
    """Removes all extracted images that lack a matching label file."""
    sync_json_annotations(batches_dir)
    deleted_count = 0
    if not batches_dir.exists():
        return 0

    for b in sorted(batches_dir.iterdir()):
        if not b.is_dir():
            continue
        frames_dir = b / "frames"
        labels_dir = b / "labels"
        if not frames_dir.exists():
            continue

        label_stems = set()
        if labels_dir.exists():
            label_stems = {f.stem for f in labels_dir.glob("*.txt") if f.name not in ("label.txt", "classes.txt")}
            label_stems = label_stems | {f.stem for f in labels_dir.glob("*.json")}
        if frames_dir.exists():
            label_stems = label_stems | {f.stem for f in frames_dir.glob("*.json")}

        for img in list(frames_dir.glob("*.png")):
            if img.stem not in label_stems:
                img.unlink()
                deleted_count += 1

    return deleted_count

def delete_batch(batches_dir: Path, batch_name: str) -> bool:
    """Deletes an entire batch directory from disk."""
    target = batches_dir / batch_name
    if target.exists() and target.is_dir():
        shutil.rmtree(target)
        return True
    return False

def export_yolo_dataset(batches_dir: Path, export_dir: Path, val_split: float = 0.2):
    """Gathers labeled frames and annotations across batches into train and val splits."""
    sync_json_annotations(batches_dir)
    train_img = export_dir / "images" / "train"
    val_img = export_dir / "images" / "val"
    train_lbl = export_dir / "labels" / "train"
    val_lbl = export_dir / "labels" / "val"

    for d in [train_img, val_img, train_lbl, val_lbl]:
        if d.exists():
            shutil.rmtree(d)
        d.mkdir(parents=True, exist_ok=True)

    items = []
    for b in batches_dir.iterdir():
        if not b.is_dir():
            continue
        frames_dir = b / "frames"
        labels_dir = b / "labels"
        if not frames_dir.exists() or not labels_dir.exists():
            continue

        for lbl in labels_dir.glob("*.txt"):
            if lbl.name in ("label.txt", "classes.txt"):
                continue
            img = frames_dir / f"{lbl.stem}.png"
            if img.exists() and lbl.stat().st_size >= 0:
                items.append((img, lbl))

    random.shuffle(items)
    val_count = int(len(items) * val_split)

    for idx, (img, lbl) in enumerate(items):
        is_val = idx < val_count
        target_img = val_img if is_val else train_img
        target_lbl = val_lbl if is_val else train_lbl
        shutil.copy2(img, target_img / img.name)
        shutil.copy2(lbl, target_lbl / lbl.name)

    classes_path = PROJECT_ROOT / "config" / "classes.txt"
    class_names = {}
    if classes_path.exists():
        with open(classes_path, "r", encoding="utf-8") as f:
            valid_idx = 0
            for line in f:
                val = line.strip()
                if val and val.lower() != RESERVED_NEGATIVE_TAG:
                    class_names[valid_idx] = val
                    valid_idx += 1

    names_block = "\n".join([f"  {k}: {v}" for k, v in class_names.items()])
    yaml_content = f"""path: {export_dir.as_posix()}
train: images/train
val: images/val
names:
{names_block}
"""
    with open(export_dir / "data.yaml", "w", encoding="utf-8") as f:
        f.write(yaml_content)

    pos_count = sum(1 for _, lbl in items if lbl.stat().st_size > 0)
    neg_count = sum(1 for _, lbl in items if lbl.stat().st_size == 0)
    print(f"Exported {len(items)} pairs ({pos_count} positive OBB, {neg_count} negative background) to {export_dir}")

def prepare_resized_dataset(src_dir: Path, dst_dir: Path, max_dim: int = 640) -> Path:
    """Creates a pre-resized JPEG copy of an exported YOLO dataset to eliminate runtime resize bottlenecks."""
    for split in ("train", "val"):
        src_img_dir = src_dir / "images" / split
        src_lbl_dir = src_dir / "labels" / split
        dst_img_dir = dst_dir / "images" / split
        dst_lbl_dir = dst_dir / "labels" / split

        if dst_img_dir.exists():
            shutil.rmtree(dst_img_dir)
        if dst_lbl_dir.exists():
            shutil.rmtree(dst_lbl_dir)
        dst_img_dir.mkdir(parents=True, exist_ok=True)
        dst_lbl_dir.mkdir(parents=True, exist_ok=True)

        if src_img_dir.exists():
            img_files = list(src_img_dir.glob("*.png")) + list(src_img_dir.glob("*.jpg")) + list(src_img_dir.glob("*.jpeg"))
            for img_path in img_files:
                frame = cv2.imread(str(img_path))
                if frame is None:
                    continue
                h, w = frame.shape[:2]
                scale = float(max_dim) / float(max(w, h))
                if scale < 1.0:
                    new_w = max(1, int(round(w * scale)))
                    new_h = max(1, int(round(h * scale)))
                    resized = cv2.resize(frame, (new_w, new_h), interpolation=cv2.INTER_AREA)
                else:
                    resized = frame
                out_img_path = dst_img_dir / f"{img_path.stem}.jpg"
                cv2.imwrite(str(out_img_path), resized, [int(cv2.IMWRITE_JPEG_QUALITY), 95])

                lbl_path = src_lbl_dir / f"{img_path.stem}.txt"
                if lbl_path.exists():
                    shutil.copy2(lbl_path, dst_lbl_dir / lbl_path.name)

    src_yaml = src_dir / "data.yaml"
    dst_yaml = dst_dir / "data.yaml"
    if src_yaml.exists():
        lines = src_yaml.read_text(encoding="utf-8").splitlines()
        out_lines = []
        for line in lines:
            if line.startswith("path:"):
                out_lines.append(f"path: {dst_dir.as_posix()}")
            else:
                out_lines.append(line)
        dst_yaml.write_text("\n".join(out_lines) + "\n", encoding="utf-8")

    return dst_yaml

def main():
    """Command line manager for batch maintenance and dataset export."""
    parser = argparse.ArgumentParser(description="Flume Dataset and Batch Management Tool")
    parser.add_argument("--sync", action="store_true", help="Synchronize JSON annotations to YOLO txt format")
    parser.add_argument("--prune-unlabeled", action="store_true", help="Delete images that have no corresponding label file")
    parser.add_argument("--delete-batch", type=str, default="", help="Delete a specific batch folder")
    parser.add_argument("--export-yolo", action="store_true", help="Export annotated batches into YOLO train/val folders")
    parser.add_argument("--resize-dataset", action="store_true", help="Pre-resize exported YOLO dataset to target max dimension")
    parser.add_argument("--imgsz", type=int, default=640, help="Target max dimension for pre-resizing")
    parser.add_argument("--val-split", type=float, default=0.2, help="Validation dataset fraction")
    args = parser.parse_args()

    paths = settings.storage.resolve_paths()
    batches_dir = paths["batches"]

    if args.sync:
        converted = sync_json_annotations(batches_dir)
        print(f"Synchronized {converted} JSON annotations into YOLO labels.")

    elif args.prune_unlabeled:
        deleted = prune_unlabeled_images(batches_dir)
        print(f"Pruned {deleted} unannotated images from {batches_dir}")

    elif args.delete_batch:
        ok = delete_batch(batches_dir, args.delete_batch)
        print(f"Deleted batch {args.delete_batch}: {ok}")

    elif args.export_yolo:
        export_path = paths["root"] / "yolo_dataset"
        export_yolo_dataset(batches_dir, export_path, args.val_split)

    elif args.resize_dataset:
        src_path = paths["root"] / "yolo_dataset"
        dst_path = paths["root"] / f"yolo_dataset_{args.imgsz}"
        yaml_out = prepare_resized_dataset(src_path, dst_path, args.imgsz)
        print(f"Prepared pre-resized dataset at {dst_path} ({yaml_out})")

    else:
        parser.print_help()

if __name__ == "__main__":
    main()
