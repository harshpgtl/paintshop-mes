import os

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp|stimeout;3000000")

import socket
import threading
import time
from typing import Optional, Tuple
import cv2
import numpy as np
from core.types import CameraHealth

def is_socket_reachable(host: str, port: int = 554, timeout: float = 0.5) -> bool:
    """Verifies if camera network port is reachable before opening video capture."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False

def generate_placeholder(title: str, subtitle: str, w: int = 480, h: int = 854) -> np.ndarray:
    """Renders a static offline placeholder card with zero ongoing CPU cost."""
    img = np.full((h, w, 3), 18, dtype=np.uint8)
    cv2.rectangle(img, (12, 12), (w - 12, h - 12), (35, 40, 50), 1)
    cv2.putText(img, title, (24, h // 2 - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (240, 240, 245), 2)
    cv2.putText(img, subtitle, (24, h // 2 + 20), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (120, 130, 150), 1)
    return img

class RTSPCameraWorker:
    def __init__(
        self,
        camera_id: str,
        name: str,
        ip: str,
        rtsp_url: str,
        rotation: int = 270,
        flip_h: bool = False,
        flip_v: bool = False
    ):
        self.camera_id = camera_id
        self.name = name
        self.ip = ip
        self.rtsp_url = rtsp_url
        self.rotation = rotation
        self.flip_h = flip_h
        self.flip_v = flip_v

        self.running = False
        self.thread: Optional[threading.Thread] = None
        self.lock = threading.Lock()

        self.latest_frame: Optional[np.ndarray] = None
        self.latest_display: Optional[np.ndarray] = None
        self.latest_timestamp: float = 0.0
        self.latest_frame_id: int = 0
        self._slot: Optional[Tuple[np.ndarray, np.ndarray, float, int]] = None
        self.fps: float = 0.0
        self.online: bool = False
        self.reconnect_count: int = 0
        self.placeholder = generate_placeholder(f"{self.name} OFFLINE", f"Checking {self.ip}:554...")

    def start(self):
        """Launches continuous asynchronous stream capture thread."""
        if self.running:
            return
        self.running = True
        self.thread = threading.Thread(target=self._capture_loop, daemon=True)
        self.thread.start()

    def stop(self):
        """Stops stream capture loop and waits for thread exit."""
        self.running = False
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=1.0)

    def _apply_orientation(self, frame: np.ndarray) -> np.ndarray:
        """Transforms frame orientation with rotation and mirror flips."""
        if self.rotation == 90:
            frame = cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
        elif self.rotation == 180:
            frame = cv2.rotate(frame, cv2.ROTATE_180)
        elif self.rotation == 270:
            frame = cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)

        if self.flip_h and self.flip_v:
            frame = cv2.flip(frame, -1)
        elif self.flip_h:
            frame = cv2.flip(frame, 1)
        elif self.flip_v:
            frame = cv2.flip(frame, 0)

        return frame

    def _capture_loop(self):
        """Continuously reads RTSP frames with socket verification and self-healing."""
        while self.running:
            if not is_socket_reachable(self.ip, 554, timeout=0.25):
                with self.lock:
                    self.online = False
                    self.fps = 0.0
                time.sleep(1.0)
                continue

            cap = cv2.VideoCapture(self.rtsp_url, cv2.CAP_FFMPEG)
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 2)

            if not cap.isOpened():
                with self.lock:
                    self.online = False
                time.sleep(1.0)
                continue

            with self.lock:
                self.online = True
                self.reconnect_count += 1

            frame_count = 0
            t_start = time.time()

            try:
                while self.running:
                    ret, frame = cap.read()
                    if not ret or frame is None:
                        break

                    transformed = self._apply_orientation(frame)
                    h_t, w_t = transformed.shape[:2]
                    disp_w = 480
                    disp_h = int(h_t * (disp_w / float(w_t)))
                    disp_frame = cv2.resize(transformed, (disp_w, disp_h), interpolation=cv2.INTER_LINEAR)
                    now = time.time()
                    fid = self.latest_frame_id + 1
                    slot = (transformed, disp_frame, now, fid)

                    with self.lock:
                        self._slot = slot
                        self.latest_frame = transformed
                        self.latest_display = disp_frame
                        self.latest_timestamp = now
                        self.latest_frame_id = fid
                        frame_count += 1

                    if now - t_start >= 1.0:
                        with self.lock:
                            self.fps = round(frame_count / (now - t_start), 1)
                        frame_count = 0
                        t_start = now

            finally:
                cap.release()
                with self.lock:
                    self.online = False
                time.sleep(0.5)

    def get_display_frame(self) -> Tuple[np.ndarray, bool, float]:
        """Returns the pre-downscaled 480p display frame with copy outside lock."""
        with self.lock:
            slot = self._slot
            online = self.online
            last_ts = self.latest_timestamp
        now = time.time()
        is_stale = (now - last_ts) > 2.0 if last_ts > 0 else True
        if online and not is_stale and slot is not None and slot[1] is not None:
            return slot[1].copy(), True, slot[2]
        return self.placeholder.copy(), False, last_ts

    def get_frame(self) -> Tuple[np.ndarray, bool, float]:
        """Returns the latest captured frame or offline placeholder with copy outside lock."""
        with self.lock:
            slot = self._slot
            online = self.online
            last_ts = self.latest_timestamp
        now = time.time()
        is_stale = (now - last_ts) > 1.5 if last_ts > 0 else True
        if online and not is_stale and slot is not None and slot[0] is not None:
            return slot[0].copy(), True, slot[2]
        return self.placeholder.copy(), False, last_ts

    def get_health(self) -> CameraHealth:
        """Returns current operational telemetry and frame freshness."""
        with self.lock:
            age = round(time.time() - self.latest_timestamp, 2) if self.latest_timestamp > 0 else 999.0
            return CameraHealth(
                fps=self.fps,
                online=self.online and (age < 1.5),
                reconnects=self.reconnect_count,
                frame_age_sec=age
            )
