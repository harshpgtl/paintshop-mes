import unittest
from pathlib import Path
import tempfile
import numpy as np
from core.types import Detection
from vision.fusion import CrossCamDeduplicator, fit_homography, save_homography, load_homography
from vision.tracker import ConveyorTracker


def _make_sidel(cx: int, cy: int, w: int = 60, h: int = 460, conf: float = 0.90, color: str = "PURE_WHITE") -> Detection:
    """Creates a synthetic sidel_20 detection centered at (cx, cy)."""
    x1 = cx - w // 2
    y1 = cy - h // 2
    x2 = cx + w // 2
    y2 = cy + h // 2
    return Detection(
        bbox=[x1, y1, x2, y2],
        confidence=conf,
        class_name="sidel_20",
        color=color,
        obb_corners=[[x1, y1], [x2, y1], [x2, y2], [x1, y2]],
    )


class TestSideLDeduplication(unittest.TestCase):
    def test_six_vs_five_union(self):
        """6 sidel_20 on cam1 + 5 matching on cam2 must fuse to 6 parts."""
        positions = [(180, 1220, 480), (410, 1210, 480), (670, 1230, 480), (380, 1130, 360), (580, 1110, 360), (760, 1130, 360)]
        cam1 = [_make_sidel(x, y, h=h, conf=0.91) for x, y, h in positions]
        cam2 = [_make_sidel(x + 15, y - 10, h=h, conf=0.87) for x, y, h in positions[:5]]

        dedup = CrossCamDeduplicator(shared_classes=["sidel_20"], mirror_x=False)
        fused, stats = dedup.deduplicate(cam1, 100.0, cam2, 100.05)

        self.assertEqual(len(fused), 6)
        self.assertEqual(stats["merged_pairs"], 5)
        self.assertEqual(stats["single_cam_kept"], 1)
        sources = [d.fused_from for d in fused]
        self.assertEqual(sources.count("CAM1+CAM2"), 5)
        self.assertEqual(sources.count("CAM1"), 1)

    def test_mutual_occlusion_union(self):
        """5 on cam1 + 5 on cam2 each missing a different part must fuse to 6."""
        positions = [(180, 1220, 480), (410, 1210, 480), (670, 1230, 480), (380, 1130, 360), (580, 1110, 360), (760, 1130, 360)]
        cam1 = [_make_sidel(x, y, h=h) for idx, (x, y, h) in enumerate(positions) if idx != 2]
        cam2 = [_make_sidel(x + 10, y, h=h) for idx, (x, y, h) in enumerate(positions) if idx != 5]

        dedup = CrossCamDeduplicator(shared_classes=["sidel_20"], mirror_x=False)
        fused, stats = dedup.deduplicate(cam1, 50.0, cam2, 50.1)

        self.assertEqual(len(fused), 6)
        self.assertEqual(stats["merged_pairs"], 4)
        self.assertEqual(stats["single_cam_kept"], 2)

    def test_homography_alignment_and_persistence(self):
        """Homography maps shifted/scaled cam2 points onto cam1 before matching."""
        pts_cam1 = [[100.0, 400.0], [900.0, 400.0], [900.0, 1600.0], [100.0, 1600.0]]
        pts_cam2 = [[40.0, 420.0], [760.0, 410.0], [770.0, 1520.0], [35.0, 1510.0]]
        matrix = fit_homography(pts_cam2, pts_cam1)

        tmp = Path(tempfile.mkdtemp()) / "h.json"
        save_homography(tmp, matrix, pts_cam2, pts_cam1)
        loaded = load_homography(tmp)
        self.assertIsNotNone(loaded)

        dedup = CrossCamDeduplicator(shared_classes=["sidel_20"], homography_path=tmp)
        cam1 = [_make_sidel(100, 400), _make_sidel(900, 1600)]
        cam2 = [_make_sidel(40, 420), _make_sidel(770, 1520)]
        fused, stats = dedup.deduplicate(cam1, 10.0, cam2, 10.05)

        self.assertEqual(len(fused), 2)
        self.assertEqual(stats["merged_pairs"], 2)

    def test_color_mismatch_not_merged(self):
        """Distinct known colors at the same spot must not be merged."""
        dedup = CrossCamDeduplicator(shared_classes=["sidel_20"], mirror_x=False)
        cam1 = [_make_sidel(400, 1200, color="PURE_WHITE")]
        cam2 = [_make_sidel(405, 1205, color="JET_BLACK")]

        fused, stats = dedup.deduplicate(cam1, 10.0, cam2, 10.05)
        self.assertEqual(len(fused), 2)
        self.assertEqual(stats["merged_pairs"], 0)

    def test_foreground_background_scale_separation(self):
        """Foreground (~500px) and background (~260px) rows at same x do not false-merge."""
        dedup = CrossCamDeduplicator(shared_classes=["sidel_20"], mirror_x=False)
        cam1 = [_make_sidel(400, 1200, h=520)]
        cam2 = [_make_sidel(400, 1180, h=260)]

        fused, stats = dedup.deduplicate(cam1, 10.0, cam2, 10.05)
        self.assertEqual(len(fused), 2)
        self.assertEqual(stats["merged_pairs"], 0)

    def test_stale_time_window_falls_back_to_fresher_cam(self):
        """When cam2 is stale beyond time_window_sec, fresher cam1 passes without double counting."""
        dedup = CrossCamDeduplicator(shared_classes=["sidel_20"], time_window_sec=0.35)
        cam1 = [_make_sidel(400, 1200)]
        cam2 = [_make_sidel(400, 1200)]

        fused, stats = dedup.deduplicate(cam1, 100.0, cam2, 95.0)
        self.assertEqual(len(fused), 1)
        self.assertEqual(fused[0].fused_from, "CAM1")
        self.assertEqual(stats["merged_pairs"], 0)

    def test_track_once_across_ten_frames(self):
        """6 sidel_20 parts moving across 10 consecutive frames confirm exactly 6 times."""
        tracker = ConveyorTracker(iou_threshold=0.30, max_misses=15)
        total_confirmed = 0

        for frame_idx in range(10):
            dx = frame_idx * 12
            dets = [_make_sidel(150 + i * 130 + dx, 1200, h=460) for i in range(6)]
            tracked = tracker.update(dets)
            confirmed = tracker.pop_newly_confirmed(tracked, min_hits=8)
            total_confirmed += len(confirmed)

        self.assertEqual(total_confirmed, 6)

    def test_majority_class_voting_prevents_edge_flip_double_count(self):
        """Split-second sider_20_small -> front_20 flip must confirm once as front_20."""
        tracker = ConveyorTracker(iou_threshold=0.30, max_misses=15)
        confirmed_all = []
        for frame_idx in range(9):
            dx = frame_idx * 10
            cls_name = "sider_20_small" if frame_idx < 3 else "front_20"
            det = Detection(
                bbox=[200 + dx, 300, 600 + dx, 800],
                confidence=0.88,
                class_name=cls_name,
            )
            tracked = tracker.update([det])
            confirmed_all.extend(tracker.pop_newly_confirmed(tracked, min_hits=8))

        self.assertEqual(len(confirmed_all), 1)
        self.assertEqual(confirmed_all[0].class_name, "front_20")

    def test_bytetrack_low_conf_keeps_track_alive(self):
        """Low-conf detections (0.35) sustain an active track without spawning new tracks."""
        tracker = ConveyorTracker(iou_threshold=0.30, max_misses=10, high_conf_threshold=0.60)
        noise = tracker.update([Detection(bbox=[50, 50, 150, 150], confidence=0.35, class_name="top_20")])
        self.assertEqual(noise, [])
        self.assertEqual(len(tracker.tracks), 0)

        confirmed = []
        for idx in range(18):
            conf = 0.85 if (idx < 8 or idx >= 15) else 0.35
            det = Detection(bbox=[300, 300, 700, 500], confidence=conf, class_name="top_20")
            tracked = tracker.update([det])
            confirmed.extend(tracker.pop_newly_confirmed(tracked, min_hits=8))

        self.assertEqual(len(confirmed), 1)
        self.assertEqual(len(tracker.tracks), 1)

    def test_velocity_prediction_across_missed_frames(self):
        """Track moving horizontally re-links across 5 missed frames via velocity prediction."""
        tracker = ConveyorTracker(iou_threshold=0.30, max_misses=15, high_conf_threshold=0.60)
        tids = []
        for idx in range(5):
            x = 200 + idx * 25
            res = tracker.update([Detection(bbox=[x, 400, x + 120, 600], confidence=0.90, class_name="top_20")])
            tids.append(res[0].track_id)

        for _ in range(5):
            tracker.update([])

        x_reappear = 200 + 10 * 25
        res = tracker.update([Detection(bbox=[x_reappear, 400, x_reappear + 120, 600], confidence=0.90, class_name="top_20")])
        self.assertEqual(res[0].track_id, tids[0])

    def test_missing_homography_fails_when_required(self):
        """CrossCamDeduplicator raises FileNotFoundError transparently when homography is required."""
        missing_path = Path(tempfile.mkdtemp()) / "does_not_exist.json"
        with self.assertRaises(FileNotFoundError):
            CrossCamDeduplicator(
                shared_classes=["sidel_20"],
                homography_path=missing_path,
                require_homography=True,
            )

    def test_stationary_anchor_prevents_flicker_and_class_flip_recount(self):
        """Stationary part flickering off past max_misses and reappearing (even with flipped class) is not recounted."""
        import time
        tracker = ConveyorTracker(max_misses=5, anchor_iou_threshold=0.45, anchor_ttl_sec=0.15)
        box = [300, 400, 420, 900]
        confirmed_total = 0

        for _ in range(8):
            dets = tracker.update([Detection(bbox=box, confidence=0.85, class_name="sidel_20")])
            confirmed_total += len(tracker.pop_newly_confirmed(dets, min_hits=8))
        self.assertEqual(confirmed_total, 1)

        for _ in range(7):
            tracker.update([])

        for _ in range(8):
            dets = tracker.update([Detection(bbox=box, confidence=0.80, class_name="sider_20_small")])
            confirmed_total += len(tracker.pop_newly_confirmed(dets, min_hits=8))
        self.assertEqual(confirmed_total, 1)

        time.sleep(0.20)
        for _ in range(7):
            tracker.update([])
        for _ in range(8):
            dets = tracker.update([Detection(bbox=box, confidence=0.85, class_name="sidel_20")])
            confirmed_total += len(tracker.pop_newly_confirmed(dets, min_hits=8))
        self.assertEqual(confirmed_total, 2)


if __name__ == "__main__":
    unittest.main()
