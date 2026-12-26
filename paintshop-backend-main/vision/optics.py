import json
from pathlib import Path
from typing import Optional, Tuple, Dict
import cv2
import numpy as np

class LensUndistorter:
    def __init__(self, calibration_path: Optional[Path] = None):
        self.camera_matrix: Optional[np.ndarray] = None
        self.dist_coeffs: Optional[np.ndarray] = None
        self.maps: Dict[Tuple[int, int], Tuple[np.ndarray, np.ndarray]] = {}
        if calibration_path and Path(calibration_path).exists():
            self.load_calibration(calibration_path)

    def load_calibration(self, calibration_path: Path) -> bool:
        """Loads lens distortion parameters and precomputes remap coordinate grids."""
        with open(calibration_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        self.camera_matrix = np.array(data["camera_matrix"], dtype=np.float32)
        self.dist_coeffs = np.array(data["dist_coeffs"], dtype=np.float32)
        self.maps.clear()
        return True

    def _compute_maps(self, w: int, h: int) -> Tuple[np.ndarray, np.ndarray]:
        """Precomputes fixed coordinate lookup grids once for fast remapping."""
        cx = w / 2.0
        cy = h / 2.0
        fx = w * 1.3
        fy = w * 1.3

        if self.dist_coeffs is not None:
            dist = self.dist_coeffs
        else:
            dist = np.array([-0.28, 0.08, 0.0, 0.0], dtype=np.float32)

        K = np.array([[fx, 0.0, cx], [0.0, fy, cy], [0.0, 0.0, 1.0]], dtype=np.float32)

        new_cam_mtx, _ = cv2.getOptimalNewCameraMatrix(K, dist, (w, h), 0, (w, h))
        return cv2.initUndistortRectifyMap(
            K, dist, None, new_cam_mtx, (w, h), cv2.CV_16SC2
        )

    def undistort(self, frame: np.ndarray) -> np.ndarray:
        """Applies precomputed optical remap to straighten barrel distortion."""
        if frame is None:
            return frame
        h, w = frame.shape[:2]
        key = (w, h)
        if key not in self.maps:
            self.maps[key] = self._compute_maps(w, h)
        map1, map2 = self.maps[key]
        return cv2.remap(frame, map1, map2, cv2.INTER_LINEAR)
