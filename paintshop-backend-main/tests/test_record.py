import unittest
import tempfile
import time
from pathlib import Path
import numpy as np
import cv2
from tools.record import SegmentedStreamRecorder

class TestRecordModule(unittest.TestCase):
    def test_segment_creation_and_close(self):
        """Verifies video segment file rotation and movement to ready directory."""
        t_dir = Path(tempfile.mkdtemp())
        rec = SegmentedStreamRecorder(
            camera_id="cam_test",
            name="Test Cam",
            rtsp_url="",
            view="front",
            segment_seconds=1,
            out_root=t_dir
        )

        dummy_frame = np.zeros((240, 320, 3), dtype=np.uint8)
        rec._open_new_segment(320, 240, 20.0)
        self.assertIsNotNone(rec.active_writer)
        self.assertTrue(rec.current_temp_path.exists())

        rec.active_writer.write(dummy_frame)
        rec._close_active_segment()

        ready_files = list(rec.ready_dir.glob("*.mp4"))
        self.assertEqual(len(ready_files), 1)
        self.assertNotIn("_final", ready_files[0].name)
        self.assertIn("seg001", ready_files[0].name)

    def test_shared_session_token_names_seg001_identically(self):
        """Verifies two recorders initialized with the same session token produce identical seg001 timestamps."""
        t_dir = Path(tempfile.mkdtemp())
        token = "20261122_120000"

        rec1 = SegmentedStreamRecorder("cam1", "Front", "", "front", 270, 900, t_dir, token)
        rec2 = SegmentedStreamRecorder("cam2", "Back", "", "back", 270, 900, t_dir, token)

        rec1._open_new_segment(320, 240, 20.0, rec1.session_token)
        rec2._open_new_segment(320, 240, 20.0, rec2.session_token)

        self.assertIn(token, rec1.current_temp_path.name)
        self.assertIn(token, rec2.current_temp_path.name)
        self.assertIn("seg001", rec1.current_temp_path.name)
        self.assertIn("seg001", rec2.current_temp_path.name)

        rec1._close_active_segment()
        rec2._close_active_segment()

    def test_request_rotation_stores_pending_token(self):
        """Verifies request_rotation stores the shared token for the capture thread to consume on next frame."""
        t_dir = Path(tempfile.mkdtemp())
        rec = SegmentedStreamRecorder("cam1", "Front", "", "front", 270, 900, t_dir)
        rotation_token = "20261122_130000"
        rec.request_rotation(rotation_token)
        self.assertEqual(rec._pending_rotation_token, rotation_token)

    def test_rotation_token_clears_on_consume(self):
        """Verifies pending rotation token is cleared after being read by the capture logic."""
        t_dir = Path(tempfile.mkdtemp())
        rec = SegmentedStreamRecorder("cam1", "Front", "", "front", 270, 900, t_dir)
        rec.request_rotation("20261122_130000")

        rec._open_new_segment(320, 240, 20.0, rec.session_token)
        pending = rec._pending_rotation_token
        if pending:
            rec._pending_rotation_token = ""
            rec._close_active_segment()
            rec._open_new_segment(320, 240, 20.0, pending)

        self.assertEqual(rec._pending_rotation_token, "")
        self.assertIn("seg002", rec.current_temp_path.name)
        rec._close_active_segment()

    def test_resolve_record_urls_strict_main_and_sub(self):
        """Verifies main stream errors without fallback when missing and sub returns substream."""
        from tools.record import resolve_record_urls
        from core.config import settings
        orig1, orig2 = settings.cam1.main_rtsp_url, settings.cam2.main_rtsp_url
        try:
            u1, u2 = resolve_record_urls("main")
            self.assertIn("s0/live", u1)
            self.assertIn("s0/live", u2)

            s1, s2 = resolve_record_urls("sub")
            self.assertIn("video2", s1)
            self.assertIn("video2", s2)

            settings.cam1.main_rtsp_url = None
            with self.assertRaises(ValueError):
                resolve_record_urls("main")
        finally:
            settings.cam1.main_rtsp_url = orig1
            settings.cam2.main_rtsp_url = orig2

if __name__ == "__main__":
    unittest.main()
