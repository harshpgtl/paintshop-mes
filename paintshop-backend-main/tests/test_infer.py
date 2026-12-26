import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
import cv2
import numpy as np
from tools.infer import infer_folder


class TestInferTool(unittest.TestCase):
    def test_infer_folder_saves_annotated_images(self):
        """Verifies folder inference saves annotated images to infer_out without modifying originals."""
        tmp = Path(tempfile.mkdtemp())
        frames_dir = tmp / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        img = np.zeros((1920, 1080, 3), dtype=np.uint8)
        cv2.imwrite(str(frames_dir / "sample.png"), img)

        fake_obb = MagicMock()
        fake_obb.cls.int.return_value.cpu.return_value.tolist.return_value = [0, 1]
        fake_res = MagicMock()
        fake_res.names = {0: "front_20", 1: "sidel_20"}
        fake_res.obb = fake_obb
        fake_res.plot.return_value = img.copy()

        fake_yolo = MagicMock()
        fake_yolo.return_value.predict.return_value = [fake_res]

        with patch("ultralytics.YOLO", fake_yolo):
            counts = infer_folder(tmp)

        self.assertEqual(counts, {"front_20": 1, "sidel_20": 1})
        self.assertTrue((frames_dir / "infer_out" / "sample.png").exists())


if __name__ == "__main__":
    unittest.main()
