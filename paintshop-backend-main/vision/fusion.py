import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import cv2
import numpy as np
from core.types import Detection

CANONICAL_W = 1080.0
CANONICAL_H = 1920.0


def detection_center(det: Detection) -> Tuple[float, float]:
    """Returns canonical (cx, cy) center using OBB corners when available."""
    if det.obb_corners and len(det.obb_corners) >= 4:
        pts = np.asarray(det.obb_corners, dtype=np.float64)
        return float(np.mean(pts[:, 0])), float(np.mean(pts[:, 1]))
    return (det.bbox[0] + det.bbox[2]) / 2.0, (det.bbox[1] + det.bbox[3]) / 2.0


def detection_top_anchor(det: Detection) -> Tuple[float, float]:
    """Returns top-edge midpoint (hook end) of the OBB or bbox for rigid hanger matching."""
    if det.obb_corners and len(det.obb_corners) >= 4:
        pts = np.asarray(det.obb_corners, dtype=np.float64)
        top_two = pts[np.argsort(pts[:, 1])[:2]]
        return float(np.mean(top_two[:, 0])), float(np.mean(top_two[:, 1]))
    return (det.bbox[0] + det.bbox[2]) / 2.0, float(det.bbox[1])


def detection_height(det: Detection) -> float:
    """Returns apparent vertical height of the detection in pixels."""
    return max(float(det.bbox[3] - det.bbox[1]), 1.0)


def fit_homography(pts_cam2: List[List[float]], pts_cam1: List[List[float]]) -> np.ndarray:
    """Computes a 3x3 projective homography mapping cam2 points to cam1 coordinates."""
    if len(pts_cam2) < 4 or len(pts_cam1) < 4 or len(pts_cam2) != len(pts_cam1):
        raise ValueError("At least 4 matching point pairs are required to fit homography.")
    src = np.asarray(pts_cam2, dtype=np.float64)
    dst = np.asarray(pts_cam1, dtype=np.float64)
    method = cv2.RANSAC if len(pts_cam2) > 4 else 0
    matrix, _ = cv2.findHomography(src, dst, method=method, ransacReprojThreshold=15.0)
    if matrix is None:
        raise ValueError("cv2.findHomography failed to solve a valid transform.")
    return matrix


def save_homography(
    path: Path,
    matrix: np.ndarray,
    pts_cam2: Optional[List[List[float]]] = None,
    pts_cam1: Optional[List[List[float]]] = None
) -> None:
    """Persists a 3x3 homography matrix and calibration point pairs to JSON."""
    path.parent.mkdir(parents=True, exist_ok=True)
    payload: Dict[str, Any] = {"matrix": matrix.tolist()}
    if pts_cam2 is not None and pts_cam1 is not None:
        payload["pts_cam2"] = pts_cam2
        payload["pts_cam1"] = pts_cam1
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)


def load_homography(path: Optional[Path]) -> Optional[np.ndarray]:
    """Loads a 3x3 homography matrix from JSON if present and valid."""
    if path is None or not Path(path).exists():
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        matrix = np.asarray(data["matrix"], dtype=np.float64)
        if matrix.shape == (3, 3):
            return matrix
    except Exception:
        return None
    return None


class CrossCamDeduplicator:
    """Fuses simultaneous dual-camera detections via homography and 1-to-1 bipartite union."""

    def __init__(
        self,
        shared_classes: Optional[List[str]] = None,
        homography_path: Optional[Path] = None,
        homography_matrix: Optional[np.ndarray] = None,
        mirror_x: bool = False,
        offset_u: float = 0.0,
        offset_v: float = 0.0,
        time_window_sec: float = 0.35,
        dist_threshold: float = 0.14,
        scale_threshold: float = 0.22,
        width: float = CANONICAL_W,
        height: float = CANONICAL_H,
        require_homography: bool = False
    ):
        self.shared_classes = set(shared_classes or ["sidel_20"])
        self.homography = homography_matrix if homography_matrix is not None else load_homography(homography_path)
        if require_homography and self.homography is None:
            raise FileNotFoundError(
                f"Homography calibration file missing or invalid: {homography_path}. "
                "Run tools/verify_dedup.py --calibrate-json to generate it."
            )
        self.mirror_x = mirror_x
        self.offset_u = offset_u
        self.offset_v = offset_v
        self.time_window_sec = time_window_sec
        self.dist_threshold = dist_threshold
        self.scale_threshold = scale_threshold
        self.width = width
        self.height = height

    def _project_cam2_uv(self, cx2: float, cy2: float) -> Tuple[float, float]:
        """Projects cam2 canonical pixel center into normalized cam1 (u, v) space."""
        if self.homography is not None:
            vec = np.array([cx2, cy2, 1.0], dtype=np.float64)
            mapped = self.homography @ vec
            denom = mapped[2] if abs(mapped[2]) > 1e-6 else 1.0
            return float(mapped[0] / denom) / self.width, float(mapped[1] / denom) / self.height

        u2 = cx2 / self.width
        if self.mirror_x:
            u2 = 1.0 - u2
        return u2 + self.offset_u, (cy2 / self.height) + self.offset_v

    @staticmethod
    def _colors_conflict(c1: Optional[str], c2: Optional[str]) -> bool:
        """Returns True only when both detections have distinct known paint colors."""
        if not c1 or not c2:
            return False
        n1 = c1.strip().upper()
        n2 = c2.strip().upper()
        if n1 == "STANDARD" or n2 == "STANDARD":
            return False
        return n1 != n2

    def _compute_cost_matrix(self, dets1: List[Detection], dets2: List[Detection]) -> np.ndarray:
        """Builds pairwise matching cost matrix with spatial, scale, and color gates."""
        n1, n2 = len(dets1), len(dets2)
        cost = np.full((n1, n2), np.inf, dtype=np.float64)
        w_u, w_v, lambda_h = 1.0, 1.5, 0.10

        uv1 = [(detection_top_anchor(d)[0] / self.width, detection_top_anchor(d)[1] / self.height) for d in dets1]
        h1 = [detection_height(d) for d in dets1]

        uv2 = [self._project_cam2_uv(*detection_top_anchor(d)) for d in dets2]
        h2 = [detection_height(d) for d in dets2]

        for i in range(n1):
            for j in range(n2):
                if dets1[i].class_name != dets2[j].class_name:
                    continue
                if self._colors_conflict(dets1[i].color, dets2[j].color):
                    continue
                du = uv1[i][0] - uv2[j][0]
                dv = uv1[i][1] - uv2[j][1]
                d_ij = float(np.sqrt(w_u * du * du + w_v * dv * dv))
                if d_ij > self.dist_threshold:
                    continue
                r_ij = abs(h1[i] - h2[j]) / max(h1[i], h2[j], 1.0)
                if r_ij > self.scale_threshold:
                    continue
                cost[i, j] = d_ij + lambda_h * r_ij
        return cost

    def match_pairs(
        self,
        dets1: List[Detection],
        dets2: List[Detection]
    ) -> Tuple[List[Tuple[int, int, float]], List[int], List[int]]:
        """Solves 1-to-1 minimum-cost bipartite matching between two detection lists."""
        n1, n2 = len(dets1), len(dets2)
        if n1 == 0 or n2 == 0:
            return [], list(range(n1)), list(range(n2))

        cost = self._compute_cost_matrix(dets1, dets2)
        matched_i = set()
        matched_j = set()
        pairs: List[Tuple[int, int, float]] = []

        while True:
            min_idx = int(np.argmin(cost))
            i, j = divmod(min_idx, n2)
            best_cost = float(cost[i, j])
            if not np.isfinite(best_cost):
                break
            pairs.append((i, j, best_cost))
            matched_i.add(i)
            matched_j.add(j)
            cost[i, :] = np.inf
            cost[:, j] = np.inf

        unmatched1 = [i for i in range(n1) if i not in matched_i]
        unmatched2 = [j for j in range(n2) if j not in matched_j]
        return pairs, unmatched1, unmatched2

    @staticmethod
    def _merge_pair(d1: Detection, d2: Detection) -> Detection:
        """Merges a matched cam1+cam2 pair into a single detection retaining best attributes."""
        winner = d1 if d1.confidence >= d2.confidence else d2
        other = d2 if winner is d1 else d1
        merged = winner.model_copy(deep=True)
        merged.confidence = max(d1.confidence, d2.confidence)
        merged.fused_from = "CAM1+CAM2"
        if not merged.color and other.color:
            merged.color = other.color
        if not merged.sap_code and other.sap_code:
            merged.sap_code = other.sap_code
        return merged

    def deduplicate(
        self,
        dets1: List[Detection],
        ts1: float,
        dets2: List[Detection],
        ts2: float
    ) -> Tuple[List[Detection], Dict[str, int]]:
        """Fuses shared-class detections across synchronized cam1 and cam2 streams."""
        shared1 = [d for d in dets1 if d.class_name in self.shared_classes]
        other1 = [d for d in dets1 if d.class_name not in self.shared_classes]
        shared2 = [d for d in dets2 if d.class_name in self.shared_classes]
        other2 = [d for d in dets2 if d.class_name not in self.shared_classes]

        fused: List[Detection] = []
        for d in other1:
            copy_d = d.model_copy(deep=True)
            copy_d.fused_from = copy_d.fused_from or "CAM1"
            fused.append(copy_d)
        for d in other2:
            copy_d = d.model_copy(deep=True)
            copy_d.fused_from = copy_d.fused_from or "CAM2"
            fused.append(copy_d)

        merged_count = 0
        single_count = 0
        in_window = ts1 > 0 and ts2 > 0 and abs(ts1 - ts2) <= self.time_window_sec

        if in_window and shared1 and shared2:
            pairs, un1, un2 = self.match_pairs(shared1, shared2)
            for i, j, _ in pairs:
                fused.append(self._merge_pair(shared1[i], shared2[j]))
            for i in un1:
                copy_d = shared1[i].model_copy(deep=True)
                copy_d.fused_from = "CAM1"
                fused.append(copy_d)
            for j in un2:
                copy_d = shared2[j].model_copy(deep=True)
                copy_d.fused_from = "CAM2"
                fused.append(copy_d)
            merged_count = len(pairs)
            single_count = len(un1) + len(un2)
        else:
            active_shared, cam_tag = (shared1, "CAM1") if ts1 >= ts2 else (shared2, "CAM2")
            if not active_shared and (shared1 or shared2):
                active_shared, cam_tag = (shared1, "CAM1") if shared1 else (shared2, "CAM2")
            for d in active_shared:
                copy_d = d.model_copy(deep=True)
                copy_d.fused_from = cam_tag
                fused.append(copy_d)
            single_count = len(active_shared)

        stats = {
            "raw_shared": len(shared1) + len(shared2),
            "merged_pairs": merged_count,
            "single_cam_kept": single_count
        }
        return fused, stats
