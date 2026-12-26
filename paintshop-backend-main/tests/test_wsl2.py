import tempfile
import unittest
from pathlib import Path

from tools.wsl2.run_wsl2_train import resolve_pre_resized_yaml, win_to_wsl_path
from tools.wsl2.train_linux import sync_dataset_to_ext4


class TestWSL2Helpers(unittest.TestCase):
    """Unit tests for Windows-to-WSL2 path translation and dataset mirroring."""

    def test_win_to_wsl_path(self):
        """Converts Windows drive paths cleanly into /mnt/<drive>/ POSIX paths."""
        sample = Path("D:/PaintShopData/yolo_dataset_640/data.yaml")
        self.assertEqual(
            win_to_wsl_path(sample),
            "/mnt/d/PaintShopData/yolo_dataset_640/data.yaml"
        )

    def test_resolve_pre_resized_yaml_reuses_existing(self):
        """Reuses existing resized data.yaml without rebuilding when refresh is false."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw_dir = root / "yolo_dataset"
            resized_dir = root / "yolo_dataset_640"
            raw_dir.mkdir(parents=True)
            resized_dir.mkdir(parents=True)
            raw_yaml = raw_dir / "data.yaml"
            resized_yaml = resized_dir / "data.yaml"
            raw_yaml.write_text("path: raw\n", encoding="utf-8")
            resized_yaml.write_text("path: resized\n", encoding="utf-8")

            resolved = resolve_pre_resized_yaml(raw_yaml, 640, pre_resize=True, refresh_dataset=False)
            self.assertEqual(resolved, resized_yaml)

    def test_sync_dataset_to_ext4_rewrites_path(self):
        """Mirrors dataset directory cleanly and updates data.yaml root path."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "src_ds"
            dst = root / "ext4_ds"
            (src / "images" / "train").mkdir(parents=True)
            (src / "images" / "train" / "frame1.jpg").write_bytes(b"img")
            (src / "data.yaml").write_text(
                "path: /mnt/d/PaintShopData/yolo_dataset_640\ntrain: images/train\nval: images/val\n",
                encoding="utf-8"
            )

            out_yaml = sync_dataset_to_ext4(src, dst)
            text = out_yaml.read_text(encoding="utf-8")
            self.assertIn(f"path: {dst.as_posix()}", text)
            self.assertTrue((dst / "images" / "train" / "frame1.jpg").exists())


if __name__ == "__main__":
    unittest.main()
