import math
from typing import Dict, Tuple, Optional, List
import cv2
import numpy as np

COLOR_SWATCHES: Dict[str, Tuple[float, float, float]] = {
    "PURE_WHITE": (95.0, 0.0, 2.0),
    "COOL_GREY": (65.0, -1.0, -2.0),
    "JET_BLACK": (15.0, 0.0, 0.0),
    "PRIMER_BEIGE": (80.0, 2.0, 15.0)
}

class ColorExtractor:
    def __init__(self, swatches: Optional[Dict[str, Tuple[float, float, float]]] = None):
        self.swatches = swatches or COLOR_SWATCHES

    def _calculate_delta_e(self, lab1: Tuple[float, float, float], lab2: Tuple[float, float, float]) -> float:
        """Calculates Euclidean color difference in CIELAB color space."""
        dl = lab1[0] - lab2[0]
        da = lab1[1] - lab2[1]
        db = lab1[2] - lab2[2]
        return math.sqrt(dl * dl + da * da + db * db)

    def extract_color(self, frame: np.ndarray, bbox: List[int]) -> Tuple[str, float]:
        """Samples median CIELAB vector from center region and matches reference swatch."""
        if frame is None or len(bbox) < 4:
            return "UNKNOWN", 999.0

        x1, y1, x2, y2 = bbox
        h, w = frame.shape[:2]
        x1, x2 = max(0, x1), min(w, x2)
        y1, y2 = max(0, y1), min(h, y2)

        box_w = x2 - x1
        box_h = y2 - y1
        if box_w < 10 or box_h < 10:
            return "UNKNOWN", 999.0

        crop_x1 = x1 + int(box_w * 0.25)
        crop_x2 = x2 - int(box_w * 0.25)
        crop_y1 = y1 + int(box_h * 0.25)
        crop_y2 = y2 - int(box_h * 0.25)

        roi = frame[crop_y1:crop_y2, crop_x1:crop_x2]
        if roi.size == 0:
            return "UNKNOWN", 999.0

        lab_roi = cv2.cvtColor(roi, cv2.COLOR_BGR2Lab)
        l_median = float(np.median(lab_roi[:, :, 0])) * (100.0 / 255.0)
        a_median = float(np.median(lab_roi[:, :, 1])) - 128.0
        b_median = float(np.median(lab_roi[:, :, 2])) - 128.0
        sample_lab = (l_median, a_median, b_median)

        best_match = "UNKNOWN"
        min_delta = 999.0

        for name, swatch_lab in self.swatches.items():
            delta = self._calculate_delta_e(sample_lab, swatch_lab)
            if delta < min_delta:
                min_delta = delta
                best_match = name

        return (best_match, round(min_delta, 2)) if min_delta <= 15.0 else ("UNKNOWN", round(min_delta, 2))
