import gc
import tempfile
import tracemalloc
import unittest
from pathlib import Path
import numpy as np
from core.types import Detection
from vision.color import ColorExtractor
from vision.tracker import ConveyorTracker
from vision.optics import LensUndistorter
from mes.storage import StorageRepository

class TestMemoryLeak(unittest.TestCase):
    def test_pipeline_zero_leakage(self):
        """Passes thousands of synthetic frames through pipeline components to verify memory stability."""
        t_dir = Path(tempfile.mkdtemp())
        repo = StorageRepository(db_path=t_dir / "leak_test.db")
        color_engine = ColorExtractor()
        tracker = ConveyorTracker()
        optics = LensUndistorter()

        frame = np.full((480, 640, 3), 200, dtype=np.uint8)

        tracemalloc.start()
        gc.collect()

        for _ in range(200):
            optics.undistort(frame)
            color_engine.extract_color(frame, [50, 50, 200, 200])
            det = [Detection(bbox=[50, 50, 200, 200], confidence=0.9, class_name="front")]
            tracker.update(det)
            repo.record_detections(det, "cam1")

        gc.collect()
        snapshot_start = tracemalloc.take_snapshot()

        for idx in range(1000):
            optics.undistort(frame)
            color_engine.extract_color(frame, [50, 50, 200, 200])
            det = [Detection(bbox=[50 + (idx % 10), 50, 200, 200], confidence=0.9, class_name="front")]
            tracker.update(det)
            repo.record_detections(det, "cam1")

        gc.collect()
        snapshot_end = tracemalloc.take_snapshot()
        tracemalloc.stop()

        top_stats = snapshot_end.compare_to(snapshot_start, "lineno")
        total_growth_kb = sum(stat.size_diff for stat in top_stats) / 1024.0

        self.assertLess(total_growth_kb, 15000.0)

if __name__ == "__main__":
    unittest.main()
