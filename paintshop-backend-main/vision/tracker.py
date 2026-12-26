import time
from typing import List, Dict, Tuple, Any
import numpy as np
from core.types import Detection


class TrackItem:
    def __init__(self, track_id: int, bbox: List[int], class_name: str):
        self.track_id = track_id
        self.bbox = list(bbox)
        self.class_name = class_name
        self.class_votes: Dict[str, int] = {class_name: 1}
        self.misses = 0
        self.hits = 1
        self.counted = False
        self.vx = 0.0
        self.vy = 0.0

    def predict(self) -> List[int]:
        """Advances bbox by damped velocity on missed frames for motion prediction."""
        if self.misses == 0 or (abs(self.vx) < 0.5 and abs(self.vy) < 0.5):
            return self.bbox
        dx = int(round(self.vx))
        dy = int(round(self.vy))
        self.vx *= 0.95
        self.vy *= 0.95
        self.bbox = [self.bbox[0] + dx, self.bbox[1] + dy, self.bbox[2] + dx, self.bbox[3] + dy]
        return self.bbox

    def update(self, bbox: List[int], class_name: str, vote_class: bool = True):
        """Updates track bbox, EMA velocity, optional class vote, hits, and resets misses."""
        old_cx = (self.bbox[0] + self.bbox[2]) / 2.0
        old_cy = (self.bbox[1] + self.bbox[3]) / 2.0
        new_cx = (bbox[0] + bbox[2]) / 2.0
        new_cy = (bbox[1] + bbox[3]) / 2.0
        dt = float(self.misses + 1)
        inst_vx = (new_cx - old_cx) / dt
        inst_vy = (new_cy - old_cy) / dt
        if self.hits == 1:
            self.vx = inst_vx
            self.vy = inst_vy
        else:
            self.vx = 0.6 * self.vx + 0.4 * inst_vx
            self.vy = 0.6 * self.vy + 0.4 * inst_vy

        self.bbox = list(bbox)
        self.misses = 0
        self.hits += 1
        if vote_class:
            self.class_votes[class_name] = self.class_votes.get(class_name, 0) + 1
            self.class_name = max(self.class_votes, key=lambda k: self.class_votes[k])


class ConveyorTracker:
    def __init__(
        self,
        iou_threshold: float = 0.30,
        max_misses: int = 45,
        centroid_threshold: float = 0.06,
        frame_w: float = 1080.0,
        frame_h: float = 1920.0,
        high_conf_threshold: float = 0.60,
        anchor_iou_threshold: float = 0.45,
        anchor_ttl_sec: float = 2.0
    ):
        self.iou_threshold = iou_threshold
        self.max_misses = max_misses
        self.centroid_threshold = centroid_threshold
        self.frame_w = frame_w
        self.frame_h = frame_h
        self.high_conf_threshold = high_conf_threshold
        self.anchor_iou_threshold = anchor_iou_threshold
        self.anchor_ttl_sec = anchor_ttl_sec
        self.next_id = 1
        self.tracks: Dict[int, TrackItem] = {}
        self.anchors: List[Dict[str, Any]] = []

    def _compute_iou(self, boxA: List[int], boxB: List[int]) -> float:
        """Calculates intersection over union ratio between two bounding boxes."""
        xA = max(boxA[0], boxB[0])
        yA = max(boxA[1], boxB[1])
        xB = min(boxA[2], boxB[2])
        yB = min(boxA[3], boxB[3])

        inter_w = max(0, xB - xA)
        inter_h = max(0, yB - yA)
        inter_area = inter_w * inter_h

        areaA = max(0, boxA[2] - boxA[0]) * max(0, boxA[3] - boxA[1])
        areaB = max(0, boxB[2] - boxB[0]) * max(0, boxB[3] - boxB[1])
        union = float(areaA + areaB - inter_area)

        return (inter_area / union) if union > 0 else 0.0

    def _normalized_distance(self, boxA: List[int], boxB: List[int]) -> float:
        """Calculates normalized Euclidean center distance between two boxes."""
        cax = (boxA[0] + boxA[2]) / 2.0
        cay = (boxA[1] + boxA[3]) / 2.0
        cbx = (boxB[0] + boxB[2]) / 2.0
        cby = (boxB[1] + boxB[3]) / 2.0
        dx = (cax - cbx) / self.frame_w
        dy = (cay - cby) / self.frame_h
        return float(np.sqrt(dx * dx + dy * dy))

    def _match_score(
        self,
        det: Detection,
        pred_bbox: List[int],
        track_class: str,
        iou_thresh: float,
        cent_thresh: float
    ) -> float:
        """Scores spatial compatibility using IoU with normalized centroid fallback."""
        same_cls_bonus = 0.05 if det.class_name == track_class else 0.0
        iou = self._compute_iou(det.bbox, pred_bbox)
        if iou >= iou_thresh:
            return iou + same_cls_bonus
        dist = self._normalized_distance(det.bbox, pred_bbox)
        if dist <= cent_thresh:
            return iou_thresh * (1.0 - dist / max(cent_thresh, 1e-6)) + same_cls_bonus
        return -1.0

    def _assign_stage(
        self,
        dets: List[Detection],
        track_ids: List[int],
        pred_boxes: Dict[int, List[int]],
        iou_thresh: float,
        cent_thresh: float,
        vote_class: bool
    ) -> Tuple[set, set]:
        """Greedily matches detections to candidate track IDs and updates matched tracks."""
        matched_det_indices = set()
        matched_track_ids = set()
        if not dets or not track_ids:
            return matched_det_indices, matched_track_ids

        score_matrix = np.full((len(dets), len(track_ids)), -1.0, dtype=float)
        for d_idx, det in enumerate(dets):
            for t_idx, tid in enumerate(track_ids):
                score_matrix[d_idx, t_idx] = self._match_score(
                    det,
                    pred_boxes[tid],
                    self.tracks[tid].class_name,
                    iou_thresh,
                    cent_thresh
                )

        while score_matrix.size > 0:
            max_val = float(np.max(score_matrix))
            if max_val < 0.0:
                break
            d_idx, t_idx = np.unravel_index(np.argmax(score_matrix), score_matrix.shape)
            tid = track_ids[t_idx]
            dets[d_idx].track_id = tid
            self.tracks[tid].update(dets[d_idx].bbox, dets[d_idx].class_name, vote_class=vote_class)
            matched_det_indices.add(d_idx)
            matched_track_ids.add(tid)
            score_matrix[d_idx, :] = -1.0
            score_matrix[:, t_idx] = -1.0

        return matched_det_indices, matched_track_ids

    def update(self, detections: List[Detection], high_conf_threshold: float = None) -> List[Detection]:
        """Runs ByteTrack two-stage matching with velocity prediction; returns high-conf tracked detections."""
        thresh = self.high_conf_threshold if high_conf_threshold is None else high_conf_threshold
        pred_boxes = {tid: track.predict() for tid, track in self.tracks.items()}

        high_dets = [d for d in detections if d.confidence >= thresh]
        low_dets = [d for d in detections if d.confidence < thresh]

        active_ids = list(self.tracks.keys())
        matched_high_idx, matched_tids_1 = self._assign_stage(
            high_dets, active_ids, pred_boxes, self.iou_threshold, self.centroid_threshold, vote_class=True
        )

        rem_ids = [tid for tid in active_ids if tid not in matched_tids_1]
        _, matched_tids_2 = self._assign_stage(
            low_dets, rem_ids, pred_boxes, max(self.iou_threshold, 0.35), self.centroid_threshold * 0.7, vote_class=False
        )
        all_matched_tids = matched_tids_1 | matched_tids_2

        for d_idx, det in enumerate(high_dets):
            if d_idx not in matched_high_idx:
                new_id = self.next_id
                self.next_id += 1
                det.track_id = new_id
                self.tracks[new_id] = TrackItem(new_id, det.bbox, det.class_name)

        dead_ids = []
        for tid, track in self.tracks.items():
            if tid not in all_matched_tids:
                track.misses += 1
                if track.misses > self.max_misses:
                    dead_ids.append(tid)
        for tid in dead_ids:
            del self.tracks[tid]

        now = time.monotonic()
        for anchor in self.anchors:
            for det in detections:
                if self._compute_iou(det.bbox, anchor["bbox"]) >= self.anchor_iou_threshold:
                    anchor["last_seen"] = now
                    break
        self.anchors = [a for a in self.anchors if (now - a["last_seen"]) <= self.anchor_ttl_sec]

        return high_dets

    def pop_newly_confirmed(self, detections: List[Detection], min_hits: int = 8) -> List[Detection]:
        """Returns detections whose tracks just reached min_hits, suppressing anchored stationary spots."""
        confirmed: List[Detection] = []
        now = time.monotonic()
        for det in detections:
            tid = det.track_id
            if tid is None:
                continue
            track = self.tracks.get(tid)
            if track is not None and not track.counted and track.hits >= min_hits:
                track.counted = True
                det.class_name = track.class_name
                anchored = False
                for anchor in self.anchors:
                    if self._compute_iou(det.bbox, anchor["bbox"]) >= self.anchor_iou_threshold:
                        anchor["last_seen"] = now
                        anchored = True
                        break
                if not anchored:
                    self.anchors.append({"bbox": list(det.bbox), "last_seen": now})
                    confirmed.append(det)
        return confirmed
