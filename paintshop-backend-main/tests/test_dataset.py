import json
import tempfile
import unittest
from pathlib import Path
from tools.dataset import (
    prune_unlabeled_images,
    delete_batch,
    sync_json_annotations,
    export_yolo_dataset,
    prepare_resized_dataset,
    RESERVED_NEGATIVE_TAG
)

class TestDatasetModule(unittest.TestCase):
    def test_prune_unlabeled_images(self):
        """Verifies deletion of frames that lack matching label files."""
        t_dir = Path(tempfile.mkdtemp())
        batch_dir = t_dir / "batch_001"
        frames_dir = batch_dir / "frames"
        labels_dir = batch_dir / "labels"
        frames_dir.mkdir(parents=True)
        labels_dir.mkdir(parents=True)

        (frames_dir / "frame_1.png").touch()
        (labels_dir / "frame_1.txt").touch()

        (frames_dir / "frame_2.png").touch()

        pruned = prune_unlabeled_images(t_dir)
        self.assertEqual(pruned, 1)
        self.assertTrue((frames_dir / "frame_1.png").exists())
        self.assertFalse((frames_dir / "frame_2.png").exists())

    def test_delete_batch(self):
        """Verifies deletion of target batch directory."""
        t_dir = Path(tempfile.mkdtemp())
        batch_dir = t_dir / "batch_to_delete"
        batch_dir.mkdir()
        self.assertTrue(batch_dir.exists())

        res = delete_batch(t_dir, "batch_to_delete")
        self.assertTrue(res)
        self.assertFalse(batch_dir.exists())

    def test_sync_json_annotations_obb(self):
        """Verifies conversion of rotated JSON points into 8-coordinate OBB format."""
        t_dir = Path(tempfile.mkdtemp())
        batch_dir = t_dir / "batch_obb"
        frames_dir = batch_dir / "frames"
        labels_dir = batch_dir / "labels"
        frames_dir.mkdir(parents=True)
        labels_dir.mkdir(parents=True)

        mock_json = {
            "imageWidth": 1000,
            "imageHeight": 2000,
            "shapes": [
                {
                    "label": "front_20",
                    "points": [
                        [200.0, 400.0],
                        [800.0, 500.0],
                        [750.0, 1500.0],
                        [150.0, 1400.0]
                    ]
                }
            ]
        }
        json_file = frames_dir / "frame_obb.json"
        with open(json_file, "w", encoding="utf-8") as f:
            json.dump(mock_json, f)

        sync_json_annotations(t_dir)

        txt_file = labels_dir / "frame_obb.txt"
        self.assertTrue(txt_file.exists())
        content = txt_file.read_text(encoding="utf-8").strip()
        tokens = content.split()
        self.assertEqual(len(tokens), 9)
        self.assertEqual(tokens[0], "0")
        for coord_str in tokens[1:]:
            val = float(coord_str)
            self.assertGreaterEqual(val, 0.0)
            self.assertLessEqual(val, 1.0)

    def test_negative_tag_produces_zero_byte_label(self):
        """Verifies negative tag generates 0-byte file without polluting class definitions."""
        t_dir = Path(tempfile.mkdtemp())
        batch_dir = t_dir / "batch_neg"
        frames_dir = batch_dir / "frames"
        labels_dir = batch_dir / "labels"
        frames_dir.mkdir(parents=True)
        labels_dir.mkdir(parents=True)

        mock_json = {
            "imageWidth": 1000,
            "imageHeight": 2000,
            "shapes": [
                {
                    "label": "negative",
                    "points": [[100, 100], [200, 200]]
                }
            ]
        }
        json_file = frames_dir / "frame_neg.json"
        with open(json_file, "w", encoding="utf-8") as f:
            json.dump(mock_json, f)

        sync_json_annotations(t_dir)

        txt_file = labels_dir / "frame_neg.txt"
        self.assertTrue(txt_file.exists())
        self.assertEqual(txt_file.stat().st_size, 0)

        classes_path = Path("config/classes.txt")
        if classes_path.exists():
            classes_content = classes_path.read_text(encoding="utf-8")
            self.assertNotIn("negative", classes_content)

    def test_export_yolo_dataset_obb_and_negative(self):
        """Verifies export includes both positive OBB and 0-byte negative pairs."""
        t_dir = Path(tempfile.mkdtemp())
        batch_dir = t_dir / "batch_export"
        frames_dir = batch_dir / "frames"
        labels_dir = batch_dir / "labels"
        frames_dir.mkdir(parents=True)
        labels_dir.mkdir(parents=True)

        pos_img = frames_dir / "pos_frame.png"
        pos_img.touch()
        pos_lbl = labels_dir / "pos_frame.txt"
        pos_lbl.write_text("0 0.200000 0.200000 0.800000 0.250000 0.750000 0.750000 0.150000 0.700000\n", encoding="utf-8")

        neg_img = frames_dir / "neg_frame.png"
        neg_img.touch()
        neg_lbl = labels_dir / "neg_frame.txt"
        neg_lbl.touch()

        export_dir = t_dir / "yolo_export"
        export_yolo_dataset(t_dir, export_dir, val_split=0.5)

        exported_images = list((export_dir / "images").glob("**/*.png"))
        exported_labels = list((export_dir / "labels").glob("**/*.txt"))
        self.assertEqual(len(exported_images), 2)
        self.assertEqual(len(exported_labels), 2)

        data_yaml = export_dir / "data.yaml"
        self.assertTrue(data_yaml.exists())
        yaml_text = data_yaml.read_text(encoding="utf-8")
        self.assertNotIn("negative", yaml_text)

    def test_prepare_resized_dataset(self):
        """Verifies dataset pre-resizing scales large frames and preserves labels and data.yaml."""
        import cv2
        import numpy as np

        t_dir = Path(tempfile.mkdtemp())
        src_dir = t_dir / "yolo_dataset"
        dst_dir = t_dir / "yolo_dataset_640"
        (src_dir / "images" / "train").mkdir(parents=True)
        (src_dir / "labels" / "train").mkdir(parents=True)

        img = np.zeros((1920, 1080, 3), dtype=np.uint8)
        cv2.imwrite(str(src_dir / "images" / "train" / "sample.png"), img)
        (src_dir / "labels" / "train" / "sample.txt").write_text(
            "0 0.100000 0.100000 0.900000 0.100000 0.900000 0.900000 0.100000 0.900000\n",
            encoding="utf-8"
        )
        (src_dir / "data.yaml").write_text(
            f"path: {src_dir.as_posix()}\ntrain: images/train\nval: images/val\nnames:\n  0: front_20\n",
            encoding="utf-8"
        )

        out_yaml = prepare_resized_dataset(src_dir, dst_dir, max_dim=640)
        self.assertTrue(out_yaml.exists())
        resized_img = cv2.imread(str(dst_dir / "images" / "train" / "sample.jpg"))
        self.assertIsNotNone(resized_img)
        self.assertEqual(resized_img.shape[:2], (640, 360))
        self.assertTrue((dst_dir / "labels" / "train" / "sample.txt").exists())
        self.assertIn(dst_dir.as_posix(), out_yaml.read_text(encoding="utf-8"))

if __name__ == "__main__":
    unittest.main()
