import tempfile
import unittest
from pathlib import Path
import cv2
import numpy as np
from tools.undistort import resolve_frames_dir, undistort_folder


class TestUndistortFolder(unittest.TestCase):
    def test_resolve_frames_dir_prefers_frames_subdir(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "batch_01"
            frames = root / "frames"
            frames.mkdir(parents=True)
            self.assertEqual(resolve_frames_dir(root), frames)
            self.assertEqual(resolve_frames_dir(frames), frames)

    def test_undistort_folder_in_place_and_out_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "batch_02"
            frames = root / "frames"
            frames.mkdir(parents=True)
            img = np.full((120, 80, 3), 180, dtype=np.uint8)
            cv2.rectangle(img, (10, 10), (70, 110), (0, 255, 0), 2)
            sample_a = frames / "front_001.png"
            sample_b = frames / "back_002.jpg"
            cv2.imwrite(str(sample_a), img)
            cv2.imwrite(str(sample_b), img)

            out_dir = Path(tmp) / "out"
            count_out = undistort_folder(root, cam="auto", out_dir=out_dir)
            self.assertEqual(count_out, 2)
            self.assertTrue((out_dir / "front_001.png").exists())
            self.assertTrue((out_dir / "back_002.jpg").exists())

            count_inplace = undistort_folder(root, cam="cam1")
            self.assertEqual(count_inplace, 2)
            reloaded = cv2.imread(str(sample_a))
            self.assertEqual(reloaded.shape, (120, 80, 3))


if __name__ == "__main__":
    unittest.main()
