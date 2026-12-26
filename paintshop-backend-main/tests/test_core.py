import unittest
from pathlib import Path
from core.config import settings
from core.types import Detection, StationHealth, CameraHealth, BatchInfo

class TestCoreModule(unittest.TestCase):
    def test_settings_loading(self):
        """Verifies settings load properly with default values."""
        self.assertIsNotNone(settings.server.port)
        self.assertEqual(settings.cam1.id, "cam1")
        self.assertEqual(settings.cam2.id, "cam2")

    def test_storage_paths_resolution(self):
        """Verifies external storage path tree creation."""
        paths = settings.storage.resolve_paths()
        self.assertTrue(paths["recording"].exists())
        self.assertTrue(paths["ready"].exists())
        self.assertTrue(paths["archive"].exists())
        self.assertTrue(paths["models"].exists())
        self.assertTrue(paths["base_models"].exists())

    def test_model_and_base_model_path_resolution(self):
        """Verifies trained and base models resolve inside data_dir."""
        from core.config import resolve_model_path, resolve_base_model_path
        paths = settings.storage.resolve_paths()
        self.assertEqual(resolve_model_path("models/best.pt"), paths["models"] / "best.pt")
        self.assertEqual(resolve_base_model_path("yolo11s-obb.pt"), paths["base_models"] / "yolo11s-obb.pt")
        self.assertTrue(paths["batches"].exists())
        self.assertTrue(paths["runs"].exists())
        self.assertTrue(paths["mlruns"].exists())

    def test_types_validation(self):
        """Verifies detection and health schema validation."""
        det = Detection(bbox=[10, 20, 100, 200], confidence=0.95, class_name="front")
        self.assertEqual(det.class_name, "front")
        self.assertEqual(det.confidence, 0.95)

        h = StationHealth(
            status="healthy",
            timestamp=123456.7,
            run_mode="production",
            cam1=CameraHealth(fps=20.0, online=True),
            cam2=CameraHealth(fps=20.0, online=True),
            model_name="yolo11n",
            model_version="1.0.0",
            gpu_vram_mb=1200,
            disk_free_gb=150.0
        )
        self.assertEqual(h.status, "healthy")

if __name__ == "__main__":
    unittest.main()
