import tempfile
import unittest
from pathlib import Path
import cv2
import numpy as np
from tools.extract_frames import extract_video_frames, resolve_pair

class TestExtractFramesModule(unittest.TestCase):
    def setUp(self):
        """Creates temporary test directories and synthetic test video."""
        self.temp_dir = Path(tempfile.mkdtemp())
        self.ready_dir = self.temp_dir / "02_ready"
        self.batches_dir = self.temp_dir / "batches"
        self.archive_dir = self.temp_dir / "03_archive"
        self.ready_dir.mkdir(parents=True)
        self.batches_dir.mkdir(parents=True)
        self.archive_dir.mkdir(parents=True)

        self.video_path = self.ready_dir / "rec_20261122_120000_seg001_front.mp4"
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(str(self.video_path), fourcc, 10.0, (160, 120))
        for i in range(20):
            frame = np.full((120, 160, 3), (i * 10) % 255, dtype=np.uint8)
            writer.write(frame)
        writer.release()

    def test_extract_video_frames_moves_to_archive(self):
        """Verifies frames are extracted, batch directory created, and video archived."""
        count = extract_video_frames(
            video_path=self.video_path,
            batches_dir=self.batches_dir,
            archive_dir=self.archive_dir,
            target_fps=2.0,
            undistort=False,
            min_motion=0.0
        )
        self.assertGreater(count, 0)
        self.assertFalse(self.video_path.exists())
        archived_video = self.archive_dir / self.video_path.name
        self.assertTrue(archived_video.exists())

        batch_dir = self.batches_dir / self.video_path.stem
        frames = list((batch_dir / "frames").glob("*.png"))
        self.assertEqual(len(frames), count)
        csv_file = batch_dir / f"{self.video_path.stem}.csv"
        self.assertTrue(csv_file.exists())

    def test_resolve_pair_finds_counterpart_in_ready(self):
        """Verifies resolve_pair finds the opposite-view counterpart within a 5-second timestamp window."""
        back = self.ready_dir / "rec_20261122_120003_seg001_back.mp4"
        back.touch()

        result = resolve_pair(self.video_path, self.ready_dir)
        self.assertIsNotNone(result)
        self.assertEqual(result.name, back.name)

    def test_resolve_pair_rejects_outside_window(self):
        """Verifies resolve_pair returns None when timestamp difference exceeds 5 seconds."""
        back = self.ready_dir / "rec_20261122_120010_seg001_back.mp4"
        back.touch()

        result = resolve_pair(self.video_path, self.ready_dir)
        self.assertIsNone(result)

    def test_resolve_pair_ignores_archive_directory(self):
        """Verifies resolve_pair strictly ignores files residing in the archive directory."""
        back_archived = self.archive_dir / "rec_20261122_120001_seg001_back.mp4"
        back_archived.touch()

        result = resolve_pair(self.video_path, self.ready_dir)
        self.assertIsNone(result)

    def test_resolve_pair_returns_none_for_unspecified_view(self):
        """Verifies resolve_pair returns None for videos without front or back in filename."""
        unknown = self.ready_dir / "rec_20261122_120000_seg001_cam3.mp4"
        unknown.touch()

        result = resolve_pair(unknown, self.ready_dir)
        self.assertIsNone(result)

if __name__ == "__main__":
    unittest.main()
