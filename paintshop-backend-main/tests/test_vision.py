import unittest
import numpy as np
from core.types import Detection
from vision.optics import LensUndistorter
from vision.color import ColorExtractor
from vision.tracker import ConveyorTracker
from vision.camera import generate_placeholder

class TestVisionModule(unittest.TestCase):
    def test_placeholder_generation(self):
        """Verifies offline camera placeholder generation."""
        img = generate_placeholder("TEST OFFLINE", "Sub")
        self.assertIsNotNone(img)
        self.assertEqual(img.shape[2], 3)

    def test_color_extraction(self):
        """Verifies CIELAB paint color matching against known swatches."""
        extractor = ColorExtractor()
        white_frame = np.full((300, 300, 3), 245, dtype=np.uint8)
        color_name, delta_e = extractor.extract_color(white_frame, [50, 50, 250, 250])
        self.assertEqual(color_name, "PURE_WHITE")
        self.assertLess(delta_e, 10.0)

    def test_conveyor_tracker(self):
        """Verifies track persistence across consecutive bounding boxes."""
        tracker = ConveyorTracker(iou_threshold=0.3)
        det1 = [Detection(bbox=[100, 100, 200, 200], confidence=0.9, class_name="front")]
        tracked1 = tracker.update(det1)
        self.assertEqual(len(tracked1), 1)
        tid = tracked1[0].track_id
        self.assertIsNotNone(tid)

        det2 = [Detection(bbox=[105, 102, 205, 202], confidence=0.88, class_name="front")]
        tracked2 = tracker.update(det2)
        self.assertEqual(tracked2[0].track_id, tid)

    def test_lens_undistorter_passthrough(self):
        """Verifies undistorter behaves gracefully without calibration files."""
        undistorter = LensUndistorter()
        dummy = np.zeros((100, 100, 3), dtype=np.uint8)
        res = undistorter.undistort(dummy)
        self.assertEqual(res.shape, (100, 100, 3))

    def test_missing_model_graceful(self):
        """Verifies detector handles missing model weights gracefully."""
        from vision.detector import YOLODetector
        detector = YOLODetector(model_path="non_existent_folder/missing.pt")
        self.assertFalse(detector.is_loaded)
        self.assertIsNotNone(detector.load_error)
        dummy = np.zeros((640, 640, 3), dtype=np.uint8)
        dets = detector.predict(dummy)
        self.assertEqual(dets, [])

if __name__ == "__main__":
    unittest.main()
